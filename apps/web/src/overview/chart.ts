/**
 * The shape of the cash-flow chart of S01 (ADR-068). Heights are screen
 * measures only: no amount is ever made from them.
 */
import type { CashFlowMonth } from '@fintrack/shared';

/** The months of each range; a shorter history shows the months there are. */
export const CASH_RANGES = [
  { value: '3', label: '3T' },
  { value: '6', label: '6T' },
  { value: '12', label: '1N' },
];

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

/** `YYYY-MM` as "T8". */
export function axisMonth(month: string): string {
  return `T${Number(month.slice(5))}`;
}

/** `YYYY-MM` as "Tháng 8/2026". */
export function tooltipMonth(month: string): string {
  return `Tháng ${Number(month.slice(5))}/${month.slice(0, 4)}`;
}
