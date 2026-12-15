import {
  budgetPeriod,
  idSchema,
  paceOf,
  type BudgetAutomation,
  type BudgetMethod,
  type BudgetPeriod,
  type BudgetPlanStatus,
  type BudgetSalarySuggestion,
  type BudgetView,
  type Category,
  type Language,
  SYSTEM_NAMES,
  isDefaultCategoryName,
} from '@fintrack/shared';
import { Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, sql } from 'drizzle-orm';
import { CategoryService } from '../category/category.service.js';
import { DB } from '../database/tokens.js';
import type { Db, Tx } from '../database/types.js';
import { GoalWalletsService } from '../goal/goal-wallets.service.js';
import { TransactionService } from '../transaction/transaction.service.js';
import { WalletService } from '../wallet/wallet.service.js';
import { WorkspaceAccessService } from '../workspace/workspace-access.service.js';
import { runInReadSnapshot } from './read-snapshot.js';
import { leftoverOffer, newestClosedPeriod } from './budget-automation.js';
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
  budgetPeriodSnapshots,
  budgetPlans,
  budgetStartDays,
} from './budget.schema.js';
import type { BudgetSnapshot } from './budget.snapshot.js';

/** A confirmed start day, from the day that it covers. */
export interface BudgetStartDayChange {
  startDay: number;
  effectiveFrom: string;
  bridgingEnd: string | null;
}

interface BudgetPlanRow {
  revision: number;
  method: BudgetMethod;
  income: bigint;
  status: BudgetPlanStatus;
}

/**
 * The period that holds `date`, from the last confirmed change that covers it.
 * Before the first change, the earliest one's own day counts, so the periods
 * before it end where it begins: no day is in two periods and none is missing.
 */
export function resolveBudgetPeriod(
  date: string,
  changes: readonly BudgetStartDayChange[],
  fallbackStartDay: number,
): { startDay: number; period: BudgetPeriod } {
  // A change covers a day from its effective_from on; the latest such one wins.
  let change: BudgetStartDayChange | undefined;
  for (const item of changes) {
    if (
      item.effectiveFrom <= date &&
      (change === undefined || item.effectiveFrom > change.effectiveFrom)
    ) {
      change = item;
    }
  }

  if (!change) {
    let earliest: BudgetStartDayChange | undefined;
    for (const item of changes) {
      if (
        earliest === undefined ||
        item.effectiveFrom < earliest.effectiveFrom
      ) {
        earliest = item;
      }
    }
    const day = earliest?.startDay ?? fallbackStartDay;
    return { startDay: day, period: budgetPeriod(date, day) };
  }
  if (change.bridgingEnd !== null && date <= change.bridgingEnd) {
    return {
      startDay: change.startDay,
      period: { start: change.effectiveFrom, end: change.bridgingEnd },
    };
  }
  return {
    startDay: change.startDay,
    period: budgetPeriod(date, change.startDay),
  };
}

/**
 * The periods that ended before `open`, newest first, back to the plan's own
 * first period. Each of them keeps the plan it had, so each needs its close.
 */
export function endedPeriodsBefore(
  open: BudgetPeriod,
  changes: readonly BudgetStartDayChange[],
  fallbackStartDay: number,
): BudgetPeriod[] {
  const periods: BudgetPeriod[] = [];
  let earliest = open.start;
  for (const item of changes) {
    if (item.effectiveFrom < earliest) earliest = item.effectiveFrom;
  }
  let day = previousDay(open.start);
  // A plan cannot have more periods than days since its first one.
  for (let guard = 0; guard < 4000; guard += 1) {
    const { period } = resolveBudgetPeriod(day, changes, fallbackStartDay);
    // A period that ended before the plan began has no plan of its own.
    if (period.end < earliest) break;
    if (period.start >= open.start) break;
    periods.push(period);
    day = previousDay(period.start);
  }
  return periods;
}

function previousDay(date: string): string {
  return shiftDay(date, -1);
}

function shiftDay(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000)
    .toISOString()
    .slice(0, 10);
}

/**
 * The schedule rows that a new start day leaves (ADR-086): drop every row from
 * `deleteFrom` on, then add `rows`. The open period becomes the new day's period
 * that holds today, unless that reaches into a closed one, which never changes.
 * `closedEnd` is the last day of the newest closed period.
 */
export function rescheduleStartDay(input: {
  changes: readonly BudgetStartDayChange[];
  fallbackStartDay: number;
  today: string;
  startDay: number;
  closedEnd: string | null;
}): { deleteFrom: string; rows: BudgetStartDayChange[] } {
  const { changes, fallbackStartDay, today, startDay, closedEnd } = input;
  const open = resolveBudgetPeriod(today, changes, fallbackStartDay);
  // The same day moves nothing; it only drops what was scheduled after it.
  if (open.startDay === startDay) {
    return { deleteFrom: shiftDay(open.period.start, 1), rows: [] };
  }

  const wanted = budgetPeriod(today, startDay);
  const newRow = {
    startDay,
    effectiveFrom: wanted.start,
    bridgingEnd: null,
  };
  const firstDay = changes.reduce(
    (first, change) =>
      change.effectiveFrom < first ? change.effectiveFrom : first,
    open.period.start,
  );
  // With nothing closed and no earlier period to keep, this is a new setup.
  if (
    closedEnd === null &&
    (open.period.start === firstDay || wanted.start <= firstDay)
  ) {
    return { deleteFrom: firstDay, rows: [newRow] };
  }

  if (closedEnd !== null && wanted.start <= closedEnd) {
    return {
      deleteFrom: open.period.start,
      rows: [
        {
          startDay,
          effectiveFrom: open.period.start,
          bridgingEnd: wanted.end,
        },
      ],
    };
  }

  // The unclosed days before the new period keep the day they had, cut where
  // the new period begins.
  const from = closedEnd === null ? firstDay : shiftDay(closedEnd, 1);
  const rows: BudgetStartDayChange[] = [];
  if (from < wanted.start) {
    const kept = resolveBudgetPeriod(from, changes, fallbackStartDay).startDay;
    const last = previousDay(wanted.start);
    let start = from;
    let { end } = budgetPeriod(start, kept);
    // The first of them needs a row of its own, and so does a cut one.
    rows.push({
      startDay: kept,
      effectiveFrom: start,
      bridgingEnd: end > last ? last : end,
    });
    while (end < last) {
      start = shiftDay(end, 1);
      end = budgetPeriod(start, kept).end;
      if (end > last) {
        rows.push({
          startDay: kept,
          effectiveFrom: start,
          bridgingEnd: last,
        });
      }
    }
  }
  return { deleteFrom: from, rows: [...rows, newRow] };
}

/**
 * The periods that the close job must close on `today`, the workspace's local
 * day, oldest first. A period gets one day of grace (ADR-033): it is due once
 * it ended before yesterday. `closedStarts` holds the starts already closed.
 */
export function duePeriodsToClose(
  today: string,
  changes: readonly BudgetStartDayChange[],
  fallbackStartDay: number,
  closedStarts: ReadonlySet<string>,
): BudgetPeriod[] {
  const { period: open } = resolveBudgetPeriod(
    today,
    changes,
    fallbackStartDay,
  );
  const yesterday = previousDay(today);
  return endedPeriodsBefore(open, changes, fallbackStartDay)
    .filter((item) => item.end < yesterday && !closedStarts.has(item.start))
    .reverse();
}

/**
 * The limits and the spending of one period, read for S04 and S08 (ADR-032).
 * A limit never moves money: the ledger and the wallet balances are read, never
 * written. A whole view is one repeatable-read snapshot, so a response can never
 * mix two committed versions of the plan, and a closed period is read from its
 * own frozen image alone.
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
   * What the period moved into savings: the wallets of type savings and those of
   * the live goals, as they are now. The leftover move carries what an earlier
   * period did not spend, so it is not this one's (ADR-095).
   */
  async setAsideIn(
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
   * The spending of the last complete periods of the workspace's schedule, with
   * or without a plan, newest first: at most `count` of them, none that began
   * before `since`. It comes from the ledger, so no closed image is read.
   */
  async recentPeriodSpending(
    workspaceId: string,
    options: { today: string; since: string; count: number },
  ): Promise<{ start: string; end: string; spent: bigint }[]> {
    const { past } = await this.walkRecentPeriods(workspaceId, options, false);
    return past.map(({ start, end, byCategory }) => {
      let spent = 0n;
      for (const amount of byCategory.values()) spent += amount;
      return { start, end, spent };
    });
  }

  /**
   * Spending of each category in the open period up to `today`, and in each of
   * up to `count` complete periods before it that began on or after `since`.
   */
  async recentPeriodsByCategory(
    workspaceId: string,
    options: { today: string; since: string; count: number },
  ): Promise<{
    current: { start: string; byCategory: Map<string, bigint> };
    past: { start: string; byCategory: Map<string, bigint> }[];
  }> {
    const { current, past } = await this.walkRecentPeriods(
      workspaceId,
      options,
      true,
    );
    return {
      current: current!,
      past: past.map(({ start, byCategory }) => ({ start, byCategory })),
    };
  }

  /**
   * What was left of the income in the open period and in those before it that
   * began on or after `since`, at most `count` in all, oldest first. Each is as
   * `getView` gives it, a closed one from its snapshot; a period without a plan
   * has no point.
   */
  async recentLeft(
    workspaceId: string,
    options: { today: string; since: string; count: number },
  ): Promise<{ start: string; left: bigint }[]> {
    const validWorkspaceId = idSchema.parse(workspaceId);
    const calendar = await this.workspaceAccess.getCalendar(validWorkspaceId);
    const changes = await this.changesIn(this.db, validWorkspaceId);
    const periodOf = (day: string) =>
      resolveBudgetPeriod(day, changes, calendar.monthStartDay).period;
    const starts = [periodOf(options.today).start];
    while (starts.length < options.count) {
      const { start } = periodOf(previousDay(starts.at(-1)!));
      if (start < options.since) break;
      starts.push(start);
    }

    const points: { start: string; left: bigint }[] = [];
    for (const periodStart of starts.reverse()) {
      const view = await this.getView(validWorkspaceId, {
        today: options.today,
        periodStart,
      });
      if (!view.plan) continue;
      const left = view.plan.income - view.spentTotal - view.setAside;
      points.push({ start: view.period.start, left: left > 0n ? left : 0n });
    }
    return points;
  }

  /**
   * The one walk over the periods before the open one, newest first, that both
   * reads above share. The open period is read only when `withCurrent` is set.
   */
  private async walkRecentPeriods(
    workspaceId: string,
    options: { today: string; since: string; count: number },
    withCurrent: boolean,
  ): Promise<{
    current: { start: string; byCategory: Map<string, bigint> } | null;
    past: { start: string; end: string; byCategory: Map<string, bigint> }[];
  }> {
    const validWorkspaceId = idSchema.parse(workspaceId);
    const calendar = await this.workspaceAccess.getCalendar(validWorkspaceId);
    const changes = await this.changesIn(this.db, validWorkspaceId);
    const periodOf = (day: string) =>
      resolveBudgetPeriod(day, changes, calendar.monthStartDay).period;
    const spendingIn = (period: { start: string; end: string }) =>
      this.transactionService.sumExpensesByCategory(
        validWorkspaceId,
        period,
        calendar.timezone,
      );

    let period = periodOf(options.today);
    const current = withCurrent
      ? {
          start: period.start,
          byCategory: await spendingIn({
            start: period.start,
            end: options.today,
          }),
        }
      : null;
    const past: {
      start: string;
      end: string;
      byCategory: Map<string, bigint>;
    }[] = [];
    while (past.length < options.count) {
      period = periodOf(previousDay(period.start));
      if (period.start < options.since) break;
      past.push({
        start: period.start,
        end: period.end,
        byCategory: await spendingIn(period),
      });
    }
    return { current, past };
  }

  /**
   * The two automation switches and what they last did, with the offer of the
   * leftover, read as one version (ADR-040). A workspace with no plan has both
   * switches off.
   */
  async getAutomation(workspaceId: string): Promise<BudgetAutomation> {
    const validWorkspaceId = idSchema.parse(workspaceId);
    return runInReadSnapshot(this.db, validWorkspaceId, async (tx) => {
      const [plan] = await tx
        .select({
          splitOnPayday: budgetPlans.splitOnPayday,
          splitPeriodStart: budgetPlans.splitPeriodStart,
          suggestLeftover: budgetPlans.suggestLeftover,
          leftoverPeriodStart: budgetPlans.leftoverPeriodStart,
        })
        .from(budgetPlans)
        .where(eq(budgetPlans.workspaceId, validWorkspaceId))
        .limit(1);
      if (!plan) {
        return {
          splitOnPayday: false,
          suggestLeftover: false,
          splitPeriodStart: null,
          leftover: null,
        };
      }
      return {
        splitOnPayday: plan.splitOnPayday,
        suggestLeftover: plan.suggestLeftover,
        splitPeriodStart: plan.splitPeriodStart,
        leftover: leftoverOffer(
          plan,
          await newestClosedPeriod(tx, validWorkspaceId),
        ),
      };
    });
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
        income: budgetPlans.income,
        status: budgetPlans.status,
      })
      .from(budgetPlans)
      .where(eq(budgetPlans.workspaceId, workspaceId))
      .limit(1);
    return row ?? null;
  }

  private async changesIn(
    reader: Db | Tx,
    workspaceId: string,
  ): Promise<BudgetStartDayChange[]> {
    return reader
      .select({
        startDay: budgetStartDays.startDay,
        effectiveFrom: budgetStartDays.effectiveFrom,
        bridgingEnd: budgetStartDays.bridgingEnd,
      })
      .from(budgetStartDays)
      .where(eq(budgetStartDays.workspaceId, workspaceId))
      .orderBy(asc(budgetStartDays.effectiveFrom));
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

  /** The frozen image of a closed period, or null while it is open. */
  /** The first day any period of this plan covers, or null before setup. */
  private async firstPlanDay(
    reader: Db | Tx,
    workspaceId: string,
    changes?: readonly BudgetStartDayChange[],
  ): Promise<string | null> {
    const rows = changes ?? (await this.changesIn(reader, workspaceId));
    let first: string | null = null;
    for (const row of rows) {
      if (first === null || row.effectiveFrom < first)
        first = row.effectiveFrom;
    }
    return first;
  }

  /** The plan's first day, which a close may not go behind. */
  async planStartedOn(workspaceId: string): Promise<string | null> {
    const validWorkspaceId = idSchema.parse(workspaceId);
    return this.firstPlanDay(this.db, validWorkspaceId);
  }

  private async snapshotIn(
    reader: Db | Tx,
    workspaceId: string,
    periodStart: string,
  ): Promise<{
    snapshot: BudgetSnapshot;
    period: BudgetPeriod;
    closedAt: Date;
  } | null> {
    const [row] = await reader
      .select({
        snapshot: budgetPeriodSnapshots.snapshot,
        periodStart: budgetPeriodSnapshots.periodStart,
        periodEnd: budgetPeriodSnapshots.periodEnd,
        closedAt: budgetPeriodSnapshots.createdAt,
      })
      .from(budgetPeriodSnapshots)
      .where(
        and(
          eq(budgetPeriodSnapshots.workspaceId, workspaceId),
          eq(budgetPeriodSnapshots.periodStart, periodStart),
        ),
      )
      .limit(1);
    if (!row) return null;
    return {
      snapshot: row.snapshot,
      period: { start: row.periodStart, end: row.periodEnd },
      closedAt: row.closedAt,
    };
  }

  /**
   * The most recent income in a salary category, which S08 offers as the plan's
   * income before the owner types one.
   */
  private async salaryIn(
    reader: Db | Tx,
    workspaceId: string,
    categories: readonly Category[],
  ): Promise<BudgetSalarySuggestion | null> {
    const salaryIds = categories
      .filter(
        // The default category the suggestion comes from, in either language.
        (category) =>
          category.kind === 'income' &&
          isDefaultCategoryName(category.name, 'salary'),
      )
      .map((category) => category.id);
    if (salaryIds.length === 0) return null;

    const latest = await this.transactionService.findLatestIncome(
      workspaceId,
      salaryIds,
      reader,
    );
    if (!latest) return null;
    return {
      amount: latest.amount,
      occurredAt: latest.occurredAt.toISOString(),
      categoryId: latest.categoryId,
    };
  }

  /**
   * The plan of one period, open or closed. `periodStart` asks for the period
   * that holds that day, and `today` replaces the workspace day for that call.
   */
  async getView(
    workspaceId: string,
    options: {
      today?: string;
      periodStart?: string;
      /** The reader's: names a default category in it. */
      language?: Language;
    } = {},
  ): Promise<BudgetView> {
    const validWorkspaceId = idSchema.parse(workspaceId);
    const calendar = await this.workspaceAccess.getCalendar(validWorkspaceId);
    const today = options.today ?? (await this.localToday(calendar.timezone));
    // Category names travel with the view but are not part of the plan; they are
    // read once, outside the snapshot.
    const categories = await this.categoryService.listOrdered(
      validWorkspaceId,
      options.language,
    );

    return runInReadSnapshot(this.db, validWorkspaceId, async (tx) =>
      this.viewIn(tx, {
        workspaceId: validWorkspaceId,
        timezone: calendar.timezone,
        monthStartDay: calendar.monthStartDay,
        today,
        periodStart: options.periodStart ?? today,
        categories,
      }),
    );
  }

  private async viewIn(
    tx: Tx,
    args: {
      workspaceId: string;
      timezone: string;
      monthStartDay: number;
      today: string;
      periodStart: string;
      categories: readonly Category[];
    },
  ): Promise<BudgetView> {
    const { workspaceId, timezone, today, categories } = args;
    const changes = await this.changesIn(tx, workspaceId);
    const { startDay, period } = resolveBudgetPeriod(
      args.periodStart,
      changes,
      args.monthStartDay,
    );

    const closed = await this.snapshotIn(tx, workspaceId, period.start);
    if (closed) {
      return this.toClosedView(closed.snapshot, closed.closedAt, closed.period);
    }

    const plan = await this.planIn(tx, workspaceId);
    const pace = paceOf(period, today);
    // The plan's own first day: a period that ended before it had no plan.
    const firstDay = await this.firstPlanDay(tx, workspaceId, changes);
    if (!plan || (firstDay !== null && period.end < firstDay)) {
      return {
        plan: null,
        period,
        pace,
        buckets: [],
        mapping: [],
        unmapped: [],
        unassigned: 0n,
        spentTotal: 0n,
        setAside: 0n,
        // Only S08 needs the salary, and only while there is no plan.
        salarySuggestion:
          firstDay === null
            ? await this.salaryIn(tx, workspaceId, categories)
            : null,
        closedAt: null,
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
      income: plan.income,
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
      plan: {
        method: plan.method,
        status: plan.status,
        income: plan.income,
        startDay,
        revision: plan.revision,
      },
      period,
      pace,
      buckets: withSetAside(buckets, plan.method, setAside),
      mapping: Array.from(mapping, ([categoryId, bucketId]) => ({
        categoryId,
        bucketId,
      })),
      unmapped,
      unassigned:
        plan.method === 'zero_based' ? unassignedOf(plan.income, buckets) : 0n,
      // S04 reads the plan, not the offer that opens it.
      spentTotal,
      setAside,
      salarySuggestion: null,
      closedAt: null,
    };
  }

  /** A closed period keeps the numbers it closed with, whoever asks. */
  private toClosedView(
    snapshot: BudgetSnapshot,
    closedAt: Date,
    period: BudgetPeriod,
  ): BudgetView {
    const totalDays = paceOf(period, period.end).totalDays;
    return {
      plan: {
        method: snapshot.method,
        status: snapshot.status,
        income: BigInt(snapshot.income),
        startDay: snapshot.startDay,
        revision: snapshot.revision,
      },
      period,
      // The period is over, so the whole of it has passed.
      pace: { elapsedDays: totalDays, totalDays },
      buckets: snapshot.buckets.map((bucket) => ({
        ...bucket,
        limit: BigInt(bucket.limit),
        spent: BigInt(bucket.spent),
        expected: BigInt(bucket.expected),
      })),
      mapping: snapshot.mapping,
      unmapped: snapshot.unmapped.map((line) => ({
        ...line,
        spent: BigInt(line.spent),
      })),
      unassigned: BigInt(snapshot.unassigned),
      spentTotal: BigInt(snapshot.spentTotal),
      setAside: BigInt(snapshot.setAside ?? '0'),
      // A later salary would otherwise change an image that must not move.
      salarySuggestion: null,
      closedAt: closedAt.toISOString(),
    };
  }
}
