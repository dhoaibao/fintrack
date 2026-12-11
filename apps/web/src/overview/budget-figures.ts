/** What the open period has left, from the same view that S04 reads. */
import type { BudgetView } from '@fintrack/shared';
import { pacePercent } from '../budget/copy.js';

export interface BudgetLeft {
  income: bigint;
  spent: bigint;
  left: bigint;
  /** What is left over the days that remain, today among them. */
  perDay: bigint;
  state: 'on_pace' | 'ahead' | 'over';
  pace: number;
}

/** Null before the workspace has a plan. */
export function budgetLeft(view: BudgetView): BudgetLeft | null {
  if (!view.plan) return null;
  const { income } = view.plan;
  const spent = view.spentTotal;
  const { elapsedDays, totalDays } = view.pace;
  // What was set aside is not left to spend; the pace is about spending alone.
  const used = spent + view.setAside;
  const left = income > used ? income - used : 0n;
  const days = Math.max(totalDays - elapsedDays + 1, 1);
  const expected =
    totalDays > 0 ? (income * BigInt(elapsedDays)) / BigInt(totalDays) : 0n;
  return {
    income,
    spent,
    left,
    perDay: left / BigInt(days),
    state: spent > income ? 'over' : spent > expected ? 'ahead' : 'on_pace',
    pace: pacePercent(view.pace),
  };
}
