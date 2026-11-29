/**
 * The period, the pace, and the split of income that screen S04 and S08 share
 * (ADR-032). Everything here is pure, and money is whole đồng in `bigint`.
 */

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

function isoDate(day: number): string {
  return new Date(day * DAY_MS).toISOString().slice(0, 10);
}

/** The day of the month of a date, and of the month before it. */
function partsOf(date: string) {
  const [year, month, day] = date.split('-').map(Number) as [
    number,
    number,
    number,
  ];
  return { year, month, day };
}

function lastDayOfMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/**
 * The period that holds `date`: it begins on `startDay` of that month or of the
 * month before, and ends the day before the next one begins.
 */
export function budgetPeriod(date: string, startDay: number) {
  const { year, month, day } = partsOf(date);
  const beginsThisMonth = day >= startDay;
  const startYear = beginsThisMonth ? year : month === 1 ? year - 1 : year;
  const startMonth = beginsThisMonth ? month : month === 1 ? 12 : month - 1;
  const start = isoDate(
    dayNumber(`${startYear}-${pad(startMonth)}-${pad(startDay)}`),
  );
  const nextYear = startMonth === 12 ? startYear + 1 : startYear;
  const nextMonth = startMonth === 12 ? 1 : startMonth + 1;
  const nextStart = dayNumber(
    `${nextYear}-${pad(nextMonth)}-${pad(Math.min(startDay, lastDayOfMonth(nextYear, nextMonth)))}`,
  );
  return { start, end: isoDate(nextStart - 1) };
}

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

/**
 * The period that runs from the end of `previous` to the first period of the
 * new start day, so that no day is missing and none is counted twice. Null when
 * the new day leaves no gap.
 */
export function bridgingPeriod(
  previous: { start: string; end: string },
  newStartDay: number,
) {
  const nextStart = dayNumber(previous.end) + 1;
  const firstOfNew = budgetPeriod(isoDate(nextStart), newStartDay);
  // The period that begins on or after the day the old one ends.
  const begins =
    dayNumber(firstOfNew.start) >= nextStart
      ? firstOfNew.start
      : budgetPeriod(isoDate(dayNumber(firstOfNew.end) + 1), newStartDay).start;
  if (begins === isoDate(nextStart)) return null;
  return { start: isoDate(nextStart), end: isoDate(dayNumber(begins) - 1) };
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
