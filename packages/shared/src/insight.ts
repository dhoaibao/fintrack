/**
 * The figures of S01 that are worked out from others (ADR-039). Pure, with
 * whole đồng in `bigint`, a date as `YYYY-MM-DD`, and a month as `YYYY-MM`.
 */
import { addMonths, monthOf } from './goal.js';
import {
  alertingBuckets,
  inReminderWindow,
  usedPercent,
} from './notification.js';
import type { DebtKind } from './debt.js';
import type { BudgetView } from './schemas/budget.js';
import type { Goal } from './schemas/goal.js';
import type { CashFlowMonth, OverviewSuggestion } from './schemas/overview.js';

/** How many months the assets chart can show. */
export const ASSET_MONTHS = 12;

/** How many months or budget periods a line of a figure card takes. */
export const TREND_POINTS = 6;

/** The days that "upcoming payments" covers, today included. */
export const UPCOMING_DAYS = 14;

/** A category counts as up from this much above its average. */
const CATEGORY_UP_PERCENT = 30n;

/** The first month of the assets chart: never before the workspace. */
export function firstAssetMonth(createdMonth: string, month: string): string {
  const earliest = addMonths(month, 1 - ASSET_MONTHS);
  if (createdMonth > month) return month;
  return createdMonth > earliest ? createdMonth : earliest;
}

/**
 * Total assets at the end of each month from `first` to `month`, whose point is
 * `now`. `base` is what was held before `first`: the opening balances, which
 * count from the start, and every income and expense before it. `netByMonth` is
 * income minus expense of each month.
 */
export function assetSeries({
  first,
  month,
  base,
  netByMonth,
  now,
}: {
  first: string;
  month: string;
  base: bigint;
  netByMonth: ReadonlyMap<string, bigint>;
  now: bigint;
}): { month: string; total: bigint }[] {
  const series: { month: string; total: bigint }[] = [];
  let total = base;
  for (let each = first; each < month; each = addMonths(each, 1)) {
    total += netByMonth.get(each) ?? 0n;
    series.push({ month: each, total });
  }
  series.push({ month, total: now });
  return series;
}

/** The last day of a `YYYY-MM` month. */
export function lastDayOf(month: string): string {
  const [year, index] = month.split('-').map(Number) as [number, number];
  // Day 0 of the next month is the last day of this one.
  return `${month}-${new Date(Date.UTC(year, index, 0)).getUTCDate()}`;
}

/**
 * The months of the lines of the figure cards: the last six up to `month`, none
 * before `first`.
 */
export function trendMonths(first: string, month: string): string[] {
  const earliest = addMonths(month, 1 - TREND_POINTS);
  const months: string[] = [];
  for (
    let each = first > earliest ? first : earliest;
    each <= month;
    each = addMonths(each, 1)
  ) {
    months.push(each);
  }
  return months;
}

/**
 * What came in and was spent in each month from `first` to `month`, oldest
 * first, with 0 for a month that holds no entry.
 */
export function cashFlowSeries({
  first,
  month,
  byMonth,
}: {
  first: string;
  month: string;
  byMonth: ReadonlyMap<string, { income: bigint; expense: bigint }>;
}): CashFlowMonth[] {
  const series: CashFlowMonth[] = [];
  for (let each = first; each <= month; each = addMonths(each, 1)) {
    const found = byMonth.get(each);
    series.push({
      month: each,
      income: found?.income ?? 0n,
      expense: found?.expense ?? 0n,
    });
  }
  return series;
}

/** The month before `today`'s, from its first day over the same days. */
export function previousSpan(today: string): { start: string; end: string } {
  const month = addMonths(monthOf(today), -1);
  const lastDay = Number(lastDayOf(month).slice(8));
  const day = Math.min(Number(today.slice(8)), lastDay);
  return {
    start: `${month}-01`,
    end: `${month}-${String(day).padStart(2, '0')}`,
  };
}

export function isUpcoming(dueOn: string, today: string): boolean {
  const days = (Date.parse(dueOn) - Date.parse(today)) / 86_400_000;
  return days >= 0 && days < UPCOMING_DAYS;
}

interface CategorySpending {
  start: string;
  byCategory: ReadonlyMap<string, bigint>;
}

/**
 * The category whose spending this period is at least 30% above its average of
 * the past periods, by the most đồng. All in integers: the average is never
 * rounded before it is compared.
 */
export function categoryUp(
  current: ReadonlyMap<string, bigint>,
  past: readonly CategorySpending[],
): {
  categoryId: string;
  spent: bigint;
  average: bigint;
  percent: number;
} | null {
  const count = BigInt(past.length);
  if (count === 0n) return null;
  let found: { categoryId: string; spent: bigint; sum: bigint } | null = null;
  for (const [categoryId, spent] of current) {
    const sum = past.reduce(
      (total, period) => total + (period.byCategory.get(categoryId) ?? 0n),
      0n,
    );
    // spent >= 130% of sum / count, without dividing.
    if (sum === 0n) continue;
    if (spent * count * 100n < sum * (100n + CATEGORY_UP_PERCENT)) continue;
    // Every excess is scaled by the same count, so they compare as they are.
    // Equal excesses go to the smaller id, so the answer does not follow the
    // order that the database gave the categories in.
    const excess = spent * count - sum;
    const best = found ? found.spent * count - found.sum : 0n;
    if (
      !found ||
      excess > best ||
      (excess === best && categoryId < found.categoryId)
    ) {
      found = { categoryId, spent, sum };
    }
  }
  if (!found) return null;
  const percent = ((found.spent * count - found.sum) * 100n) / found.sum;
  return {
    categoryId: found.categoryId,
    spent: found.spent,
    average: found.sum / count,
    percent: Number(percent < 99_999n ? percent : 99_999n),
  };
}

export interface SuggestionInput {
  today: string;
  /** The debt module's due list. */
  debts: readonly {
    debtId: string;
    name: string;
    kind: DebtKind;
    dueOn: string;
    amount: bigint;
    paid: boolean;
  }[];
  /** The budget view of today. */
  budget: BudgetView;
  /** The deadline goals, as the goal view gives them. */
  goals: readonly Goal[];
  /** Spending of the open budget period, and of the complete ones before. */
  period: CategorySpending;
  past: readonly CategorySpending[];
  categoryName: (categoryId: string) => string | undefined;
}

/**
 * The suggestions of S01, the most urgent first, at most one of each: a debt
 * due within days, a bucket almost used up, a goal behind, a category up.
 */
export function suggestionsOf(input: SuggestionInput): OverviewSuggestion[] {
  const { today } = input;
  const found: OverviewSuggestion[] = [];

  const [debt] = input.debts
    .filter(
      (each) =>
        !each.paid && each.amount > 0n && inReminderWindow(each.dueOn, today),
    )
    .sort((a, b) => a.dueOn.localeCompare(b.dueOn));
  if (debt) {
    found.push({
      type: 'debt_due',
      key: `debt_due:${debt.debtId}:${debt.dueOn}`,
      debtId: debt.debtId,
      debtName: debt.name,
      kind: debt.kind,
      dueOn: debt.dueOn,
      amount: debt.amount,
    });
  }

  // The fullest, compared as fractions: a.spent / a.limit > b.spent / b.limit.
  const [bucket] = alertingBuckets(input.budget).sort((a, b) => {
    const difference = b.spent * a.limit - a.spent * b.limit;
    return difference > 0n ? 1 : difference < 0n ? -1 : 0;
  });
  if (bucket) {
    found.push({
      type: 'bucket_high',
      key: `bucket_high:${bucket.id}:${input.budget.period.start}`,
      bucketName: bucket.name,
      spent: bucket.spent,
      limit: bucket.limit,
      percent: usedPercent(bucket.spent, bucket.limit),
    });
  }

  const [goal] = input.goals
    .filter((each) => each.status === 'behind')
    .sort((a, b) => a.deadline!.localeCompare(b.deadline!));
  if (goal) {
    found.push({
      type: 'goal_behind',
      key: `goal_behind:${goal.id}:${monthOf(today)}`,
      goalId: goal.id,
      goalName: goal.name,
      saved: goal.saved,
      target: goal.target!,
      deadline: goal.deadline!,
      neededPerMonth: goal.neededPerMonth!,
    });
  }

  const up = categoryUp(input.period.byCategory, input.past);
  const name = up && input.categoryName(up.categoryId);
  if (up && name) {
    found.push({
      type: 'category_up',
      key: `category_up:${up.categoryId}:${input.period.start}`,
      categoryId: up.categoryId,
      categoryName: name,
      spent: up.spent,
      average: up.average,
      percent: up.percent,
    });
  }
  return found;
}
