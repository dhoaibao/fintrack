import {
  assetSeries,
  cashFlowSeries,
  firstAssetMonth,
  idSchema,
  isUpcoming,
  lastDayOf,
  monthOf,
  previousSpan,
  suggestionsOf,
  TREND_POINTS,
  trendMonths,
  type Category,
  type Language,
  type OverviewCategory,
  type OverviewInsights,
  type UpcomingPayment,
} from '@fintrack/shared';
import { Injectable } from '@nestjs/common';
import { BudgetService } from '../budget/budget.service.js';
import { CategoryService } from '../category/category.service.js';
import { DebtService } from '../debt/debt.service.js';
import { GoalService } from '../goal/goal.service.js';
import { dayAfter } from '../transaction/recurrence-dates.js';
import { RecurringRuleService } from '../transaction/recurring-rule.service.js';
import { TransactionLedgerService } from '../transaction/transaction-ledger.service.js';
import { TransactionService } from '../transaction/transaction.service.js';
import { WalletService } from '../wallet/wallet.service.js';
import { WorkspaceAccessService } from '../workspace/workspace-access.service.js';

/** How many complete budget periods a category's average takes. */
const AVERAGE_PERIODS = 3;

const total = (amounts: Iterable<bigint>) => {
  let sum = 0n;
  for (const amount of amounts) sum += amount;
  return sum;
};

/** Amounts of categories added up under their parents, the largest first. */
function byParent(
  amounts: ReadonlyMap<string, bigint>,
  categories: ReadonlyMap<string, Category>,
): OverviewCategory[] {
  const sums = new Map<string, bigint>();
  for (const [categoryId, amount] of amounts) {
    const parent = categories.get(categoryId)?.parentId ?? categoryId;
    sums.set(parent, (sums.get(parent) ?? 0n) + amount);
  }
  return [...sums]
    .map(([categoryId, amount]) => ({
      categoryId,
      name: categories.get(categoryId)!.name,
      amount,
    }))
    .sort((a, b) =>
      a.amount === b.amount
        ? a.name.localeCompare(b.name)
        : a.amount > b.amount
          ? -1
          : 1,
    );
}

/**
 * What S01 shows beyond `/overview` (ADR-039). It has no table of its own: every
 * figure comes from the module that owns it.
 */
@Injectable()
export class InsightsService {
  constructor(
    private readonly workspaceAccess: WorkspaceAccessService,
    private readonly walletService: WalletService,
    private readonly ledger: TransactionLedgerService,
    private readonly transactionService: TransactionService,
    private readonly recurringRules: RecurringRuleService,
    private readonly categoryService: CategoryService,
    private readonly budget: BudgetService,
    private readonly goals: GoalService,
    private readonly debts: DebtService,
  ) {}

  async insights(
    workspaceId: string,
    language?: Language,
  ): Promise<OverviewInsights> {
    const id = idSchema.parse(workspaceId);
    const timezone = await this.workspaceAccess.getTimezone(id);
    const today = await this.budget.localToday(timezone);
    const month = monthOf(today);
    const created = await this.workspaceAccess.getCreatedDay(id);
    const first = firstAssetMonth(monthOf(created), month);
    const thisMonth = { start: `${month}-01`, end: lastDayOf(month) };
    // Read first: the monthly changes need to know which wallets are counted.
    const wallets = await this.walletService.listWithBalances(id);
    const counted = wallets.filter((wallet) => wallet.includeInNetWorth);
    const uncounted = wallets
      .filter((wallet) => !wallet.includeInNetWorth)
      .map((wallet) => wallet.id);
    const lastMonth = previousSpan(today);
    // The same day of last month, where the workspace was there to see it.
    const then = created <= lastMonth.end ? lastMonth.end : null;

    const [
      net,
      flows,
      atMonthStart,
      atThen,
      incomeBefore,
      owed,
      budgetLeft,
      income,
      spent,
      spentBefore,
      categoryList,
      budgetView,
      goalView,
      due,
      rules,
      periods,
    ] = await Promise.all([
      this.ledger.getMonthlyNet(id, first, timezone, uncounted),
      this.ledger.getMonthlyIncomeAndExpense(
        id,
        { start: `${first}-01`, end: today },
        timezone,
      ),
      this.walletService.balancesBefore(id, thisMonth.start, timezone),
      then === null
        ? null
        : this.walletService.balancesBefore(id, dayAfter(then), timezone),
      this.ledger.sumIncomeByCategory(id, lastMonth, timezone),
      this.debts.owedHistory(id, trendMonths(first, month)),
      this.budget.recentLeft(id, {
        today,
        since: created,
        count: TREND_POINTS,
      }),
      this.ledger.sumIncomeByCategory(id, thisMonth, timezone),
      this.transactionService.sumExpensesByCategory(id, thisMonth, timezone),
      this.transactionService.sumExpensesByCategory(id, lastMonth, timezone),
      this.categoryService.listOrdered(id, language),
      this.budget.getView(id, { today, language }),
      this.goals.view(id),
      this.debts.dueList(id),
      this.recurringRules.list(id),
      this.budget.recentPeriodsByCategory(id, {
        today,
        since: created,
        count: AVERAGE_PERIODS,
      }),
    ]);

    const categories = new Map(categoryList.map((each) => [each.id, each]));
    const spentOnBefore = new Map(
      byParent(spentBefore, categories).map((each) => [
        each.categoryId,
        each.amount,
      ]),
    );
    const payments: UpcomingPayment[] = [
      ...due.debts
        .filter(
          (debt) =>
            !debt.paid && debt.amount > 0n && isUpcoming(debt.dueOn, today),
        )
        .map((debt) => ({
          type: 'debt' as const,
          id: debt.debtId,
          name: debt.name,
          dueOn: debt.dueOn,
          amount: debt.amount,
        })),
      ...rules.flatMap((rule) =>
        rule.kind === 'expense' &&
        rule.status === 'active' &&
        rule.nextRunOn !== null &&
        isUpcoming(rule.nextRunOn, today)
          ? [
              {
                type: 'recurring' as const,
                id: rule.id,
                name:
                  rule.title ?? categories.get(rule.categoryId)?.name ?? '—',
                dueOn: rule.nextRunOn,
                amount: rule.amount,
              },
            ]
          : [],
      ),
    ].sort(
      (a, b) => a.dueOn.localeCompare(b.dueOn) || a.name.localeCompare(b.name),
    );

    /** What `wallets` hold now, and what they held in `before`. */
    const movedSince = (
      list: typeof wallets,
      before: ReadonlyMap<string, bigint>,
    ) => {
      const previous = total(
        // A wallet made while this read ran held its opening balance.
        list.map((wallet) => before.get(wallet.id) ?? wallet.openingBalance),
      );
      return {
        previous,
        amount: total(list.map((wallet) => wallet.balance)) - previous,
      };
    };

    return {
      month,
      changes: {
        total:
          then === null || atThen === null
            ? null
            : { day: then, ...movedSince(counted, atThen) },
        wallets: wallets.map((wallet) => ({
          walletId: wallet.id,
          amount: movedSince([wallet], atMonthStart).amount,
        })),
      },
      trends: { debt: owed, budget: budgetLeft },
      assets: assetSeries({
        first,
        month,
        // An opening balance was held before tracking began.
        base:
          total(counted.map((wallet) => wallet.openingBalance)) + net.before,
        netByMonth: net.byMonth,
        now: total(counted.map((wallet) => wallet.balance)),
      }),
      cashFlow: cashFlowSeries({ first, month, byMonth: flows }),
      income: {
        total: total(income.values()),
        previousTotal: total(incomeBefore.values()),
        categories: byParent(income, categories),
      },
      spending: {
        total: total(spent.values()),
        previousTotal: total(spentBefore.values()),
        categories: byParent(spent, categories).map((each) => ({
          ...each,
          previous: spentOnBefore.get(each.categoryId) ?? 0n,
        })),
      },
      upcoming: {
        payments,
        total: total(payments.map((payment) => payment.amount)),
      },
      suggestions: suggestionsOf({
        today,
        debts: due.debts,
        budget: budgetView,
        goals: goalView.goals,
        period: periods.current,
        past: periods.past,
        categoryName: (categoryId) => categories.get(categoryId)?.name,
      }),
    };
  }
}
