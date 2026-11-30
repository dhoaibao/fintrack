/**
 * The figures of goals and the emergency fund, and the dates of
 * auto-contribution (ADR-036). Everything here is pure, money is whole đồng in
 * `bigint`, a date is `YYYY-MM-DD`, and a month is `YYYY-MM`.
 */

export const DEFAULT_EMERGENCY_MONTHS = 6;
export const MAX_EMERGENCY_MONTHS = 12;
/** An auto-contribution day that every month has. */
export const MAX_CONTRIBUTION_DAY = 28;
/** How many complete budget periods the emergency fund averages. */
export const EMERGENCY_PERIODS = 3;

/** 100 years of spending, in tenths of a month. */
const MAX_RUNWAY_TENTHS = 12_000n;

/** A projection further away than this says nothing useful. */
const MAX_PROJECTED_CONTRIBUTIONS = 1_200n;

export type GoalStatus = 'reached' | 'on_track' | 'behind';

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

function ceilDivide(amount: bigint, by: bigint): bigint {
  return (amount + by - 1n) / by;
}

export function monthOf(date: string): string {
  return date.slice(0, 7);
}

/** Months counted from year zero, so that two months can be subtracted. */
function monthNumber(month: string): number {
  const [year, index] = month.split('-').map(Number) as [number, number];
  return year * 12 + index - 1;
}

export function addMonths(month: string, count: number): string {
  const total = monthNumber(month) + count;
  return `${Math.floor(total / 12)}-${pad((total % 12) + 1)}`;
}

export function monthsBetween(from: string, to: string): number {
  return monthNumber(to) - monthNumber(from);
}

/**
 * The average spending of the periods, or null when there is no period or no
 * spending, which gives the fund no target.
 */
export function emergencyAverage(
  periodSpending: readonly bigint[],
): bigint | null {
  if (periodSpending.length === 0) return null;
  const total = periodSpending.reduce((sum, spent) => sum + spent, 0n);
  const average = total / BigInt(periodSpending.length);
  return average > 0n ? average : null;
}

export function emergencyTarget(average: bigint, months: number): bigint {
  return average * BigInt(months);
}

/**
 * How many months of spending the saved amount covers, in tenths and rounded
 * down, so that the screen never promises more than there is. It stops at
 * `MAX_RUNWAY_TENTHS`, past which the figure says nothing.
 */
export function runwayTenths(saved: bigint, average: bigint): number {
  if (saved <= 0n) return 0;
  const tenths = (saved * 10n) / average;
  return Number(tenths > MAX_RUNWAY_TENTHS ? MAX_RUNWAY_TENTHS : tenths);
}

/** The part of the target that is saved, 0 to 100, rounded down. */
export function goalPercent(saved: bigint, target: bigint): number {
  if (saved <= 0n) return 0;
  return saved >= target ? 100 : Number((saved * 100n) / target);
}

/**
 * What each month must add to reach the target by the deadline month: the months
 * after the current one count. From the deadline month on it is all that is left.
 */
export function neededPerMonth(
  saved: bigint,
  target: bigint,
  deadline: string,
  today: string,
): bigint {
  const left = target - saved;
  if (left <= 0n) return 0n;
  const months = monthsBetween(monthOf(today), deadline);
  return months <= 0 ? left : ceilDivide(left, BigInt(months));
}

/** `autoAmount` is the monthly amount while auto-contribution is on. */
export function goalStatus(
  saved: bigint,
  target: bigint,
  needed: bigint,
  autoAmount: bigint | null,
): GoalStatus {
  if (saved >= target) return 'reached';
  return autoAmount !== null && autoAmount >= needed ? 'on_track' : 'behind';
}

/**
 * The month of the last contribution it takes to reach the target, counting from
 * the next one; null when auto-contribution is off, nothing is left, or the
 * month is too far away to mean anything.
 */
export function projectedMonth(
  saved: bigint,
  target: bigint,
  autoAmount: bigint | null,
  nextOn: string | null,
): string | null {
  const left = target - saved;
  if (left <= 0n || autoAmount === null || nextOn === null) return null;
  const count = ceilDivide(left, autoAmount);
  return count > MAX_PROJECTED_CONTRIBUTIONS
    ? null
    : addMonths(monthOf(nextOn), Number(count) - 1);
}

/** The same day of the next month. The day is at most 28, so it exists. */
export function followingContributionOn(date: string): string {
  return `${addMonths(monthOf(date), 1)}-${date.slice(8, 10)}`;
}

/**
 * The first date of `day` from `today` on, in a month that has no contribution
 * yet: turning auto-contribution on, or moving its day, never makes two in one
 * month. `lastDueOn` is the latest due date that has its contribution.
 */
export function nextContributionOn(
  day: number,
  today: string,
  lastDueOn: string | null,
): string {
  let date = `${monthOf(today)}-${pad(day)}`;
  if (date < today) date = followingContributionOn(date);
  while (lastDueOn !== null && monthOf(date) <= monthOf(lastDueOn)) {
    date = followingContributionOn(date);
  }
  return date;
}
