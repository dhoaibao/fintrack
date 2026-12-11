/**
 * The shape of the cash-flow chart of S01 (ADR-068). Heights are screen
 * measures only: no amount is ever made from them.
 */
import { lastDayOf, type CashFlowMonth, type Language } from '@fintrack/shared';
import { defineCopy } from '@fintrack/ui';
import { formatShortMonth } from '../lib/date.js';

/** The months of each range; a shorter history shows the months there are. */
export const CASH_RANGES = defineCopy(
  [
    { value: '3', label: '3T' },
    { value: '6', label: '6T' },
    { value: '12', label: '1N' },
  ],
  [
    { value: '3', label: '3M' },
    { value: '6', label: '6M' },
    { value: '12', label: '1Y' },
  ],
);

/** The largest bar of the months, which all others are measured against. */
export function highestAmount(months: readonly CashFlowMonth[]): bigint {
  let highest = 0n;
  for (const { income, expense } of months) {
    if (income > highest) highest = income;
    if (expense > highest) highest = expense;
  }
  return highest;
}

/** The height of a bar in percent of the highest one. */
export function barHeight(amount: bigint, highest: bigint): number {
  return highest > 0n ? Number((amount * 10_000n) / highest) / 100 : 0;
}

export function monthTotals(months: readonly CashFlowMonth[]): {
  income: bigint;
  expense: bigint;
} {
  let income = 0n;
  let expense = 0n;
  for (const each of months) {
    income += each.income;
    expense += each.expense;
  }
  return { income, expense };
}

/** The box of the line of a figure card, as the boards draw it (ADR-069). */
export const LINE_WIDTH = 76;
export const LINE_HEIGHT = 30;
// The room above the highest point and below the lowest.
const LINE_INSET = 4;

export interface LinePoint {
  x: number;
  y: number;
}

/**
 * The points of a line, evenly apart, scaled from the lowest value to the
 * highest; equal values run through the middle.
 */
export function linePoints(values: readonly bigint[]): LinePoint[] {
  let low = values[0] ?? 0n;
  let high = low;
  for (const value of values) {
    if (value < low) low = value;
    if (value > high) high = value;
  }
  return values.map((value, index) => {
    const ratio =
      high === low
        ? 0.5
        : Number(((value - low) * 10_000n) / (high - low)) / 10_000;
    return {
      x: (index * LINE_WIDTH) / Math.max(values.length - 1, 1),
      y: LINE_HEIGHT - LINE_INSET - ratio * (LINE_HEIGHT - 2 * LINE_INSET),
    };
  });
}

export function linePath(points: readonly LinePoint[]): string {
  return points
    .map(
      (point, index) =>
        `${index === 0 ? 'M' : 'L'}${point.x.toFixed(1)} ${point.y.toFixed(1)}`,
    )
    .join(' ');
}

/** `day`, kept inside the month `YYYY-MM`: its first or its last day. */
export function dayIn(month: string, day: string): string {
  if (day < `${month}-01`) return `${month}-01`;
  return day > lastDayOf(month) ? lastDayOf(month) : day;
}

/** `YYYY-MM` as "T8". */
export function axisMonth(month: string, language: Language = 'vi'): string {
  return formatShortMonth(month, language);
}

const TOOLTIP_MONTH = defineCopy(
  (month: string) => `Tháng ${Number(month.slice(5))}/${month.slice(0, 4)}`,
  (month) => `${formatShortMonth(month, 'en')} ${month.slice(0, 4)}`,
);

/** `YYYY-MM` as "Tháng 8/2026". */
export function tooltipMonth(month: string, language: Language = 'vi'): string {
  return TOOLTIP_MONTH[language](month);
}
