import type {
  Transaction,
  TransactionDay,
  TransactionKind,
} from '@fintrack/shared';

export type TransactionKindFilter = 'all' | TransactionKind;

export interface MonthSummary {
  totalCount: number;
  expenseCount: number;
  incomeCount: number;
  transferCount: number;
  totalIncome: bigint;
  totalExpense: bigint;
  netBalance: bigint;
}

export function summarizeMonthDays(
  days: readonly TransactionDay[],
): MonthSummary {
  let totalCount = 0;
  let expenseCount = 0;
  let incomeCount = 0;
  let transferCount = 0;
  let totalIncome = 0n;
  let totalExpense = 0n;

  for (const day of days) {
    totalIncome += day.income;
    totalExpense += day.expense;
    for (const tx of day.transactions) {
      totalCount += 1;
      if (tx.kind === 'expense') expenseCount += 1;
      else if (tx.kind === 'income') incomeCount += 1;
      else transferCount += 1;
    }
  }

  return {
    totalCount,
    expenseCount,
    incomeCount,
    transferCount,
    totalIncome,
    totalExpense,
    netBalance: totalIncome - totalExpense,
  };
}

export function filterDaysByKind(
  days: readonly TransactionDay[],
  filter: TransactionKindFilter,
): TransactionDay[] {
  if (filter === 'all') {
    return [...days];
  }

  const filtered: TransactionDay[] = [];
  for (const day of days) {
    const matching = day.transactions.filter((tx) => tx.kind === filter);
    if (matching.length === 0) continue;

    let income = 0n;
    let expense = 0n;
    for (const tx of matching) {
      if (tx.kind === 'income') income += tx.amount;
      else if (tx.kind === 'expense') expense += tx.amount;
    }

    filtered.push({
      date: day.date,
      income,
      expense,
      transactions: matching,
    });
  }
  return filtered;
}

export function findTransactionInDays(
  days: readonly TransactionDay[],
  transactionId: string | undefined,
): Transaction | null {
  if (!transactionId) return null;
  for (const day of days) {
    const match = day.transactions.find((tx) => tx.id === transactionId);
    if (match) return match;
  }
  return null;
}

export function formatDayNetTotal(
  day: Pick<TransactionDay, 'income' | 'expense'>,
): {
  absAmount: bigint;
  kind: 'income' | 'expense' | 'balance';
} {
  const net = day.income - day.expense;
  if (net > 0n) {
    return { absAmount: net, kind: 'income' };
  }
  if (net < 0n) {
    return { absAmount: -net, kind: 'expense' };
  }
  return { absAmount: 0n, kind: 'balance' };
}
