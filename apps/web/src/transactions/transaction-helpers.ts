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
      else if (tx.kind === 'transfer') transferCount += 1;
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

/** The rows that pass, under their days, with each day's sums of those rows. */
function keepRows(
  days: readonly TransactionDay[],
  passes: (transaction: Transaction) => boolean,
): TransactionDay[] {
  const kept: TransactionDay[] = [];
  for (const day of days) {
    const transactions = day.transactions.filter(passes);
    if (transactions.length === 0) continue;

    let income = 0n;
    let expense = 0n;
    for (const tx of transactions) {
      if (tx.kind === 'income') income += tx.amount;
      else if (tx.kind === 'expense') expense += tx.amount;
    }

    kept.push({ date: day.date, income, expense, transactions });
  }
  return kept;
}

export function filterDaysByKind(
  days: readonly TransactionDay[],
  filter: TransactionKindFilter,
): TransactionDay[] {
  return filter === 'all'
    ? [...days]
    : keepRows(days, (tx) => tx.kind === filter);
}

/** What "Lọc" holds. An empty list or a missing end of the range lets all by. */
export interface RowFilter {
  categories: readonly string[];
  wallets: readonly string[];
  amount: { min: bigint | null; max: bigint | null };
}

export const NO_FILTER: RowFilter = {
  categories: [],
  wallets: [],
  amount: { min: null, max: null },
};

/** A transfer has no category, and is of both of its wallets. */
function matches(tx: Transaction, { categories, wallets, amount }: RowFilter) {
  if (
    categories.length > 0 &&
    (tx.kind === 'transfer' ||
      !tx.categoryId ||
      !categories.includes(tx.categoryId))
  ) {
    return false;
  }
  if (
    wallets.length > 0 &&
    !wallets.includes(tx.walletId) &&
    !(tx.toWalletId && wallets.includes(tx.toWalletId))
  ) {
    return false;
  }
  if (amount.min !== null && tx.amount < amount.min) return false;
  return amount.max === null || tx.amount <= amount.max;
}

export function filterDays(
  days: readonly TransactionDay[],
  filter: RowFilter,
): TransactionDay[] {
  return keepRows(days, (tx) => matches(tx, filter));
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
