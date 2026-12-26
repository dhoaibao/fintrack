import {
  addMonths,
  budgetPeriod,
  idSchema,
  monthOf,
  paceOf,
  type BudgetIncome,
  type BudgetMethod,
  type BudgetPeriod,
  type BudgetView,
  type Category,
  type Language,
  SYSTEM_NAMES,
} from '@fintrack/shared';
import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import { CategoryService } from '../category/category.service.js';
import { AppError } from '../common/errors/app-error.js';
import { DB } from '../database/tokens.js';
import type { Db, Tx } from '../database/types.js';
import { GoalWalletsService } from '../goal/goal-wallets.service.js';
import { TransactionService } from '../transaction/transaction.service.js';
import { WalletService } from '../wallet/wallet.service.js';
import { WorkspaceAccessService } from '../workspace/workspace-access.service.js';
import { runInReadSnapshot } from './read-snapshot.js';
import {
  bucketViewsOf,
  hasSavingsJar,
  setAsideOf,
  withSetAside,
  spendingByBucket,
  unassignedOf,
  unmappedLinesOf,
  type BudgetBucketRow,
} from './budget-calc.js';
import {
  budgetBuckets,
  budgetCategoryMappings,
  budgetIncomeExclusions,
  budgetPlans,
} from './budget.schema.js';

interface BudgetPlanRow {
  revision: number;
  method: BudgetMethod;
}

/** How many months a read takes, and the first day that they may begin on. */
interface RecentMonths {
  today: string;
  since: string;
  count: number;
}

/**
 * The limits and the spending of one calendar month, read for S04 and S08
 * (ADR-032, ADR-105). A limit never moves money: the ledger and the wallet
 * balances are read, never written. A whole view is one repeatable-read
 * snapshot, so a response can never mix two committed versions of the plan. An
 * earlier month is counted again with the plan as it is now.
 */
@Injectable()
export class BudgetService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly workspaceAccess: WorkspaceAccessService,
    private readonly categoryService: CategoryService,
    private readonly transactionService: TransactionService,
    private readonly walletService: WalletService,
    private readonly goalWallets: GoalWalletsService,
  ) {}

  /**
   * What the month moved into savings: the wallets of type savings and those of
   * the live goals, as they are now. A leftover move, which the budget made
   * before ADR-105, carries what an earlier period did not spend, so it is not
   * this month's (ADR-095).
   */
  private async setAsideIn(
    reader: Tx,
    workspaceId: string,
    method: BudgetMethod,
    period: BudgetPeriod,
    timezone: string,
  ): Promise<bigint> {
    if (!hasSavingsJar(method)) return 0n;
    const savings = await this.walletService.savingsWalletIds(
      workspaceId,
      reader,
    );
    const goals = await this.goalWallets.liveWalletIds(workspaceId, reader);
    return setAsideOf(
      await this.transactionService.sumNetTransfersInto(
        workspaceId,
        [...new Set([...savings, ...goals])],
        period,
        timezone,
        Object.values(SYSTEM_NAMES.leftoverTransfer),
        reader,
      ),
    );
  }

  /**
   * The spending of the last complete months, with or without a plan, newest
   * first: at most `count` of them, none that began before `since`.
   */
  async recentPeriodSpending(
    workspaceId: string,
    options: RecentMonths,
  ): Promise<{ start: string; end: string; spent: bigint }[]> {
    const past = await this.pastMonths(workspaceId, options);
    return past.map(({ start, end, byCategory }) => {
      let spent = 0n;
      for (const amount of byCategory.values()) spent += amount;
      return { start, end, spent };
    });
  }

  /**
   * Spending of each category in the current month up to `today`, and in each of
   * up to `count` complete months before it that began on or after `since`.
   */
  async recentPeriodsByCategory(
    workspaceId: string,
    options: RecentMonths,
  ): Promise<{
    current: { start: string; byCategory: Map<string, bigint> };
    past: { start: string; byCategory: Map<string, bigint> }[];
  }> {
    const validWorkspaceId = idSchema.parse(workspaceId);
    const timezone = await this.workspaceAccess.getTimezone(validWorkspaceId);
    const { start } = budgetPeriod(monthOf(options.today));
    const byCategory = await this.transactionService.sumExpensesByCategory(
      validWorkspaceId,
      { start, end: options.today },
      timezone,
    );
    const past = await this.pastMonths(validWorkspaceId, options);
    return {
      current: { start, byCategory },
      past: past.map((month) => ({
        start: month.start,
        byCategory: month.byCategory,
      })),
    };
  }

  /**
   * What was left of the income in the current month and in those before it that
   * began on or after `since`, at most `count` in all, oldest first. Each is as
   * `getView` gives it; without a plan there is no point.
   */
  async recentLeft(
    workspaceId: string,
    options: RecentMonths,
  ): Promise<{ start: string; left: bigint }[]> {
    const current = monthOf(options.today);
    const months = [
      current,
      ...monthsBefore(current, options.since, options.count - 1),
    ];
    const points: { start: string; left: bigint }[] = [];
    for (const month of months.reverse()) {
      const view = await this.getView(workspaceId, {
        today: options.today,
        month,
      });
      if (!view.plan) return [];
      const left = view.income.total - view.spentTotal - view.setAside;
      points.push({ start: view.period.start, left: left > 0n ? left : 0n });
    }
    return points;
  }

  /** The complete months before the current one, newest first. */
  private async pastMonths(
    workspaceId: string,
    { today, since, count }: RecentMonths,
  ): Promise<(BudgetPeriod & { byCategory: Map<string, bigint> })[]> {
    const validWorkspaceId = idSchema.parse(workspaceId);
    const timezone = await this.workspaceAccess.getTimezone(validWorkspaceId);
    const past: (BudgetPeriod & { byCategory: Map<string, bigint> })[] = [];
    for (const month of monthsBefore(monthOf(today), since, count)) {
      const period = budgetPeriod(month);
      past.push({
        ...period,
        byCategory: await this.transactionService.sumExpensesByCategory(
          validWorkspaceId,
          period,
          timezone,
        ),
      });
    }
    return past;
  }

  /** The day in the workspace, which is how the budget counts days. */
  async localToday(timezone: string): Promise<string> {
    return this.todayIn(this.db, timezone);
  }

  private async todayIn(reader: Db | Tx, timezone: string): Promise<string> {
    const result = await reader.execute(sql`
      select to_char(now() at time zone ${timezone}, 'YYYY-MM-DD') as today
    `);
    const row = result.rows[0] as { today: string } | undefined;
    if (!row) {
      throw new Error('Failed to read the workspace day');
    }
    return row.today;
  }

  private async planIn(
    reader: Db | Tx,
    workspaceId: string,
  ): Promise<BudgetPlanRow | null> {
    const [row] = await reader
      .select({
        revision: budgetPlans.revision,
        method: budgetPlans.method,
      })
      .from(budgetPlans)
      .where(eq(budgetPlans.workspaceId, workspaceId))
      .limit(1);
    return row ?? null;
  }

  private async bucketsIn(
    reader: Db | Tx,
    workspaceId: string,
    method: BudgetMethod,
  ): Promise<BudgetBucketRow[]> {
    return reader
      .select({
        id: budgetBuckets.id,
        parentId: budgetBuckets.parentId,
        key: budgetBuckets.key,
        role: budgetBuckets.role,
        name: budgetBuckets.name,
        shareBps: budgetBuckets.shareBps,
        limitAmount: budgetBuckets.limitAmount,
        position: budgetBuckets.position,
      })
      .from(budgetBuckets)
      .where(
        and(
          eq(budgetBuckets.workspaceId, workspaceId),
          eq(budgetBuckets.method, method),
        ),
      )
      .orderBy(
        asc(budgetBuckets.position),
        asc(budgetBuckets.name),
        asc(budgetBuckets.id),
      );
  }

  private async mappingIn(
    reader: Db | Tx,
    workspaceId: string,
    method: BudgetMethod,
  ): Promise<Map<string, string>> {
    const rows = await reader
      .select({
        categoryId: budgetCategoryMappings.categoryId,
        bucketId: budgetCategoryMappings.bucketId,
      })
      .from(budgetCategoryMappings)
      .where(
        and(
          eq(budgetCategoryMappings.workspaceId, workspaceId),
          eq(budgetCategoryMappings.method, method),
        ),
      );
    return new Map(rows.map((row) => [row.categoryId, row.bucketId]));
  }

  /** The incomes of one month as they stand, with the ones to split ticked. */
  private async incomeLinesIn(
    tx: Tx,
    workspaceId: string,
    month: string,
    timezone: string,
  ): Promise<BudgetIncome['transactions']> {
    const listed = await this.transactionService.listIncome(
      workspaceId,
      budgetPeriod(month),
      timezone,
      tx,
    );
    if (listed.length === 0) return [];
    const rows = await tx
      .select({ transactionId: budgetIncomeExclusions.transactionId })
      .from(budgetIncomeExclusions)
      .where(
        and(
          eq(budgetIncomeExclusions.workspaceId, workspaceId),
          inArray(
            budgetIncomeExclusions.transactionId,
            listed.map((line) => line.id),
          ),
        ),
      );
    const unticked = new Set(rows.map((row) => row.transactionId));
    return listed.map((line) => ({
      ...line,
      included: !unticked.has(line.id),
    }));
  }

  /**
   * The income that a month splits: its own ticked ones. While it has none, the
   * total of the month before stands in, and no month further back (ADR-105).
   */
  private async incomeIn(
    tx: Tx,
    workspaceId: string,
    month: string,
    timezone: string,
  ): Promise<BudgetIncome> {
    const lines = await this.incomeLinesIn(tx, workspaceId, month, timezone);
    if (lines.some((line) => line.included)) {
      return {
        total: tickedTotal(lines),
        provisionalFrom: null,
        transactions: lines,
      };
    }
    const before = addMonths(month, -1);
    const total = tickedTotal(
      await this.incomeLinesIn(tx, workspaceId, before, timezone),
    );
    return {
      total,
      provisionalFrom: total > 0n ? before : null,
      transactions: lines,
    };
  }

  /** Refuses a month that has not begun, before anything is read or written. */
  async requireBegunMonth(
    workspaceId: string,
    month: string | undefined,
  ): Promise<void> {
    if (month === undefined) return;
    const timezone = await this.workspaceAccess.getTimezone(workspaceId);
    assertBegun(month, await this.localToday(timezone));
  }

  /**
   * The budget of one month, by default the current one. `today` replaces the
   * workspace day for that call.
   */
  async getView(
    workspaceId: string,
    options: {
      today?: string;
      /** `YYYY-MM`, at most the current month. */
      month?: string;
      /** The reader's: names a default category in it. */
      language?: Language;
    } = {},
  ): Promise<BudgetView> {
    const validWorkspaceId = idSchema.parse(workspaceId);
    const timezone = await this.workspaceAccess.getTimezone(validWorkspaceId);
    const today = options.today ?? (await this.localToday(timezone));
    const month = options.month ?? monthOf(today);
    assertBegun(month, today);
    // Category names travel with the view but are not part of the plan; they are
    // read once, outside the snapshot.
    const categories = await this.categoryService.listOrdered(
      validWorkspaceId,
      options.language,
    );

    return runInReadSnapshot(this.db, validWorkspaceId, async (tx) =>
      this.viewIn(tx, {
        workspaceId: validWorkspaceId,
        timezone,
        today,
        month,
        categories,
      }),
    );
  }

  private async viewIn(
    tx: Tx,
    args: {
      workspaceId: string;
      timezone: string;
      today: string;
      month: string;
      categories: readonly Category[];
    },
  ): Promise<BudgetView> {
    const { workspaceId, timezone, today, month, categories } = args;
    const period = budgetPeriod(month);
    const pace = paceOf(period, today);
    const plan = await this.planIn(tx, workspaceId);
    const income = await this.incomeIn(tx, workspaceId, month, timezone);
    if (!plan) {
      return {
        plan: null,
        period,
        pace,
        income,
        buckets: [],
        mapping: [],
        unmapped: [],
        unassigned: 0n,
        spentTotal: 0n,
        setAside: 0n,
      };
    }

    const [rows, mapping, spending] = await Promise.all([
      this.bucketsIn(tx, workspaceId, plan.method),
      this.mappingIn(tx, workspaceId, plan.method),
      this.transactionService.sumExpensesByCategory(
        workspaceId,
        period,
        timezone,
        tx,
      ),
    ]);

    const buckets = bucketViewsOf({
      income: income.total,
      buckets: rows,
      own: spendingByBucket(mapping, spending),
      pace,
    });
    const unmapped = unmappedLinesOf(categories, mapping, spending);
    // Every đồng of the ledger, counted once, mapped or not.
    const spentTotal =
      buckets
        .filter((bucket) => bucket.parentId === null)
        .reduce((sum, bucket) => sum + bucket.spent, 0n) +
      unmapped.reduce((sum, line) => sum + line.spent, 0n);
    const setAside = await this.setAsideIn(
      tx,
      workspaceId,
      plan.method,
      period,
      timezone,
    );

    return {
      plan: { method: plan.method, revision: plan.revision },
      period,
      pace,
      income,
      buckets: withSetAside(buckets, plan.method, setAside),
      mapping: Array.from(mapping, ([categoryId, bucketId]) => ({
        categoryId,
        bucketId,
      })),
      unmapped,
      unassigned:
        plan.method === 'zero_based' ? unassignedOf(income.total, buckets) : 0n,
      spentTotal,
      setAside,
    };
  }
}

function tickedTotal(lines: BudgetIncome['transactions']): bigint {
  return lines.reduce(
    (sum, line) => (line.included ? sum + line.amount : sum),
    0n,
  );
}

/** At most `count` months before `month`, newest first, from `since` on. */
function monthsBefore(month: string, since: string, count: number): string[] {
  const months: string[] = [];
  for (let back = 1; back <= count; back += 1) {
    const each = addMonths(month, -back);
    if (budgetPeriod(each).start < since) break;
    months.push(each);
  }
  return months;
}

function assertBegun(month: string, today: string): void {
  if (month <= monthOf(today)) return;
  throw new AppError(
    'VALIDATION_FAILED',
    HttpStatus.BAD_REQUEST,
    'Request validation failed',
    [{ path: ['month'], message: 'The month has not begun yet' }],
  );
}
