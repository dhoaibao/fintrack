/**
 * The month, the pace, and the split of income that screen S04 and S08 share
 * (ADR-032, ADR-105). Everything here is pure, and money is whole đồng in
 * `bigint`.
 */
import { lastDayOf } from './insight.js';

const DAY_MS = 86_400_000;

/** A calendar day as the number of days since 1970-01-01. */
function dayNumber(date: string): number {
  const [year, month, day] = date.split('-').map(Number) as [
    number,
    number,
    number,
  ];
  return Date.UTC(year, month - 1, day) / DAY_MS;
}

/** The first and the last day of a `YYYY-MM` month (ADR-105). */
export function budgetPeriod(month: string): { start: string; end: string } {
  return { start: `${month}-01`, end: lastDayOf(month) };
}

/** How much of a period has passed, counting today. */
export function paceOf(period: { start: string; end: string }, today: string) {
  const first = dayNumber(period.start);
  const last = dayNumber(period.end);
  const now = Math.min(Math.max(dayNumber(today), first), last);
  return {
    elapsedDays: now - first + 1,
    totalDays: last - first + 1,
  };
}

/**
 * The part of a limit that the elapsed days allow. The comparison stays exact:
 * `expectedSpend` alone is rounded down for display only.
 */
export function expectedSpend(
  limit: bigint,
  pace: { elapsedDays: number; totalDays: number },
): bigint {
  return (limit * BigInt(pace.elapsedDays)) / BigInt(pace.totalDays);
}

/** Where a bucket stands, by exact cross-multiplication, in whole đồng. */
export function bucketStatus(
  spent: bigint,
  limit: bigint,
  pace: { elapsedDays: number; totalDays: number },
): 'over_plan' | 'ahead_of_pace' | 'on_pace' {
  if (spent > limit) return 'over_plan';
  const elapsed = BigInt(pace.elapsedDays);
  const total = BigInt(pace.totalDays);
  return spent * total > limit * elapsed ? 'ahead_of_pace' : 'on_pace';
}

/**
 * Splits `income` by weight. The largest remainders take the leftover đồng, in
 * the order of the weights, so the parts always add up to `income` and the same
 * input gives the same output.
 */
export function allocate(income: bigint, weights: readonly number[]): bigint[] {
  if (income < 0n) throw new RangeError('income cannot be negative');
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  if (total <= 0) throw new RangeError('the weights must be positive');
  if (weights.some((weight) => weight < 0 || !Number.isInteger(weight))) {
    throw new RangeError('a weight must be a whole number');
  }
  const exact = weights.map((weight) => income * BigInt(weight));
  const divisor = BigInt(total);
  const parts = exact.map((value) => value / divisor);
  let left = income - parts.reduce((sum, part) => sum + part, 0n);
  const order = exact
    .map((value, index) => ({ index, remainder: value % divisor }))
    .sort((a, b) =>
      a.remainder === b.remainder
        ? a.index - b.index
        : a.remainder > b.remainder
          ? -1
          : 1,
    );
  for (const { index } of order) {
    if (left === 0n) break;
    parts[index] = parts[index]! + 1n;
    left -= 1n;
  }
  return parts;
}

/** Money as whole đồng, from basis points of an income. */
export function shareOf(income: bigint, shareBps: number): bigint {
  return (income * BigInt(shareBps)) / 10_000n;
}
