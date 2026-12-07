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

/**
 * A card and a Trả sau keep their debt on a credit wallet (ADR-076): purchases
 * raise it, payments are transfers into it, and paying it in full in a month
 * costs no interest.
 */
export function isWalletDebt(kind: DebtKind): boolean {
  return kind === 'credit_card' || kind === 'pay_later';
}

export interface SimulatedDebt {
  id: string;
  kind: DebtKind;
  owed: bigint;
  aprBps: number;
  minimum: bigint | null;
  /**
   * The rows of the payment schedule that still have something to pay (ADR-075).
   * Left out or empty, the debt is paid by its minimum and by the extra.
   */
  schedule?: readonly { dueOn: string; left: bigint }[];
}

/** What the simulation needs of a debt as the API and the screens hold it. */
export interface ScheduledDebtFigures {
  id: string;
  kind: DebtKind;
  owed: bigint;
  aprBps: number;
  minPayment: bigint | null;
  schedule: readonly { dueOn: string; left: bigint }[];
}

/**
 * The input of the simulation for a debt. The API and the plan dialog both
 * build it here, so that they cannot differ (ADR-075).
 */
export function simulatedDebtOf(debt: ScheduledDebtFigures): SimulatedDebt {
  return {
    id: debt.id,
    kind: debt.kind,
    owed: debt.owed,
    aprBps: debt.aprBps,
    minimum: debt.minPayment,
    schedule: debt.schedule
      .filter((row) => row.left > 0n)
      .map((row) => ({ dueOn: row.dueOn, left: row.left })),
  };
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

/** The rows of a schedule by the month they are paid in (ADR-075). */
interface RowPlan {
  byMonth: ReadonlyMap<string, bigint>;
  lastMonth: string;
}

/**
 * A row due in the month of `today`, or before it, is paid in the first month
 * that the simulation pays: the month of `today` stays as it is now.
 */
function rowPlanOf(
  rows: SimulatedDebt['schedule'],
  start: string,
): RowPlan | null {
  const first = addMonths(start, 1);
  const byMonth = new Map<string, bigint>();
  let lastMonth: string | null = null;
  for (const row of rows ?? []) {
    if (row.left <= 0n) continue;
    const dueMonth = monthOf(row.dueOn);
    const month = dueMonth <= start ? first : dueMonth;
    byMonth.set(month, (byMonth.get(month) ?? 0n) + row.left);
    if (lastMonth === null || month > lastMonth) lastMonth = month;
  }
  return lastMonth === null ? null : { byMonth, lastMonth };
}

/**
 * One month of payments, over debts that are in the order of the strategy: all
 * the minimums first, then what is left of the budget in that order. A `fixed`
 * entry is what a debt pays by its schedule: it is not of the budget, and the
 * debt takes none of what is left.
 */
function payMonth(
  debts: readonly (SimulatedDebt & { balance: bigint })[],
  fixed: readonly (bigint | null)[],
  budget: bigint,
) {
  const dues = debts.map((debt) => {
    const interest = monthlyInterest(debt.balance, debt.aprBps);
    // A card whose payment covers the balance pays no interest, so the balance
    // is all it takes to clear it.
    const toClear = isWalletDebt(debt.kind)
      ? debt.balance
      : debt.balance + interest;
    return { debt, interest, toClear };
  });

  let left = budget;
  const minimums = dues.map(({ debt, toClear }, index) => {
    const scheduled = fixed[index]!;
    if (scheduled !== null) return smaller(scheduled, toClear);
    const paid = smaller(debt.minimum ?? 0n, toClear);
    left -= paid;
    return paid;
  });

  let interestCharged = 0n;
  dues.forEach(({ debt, interest, toClear }, index) => {
    const minimum = minimums[index]!;
    const extra = fixed[index] === null ? smaller(left, toClear - minimum) : 0n;
    left -= extra;
    const paid = minimum + extra;
    const charged = isWalletDebt(debt.kind) && paid === toClear ? 0n : interest;
    debt.balance += charged - paid;
    interestCharged += charged;
  });
  return interestCharged;
}

/**
 * Pays the debts month by month from the month after the one of `today`. Every
 * month spends the same: the starting minimums plus `extra`. The order is fixed
 * at the start. `debts` is in the order of creation.
 *
 * A debt with schedule rows pays the rows of each month, and nothing in a month
 * without one (ADR-075). Its minimum is not in the budget and it takes none of
 * the extra while a row remains; the month after its last row, if it still owes,
 * it is paid like the others.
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
  const start = monthOf(today);
  const open = strategyOrder(debts, strategy).map((debt) => {
    const rows = rowPlanOf(debt.schedule, start);
    return {
      ...debt,
      balance: debt.owed,
      rows,
      // Whether its minimum is in the budget. A scheduled debt joins the month
      // after its last row if it still owes then; one that its rows cleared
      // never does, so a finished schedule frees nothing.
      joined: rows === null,
    };
  });
  const order = open.map((debt) => debt.id);
  // What a debt pays by its schedule in a month, or null when it is paid by the
  // budget: it has no rows, or its last row is behind.
  const fixedIn = (debt: (typeof open)[number], month: string) =>
    debt.rows !== null && month <= debt.rows.lastMonth
      ? (debt.rows.byMonth.get(month) ?? 0n)
      : null;
  const budgetIn = (month: string) => {
    for (const debt of open) {
      if (!debt.joined && fixedIn(debt, month) === null && debt.balance > 0n) {
        debt.joined = true;
      }
    }
    return open.reduce(
      (sum, debt) => (debt.joined ? sum + (debt.minimum ?? 0n) : sum),
      extra,
    );
  };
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
      // The payments of this step fall in the month after the one recorded.
      const paidIn = addMonths(start, months + 1);
      totalInterest += payMonth(
        open,
        open.map((debt) => fixedIn(debt, paidIn)),
        budgetIn(paidIn),
      );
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
 * 0 to 100, rounded down. `whole` is a wallet's limit, of which this is the used
 * part, or a loan's principal, of which this is the paid part.
 */
export function debtPercent(
  kind: DebtKind,
  owed: bigint,
  whole: bigint,
): number {
  if (whole <= 0n) return 0;
  const part = isWalletDebt(kind) ? owed : whole - owed;
  if (part <= 0n) return 0;
  return part >= whole ? 100 : Number((part * 100n) / whole);
}

/** The due day of a Trả sau bill: the 24th is due on the 10th, the 14th on the 1st (ADR-077). */
export function billDueDay(billDay: 14 | 24): number {
  return billDay === 24 ? 10 : 1;
}

/**
 * The due dates of a Trả sau purchase's installments (ADR-077). The bill of day
 * B covers B of the previous month to B−1, so an order completed before B
 * is in this month's bill, and one completed on B or later in next month's.
 * A bill is due in the month after it; each installment a month apart.
 */
export function installmentDates(
  completedOn: string,
  billDay: 14 | 24,
  count: number,
): string[] {
  const day = Number(completedOn.slice(8, 10));
  const billMonth = addMonths(monthOf(completedOn), day < billDay ? 0 : 1);
  const due = String(billDueDay(billDay)).padStart(2, '0');
  return Array.from(
    { length: count },
    (_, index) => `${addMonths(billMonth, index + 1)}-${due}`,
  );
}

/** The price in `count` parts that sum to it, the rest of the division first. */
export function splitEvenly(price: bigint, count: number): bigint[] {
  const parts = BigInt(count);
  const share = price / parts;
  return Array.from({ length: count }, (_, index) =>
    index === 0 ? share + (price - share * parts) : share,
  );
}

/**
 * The schedule after a purchase (ADR-077), as the editor's save would store it:
 * the rows that have something left at what is left, the covered ones dropped,
 * and the new amounts added, summed into a row of the same date.
 */
export function mergeSchedule(
  rows: readonly { dueOn: string; left: bigint }[],
  additions: readonly ScheduleEntry[],
): ScheduleEntry[] {
  const byDate = new Map<string, bigint>();
  for (const row of rows) {
    if (row.left > 0n) {
      byDate.set(row.dueOn, (byDate.get(row.dueOn) ?? 0n) + row.left);
    }
  }
  for (const entry of additions) {
    byDate.set(entry.dueOn, (byDate.get(entry.dueOn) ?? 0n) + entry.amount);
  }
  return [...byDate]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([dueOn, amount]) => ({ dueOn, amount }));
}
