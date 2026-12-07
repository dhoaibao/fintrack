/**
 * The interest, the repayment order, the simulation, and the due dates of debts
 * (ADR-037). Everything here is pure, money is whole đồng in `bigint`, a rate
 * is a yearly one in whole basis points, a date is `YYYY-MM-DD`, and a month is
 * `YYYY-MM`.
 */

import { addMonths, monthOf } from './goal.js';
import type { DebtKind, DebtStrategy } from './schemas/debt.js';

// The two names are defined with the wire enums; the pure modules import them here.
export type { DebtKind, DebtStrategy };

export interface SimulatedDebt {
  id: string;
  kind: DebtKind;
  owed: bigint;
  aprBps: number;
  minimum: bigint | null;
}

export interface DebtSimulation {
  /** Null, like the two figures after it, when the plan never ends. */
  months: number | null;
  debtFreeMonth: string | null;
  totalInterest: bigint | null;
  /** The ids of the debts that owe something, in the order they are paid. */
  order: string[];
  /** What is owed from this month on, as far as the simulation went. */
  projection: { month: string; owed: bigint }[];
}

/** Twelve months of a rate in basis points. */
const MONTHLY_DIVISOR = 120_000n;

/** 50 years: a plan further away than this says nothing useful. */
const MAX_SIMULATED_MONTHS = 600;

/** The most that a summed figure can travel as (ADR-032). */
const MAX_TOTAL = 10n ** 30n - 1n;

/** A month of interest on a balance, rounded half up. */
export function monthlyInterest(balance: bigint, aprBps: number): bigint {
  return (balance * BigInt(aprBps) + MONTHLY_DIVISOR / 2n) / MONTHLY_DIVISOR;
}

/**
 * The debts that owe something, in the order the strategy pays them. `debts` is
 * in the order of creation, which the stable sort keeps on ties.
 */
export function strategyOrder<Debt extends { owed: bigint; aprBps: number }>(
  debts: readonly Debt[],
  strategy: DebtStrategy,
): Debt[] {
  return debts
    .filter((debt) => debt.owed > 0n)
    .sort((a, b) => {
      if (strategy === 'avalanche') return b.aprBps - a.aprBps;
      return a.owed === b.owed ? 0 : a.owed < b.owed ? -1 : 1;
    });
}

function smaller(a: bigint, b: bigint): bigint {
  return a < b ? a : b;
}

/**
 * One month of payments, over debts that are in the order of the strategy: all
 * the minimums first, then what is left of the budget in that order.
 */
function payMonth(
  debts: readonly (SimulatedDebt & { balance: bigint })[],
  budget: bigint,
) {
  const dues = debts.map((debt) => {
    const interest = monthlyInterest(debt.balance, debt.aprBps);
    // A card whose payment covers the balance pays no interest, so the balance
    // is all it takes to clear it.
    const toClear =
      debt.kind === 'credit_card' ? debt.balance : debt.balance + interest;
    return { debt, interest, toClear };
  });

  let left = budget;
  const minimums = dues.map(({ debt, toClear }) => {
    const paid = smaller(debt.minimum ?? 0n, toClear);
    left -= paid;
    return paid;
  });

  let interestCharged = 0n;
  dues.forEach(({ debt, interest, toClear }, index) => {
    const minimum = minimums[index]!;
    const extra = smaller(left, toClear - minimum);
    left -= extra;
    const paid = minimum + extra;
    const charged =
      debt.kind === 'credit_card' && paid === toClear ? 0n : interest;
    debt.balance += charged - paid;
    interestCharged += charged;
  });
  return interestCharged;
}

/**
 * Pays the debts month by month from the month after the one of `today`. Every
 * month spends the same: the starting minimums plus `extra`. The order is fixed
 * at the start. `debts` is in the order of creation.
 */
export function simulateDebts({
  debts,
  strategy,
  extra,
  today,
}: {
  debts: readonly SimulatedDebt[];
  strategy: DebtStrategy;
  extra: bigint;
  today: string;
}): DebtSimulation {
  const open = strategyOrder(debts, strategy).map((debt) => ({
    ...debt,
    balance: debt.owed,
  }));
  const order = open.map((debt) => debt.id);
  const budget = open.reduce((sum, debt) => sum + (debt.minimum ?? 0n), extra);
  const start = monthOf(today);
  const projection: DebtSimulation['projection'] = [];
  let totalInterest = 0n;

  for (let months = 0; months <= MAX_SIMULATED_MONTHS; months += 1) {
    const month = addMonths(start, months);
    const owed = open.reduce((sum, debt) => sum + debt.balance, 0n);
    if (owed > MAX_TOTAL || totalInterest > MAX_TOTAL) break;
    projection.push({ month, owed });
    if (owed === 0n) {
      return {
        months,
        debtFreeMonth: month,
        totalInterest,
        order,
        projection,
      };
    }
    if (months < MAX_SIMULATED_MONTHS) {
      totalInterest += payMonth(open, budget);
    }
  }

  return {
    months: null,
    debtFreeMonth: null,
    totalInterest: null,
    order,
    projection,
  };
}

/** The day of a month, or its last day when the month is shorter. */
function dueDateIn(month: string, dueDay: number): string {
  const [year, index] = month.split('-').map(Number) as [number, number];
  // Day 0 of the next month is the last day of this one.
  const lastDay = new Date(Date.UTC(year, index, 0)).getUTCDate();
  return `${month}-${String(Math.min(dueDay, lastDay)).padStart(2, '0')}`;
}

/** The first due date from `today` on. */
export function nextDueOn(dueDay: number, today: string): string {
  const thisMonth = dueDateIn(monthOf(today), dueDay);
  return thisMonth >= today
    ? thisMonth
    : dueDateIn(addMonths(monthOf(today), 1), dueDay);
}

/** The due date before the next one. */
export function previousDueOn(dueDay: number, today: string): string {
  return dueDateIn(addMonths(monthOf(nextDueOn(dueDay, today)), -1), dueDay);
}

/** Paid for the cycle: a payment falls after the previous due date. */
export function paidForCycle(
  lastPaidOn: string | null,
  dueDay: number,
  today: string,
): boolean {
  return lastPaidOn !== null && lastPaidOn > previousDueOn(dueDay, today);
}

/** A schedule row (ADR-074) before payments are counted against it. */
export interface ScheduleEntry {
  dueOn: string;
  amount: bigint;
}

/**
 * The rows in date order with what is still to pay on each. Payments cover the
 * rows from the oldest: row i has left = clamp(sum of amounts up to i less
 * `progress`, 0, its amount). `progress` below zero counts as zero.
 */
export function coverSchedule(
  entries: readonly ScheduleEntry[],
  progress: bigint,
): (ScheduleEntry & { left: bigint })[] {
  const covered = progress > 0n ? progress : 0n;
  let through = 0n;
  return [...entries]
    .sort((a, b) => a.dueOn.localeCompare(b.dueOn))
    .map((entry) => {
      through += entry.amount;
      const left = through - covered;
      return {
        ...entry,
        left: left <= 0n ? 0n : left >= entry.amount ? entry.amount : left,
      };
    });
}

/** The first row that has something left; null when there is none. */
export function nextScheduleRow<Row extends { left: bigint }>(
  rows: readonly Row[],
): Row | null {
  return rows.find((row) => row.left > 0n) ?? null;
}

/**
 * 0 to 100, rounded down. `whole` is a card's limit, of which this is the used
 * part, or a loan's principal, of which this is the paid part.
 */
export function debtPercent(
  kind: DebtKind,
  owed: bigint,
  whole: bigint,
): number {
  if (whole <= 0n) return 0;
  const part = kind === 'credit_card' ? owed : whole - owed;
  if (part <= 0n) return 0;
  return part >= whole ? 100 : Number((part * 100n) / whole);
}
