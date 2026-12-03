/** What a form starts with when it is opened from a transaction (ADR-062). */
import {
  isAdjustment,
  type EntryKind,
  type Transaction,
} from '@fintrack/shared';
import { toFormDateTimeParts } from '../lib/date.js';
import { defaultMonthDay } from '../recurring/schedule.js';

/**
 * A copy to be saved as a new transaction. It holds no date, as the copy is
 * dated now, and no split: the amount is the user's own part.
 */
export type TransactionDraft = Pick<
  Transaction,
  'amount' | 'title' | 'categoryId' | 'walletId' | 'toWalletId' | 'note'
> & { kind: EntryKind };

/** A monthly rule like the transaction, on its day of the month. */
export interface RuleDraft {
  kind: 'expense' | 'income';
  amount: bigint;
  title: string;
  categoryId: string;
  walletId: string;
  note: string;
  /** '1' to '28'; '' for a later day, which the form then asks for. */
  monthDay: string;
}

/** Null for an adjustment, which is not copied (ADR-067). */
export function duplicateDraftOf(tx: Transaction): TransactionDraft | null {
  const { kind, amount, title, categoryId, walletId, toWalletId, note } = tx;
  if (isAdjustment(kind)) return null;
  return { kind, amount, title, categoryId, walletId, toWalletId, note };
}

/** Null for a transfer or an adjustment, which no rule holds. */
export function ruleDraftOf(
  tx: Transaction,
  timezone: string,
): RuleDraft | null {
  if (tx.kind === 'transfer' || isAdjustment(tx.kind)) return null;
  return {
    kind: tx.kind,
    amount: tx.amount,
    title: tx.title ?? '',
    categoryId: tx.categoryId ?? '',
    walletId: tx.walletId,
    note: tx.note ?? '',
    monthDay: defaultMonthDay(
      toFormDateTimeParts(tx.occurredAt, timezone).date,
    ),
  };
}
