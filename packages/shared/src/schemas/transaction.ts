import { z } from 'zod';
import {
  idSchema,
  isoDateSchema,
  isoDateTimeSchema,
  vndAmountSchema,
  vndNonNegativeSchema,
} from './common.js';

// An adjustment records a balance that the user set: only a wallet's edit makes
// one, and it counts in balances and total assets alone (ADR-067).
export const transactionKindSchema = z.enum([
  'expense',
  'income',
  'transfer',
  'adjustment_in',
  'adjustment_out',
]);

/** The Vietnamese title of an adjustment. */
export const ADJUSTMENT_TITLE = 'Điều chỉnh số dư';

/** The title that an adjustment is recorded with, in a language (ADR-090). */
export const ADJUSTMENT_TITLES = {
  vi: ADJUSTMENT_TITLE,
  en: 'Balance adjustment',
} as const;

/**
 * Typed in, saved from quick add, created by a recurring rule, or a transfer
 * into or out of a goal (ADR-036).
 */
export const transactionSourceSchema = z.enum([
  'manual',
  'quick_add',
  'recurring',
  'transfer',
]);

const titleSchema = z.string().trim().min(1).max(100);
const noteSchema = z.string().trim().max(500);
const peopleCountSchema = z.int().min(2).max(100);

export const transactionSplitSchema = z.object({
  totalAmount: vndAmountSchema,
  peopleCount: peopleCountSchema,
  myShare: vndAmountSchema,
});

export const transactionSchema = z.object({
  id: idSchema,
  kind: transactionKindSchema,
  amount: vndAmountSchema,
  walletId: idSchema,
  toWalletId: idSchema.nullable(),
  categoryId: idSchema.nullable(),
  occurredAt: isoDateTimeSchema,
  title: titleSchema.nullable(),
  note: noteSchema.nullable(),
  split: transactionSplitSchema.nullable(),
  source: transactionSourceSchema,
});

const commonInput = {
  amount: vndAmountSchema,
  walletId: idSchema,
  occurredAt: isoDateTimeSchema,
  title: titleSchema.optional(),
  note: noteSchema.optional(),
};

// The client never sends myShare: on a split expense the amount is the share.
const expenseInputSchema = z
  .strictObject({
    kind: z.literal('expense'),
    ...commonInput,
    categoryId: idSchema,
    split: z
      .strictObject({
        totalAmount: vndAmountSchema,
        peopleCount: peopleCountSchema,
      })
      .optional(),
  })
  .refine(
    ({ amount, split }) => split === undefined || split.totalAmount >= amount,
    {
      path: ['split', 'totalAmount'],
      message: 'totalAmount must be at least the amount',
    },
  );

const incomeInputSchema = z.strictObject({
  kind: z.literal('income'),
  ...commonInput,
  categoryId: idSchema,
});

const transferInputSchema = z
  .strictObject({
    kind: z.literal('transfer'),
    ...commonInput,
    toWalletId: idSchema,
  })
  // The database compares uuids without regard to case.
  .refine(
    ({ walletId, toWalletId }) =>
      walletId.toLowerCase() !== toWalletId.toLowerCase(),
    { path: ['toWalletId'], message: 'toWalletId must differ from walletId' },
  );

export const createTransactionInputSchema = z.discriminatedUnion('kind', [
  expenseInputSchema,
  incomeInputSchema,
  transferInputSchema,
]);

/** An edit replaces the whole transaction. */
export const updateTransactionInputSchema = createTransactionInputSchema;

export const transactionFilterSchema = z
  .strictObject({
    kind: transactionKindSchema.optional(),
    walletId: idSchema.optional(),
    categoryId: idSchema.optional(),
    from: isoDateSchema.optional(),
    to: isoDateSchema.optional(),
  })
  .refine(
    ({ from, to }) => from === undefined || to === undefined || from <= to,
    { path: ['to'], message: 'to must not be before from' },
  );

export const transactionDaySchema = z.object({
  date: isoDateSchema,
  income: vndNonNegativeSchema,
  expense: vndNonNegativeSchema,
  transactions: z.array(transactionSchema),
});

export const transactionListSchema = z.object({
  days: z.array(transactionDaySchema),
});

export type TransactionKind = z.output<typeof transactionKindSchema>;
export type AdjustmentKind = 'adjustment_in' | 'adjustment_out';
/** The kinds that a user enters by hand, quick add, or a rule. */
export type EntryKind = Exclude<TransactionKind, AdjustmentKind>;

export function isAdjustment(kind: TransactionKind): kind is AdjustmentKind {
  return kind === 'adjustment_in' || kind === 'adjustment_out';
}
export type TransactionSplit = z.output<typeof transactionSplitSchema>;
export type Transaction = z.output<typeof transactionSchema>;
export type TransactionWire = z.input<typeof transactionSchema>;
export type TransactionDay = z.output<typeof transactionDaySchema>;
export type TransactionDayWire = z.input<typeof transactionDaySchema>;
export type TransactionList = z.output<typeof transactionListSchema>;
export type TransactionListWire = z.input<typeof transactionListSchema>;
export type CreateTransactionInput = z.output<
  typeof createTransactionInputSchema
>;
export type CreateTransactionInputWire = z.input<
  typeof createTransactionInputSchema
>;
export type UpdateTransactionInput = z.output<
  typeof updateTransactionInputSchema
>;
export type UpdateTransactionInputWire = z.input<
  typeof updateTransactionInputSchema
>;
export type TransactionFilter = z.output<typeof transactionFilterSchema>;
