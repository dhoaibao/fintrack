import { z } from 'zod';
import { vndTotalSchema } from './budget.js';
import {
  idSchema,
  isoDateSchema,
  vndAmountSchema,
  vndNonNegativeSchema,
} from './common.js';
import { goalMonthSchema } from './goal.js';
import { newWalletNameSchema } from './wallet.js';

export const debtKindSchema = z.enum([
  'credit_card',
  'installment',
  'personal',
  // A buy-now-pay-later account kept like a card (ADR-076); last on purpose.
  'pay_later',
]);
/** The looks of a debt on the canvas. */
export const debtIconSchema = z.enum(['card', 'vehicle', 'book', 'gift']);
export const debtStrategySchema = z.enum(['avalanche', 'snowball']);

const nameSchema = z.string().trim().min(1).max(100);
const lenderSchema = z.string().trim().min(1).max(100);
/** A yearly rate in basis points, 0% to 100%. */
const aprBpsSchema = z.int().min(0).max(10_000);
/** A day of the month; a shorter month uses its last day. */
const dayOfMonthSchema = z.int().min(1).max(31);

/** The bill days of a Trả sau account (ADR-077). */
export const payLaterBillDaySchema = z.union([z.literal(14), z.literal(24)]);

/** The most rows of a debt's payment schedule (ADR-074). */
export const MAX_SCHEDULE_ENTRIES = 24;

/** One upcoming payment: a date and an amount. */
const scheduleEntrySchema = z.strictObject({
  dueOn: isoDateSchema,
  amount: vndAmountSchema,
});

/** A schedule row as read: what is still to pay on it is `left`. */
export const debtScheduleRowSchema = z.object({
  dueOn: isoDateSchema,
  amount: vndAmountSchema,
  /** Between 0 and `amount`; the payments since the save cover rows oldest first. */
  left: vndNonNegativeSchema,
});

export const debtSchema = z.object({
  id: idSchema,
  kind: debtKindSchema,
  name: nameSchema,
  icon: debtIconSchema,
  lender: lenderSchema.nullable(),
  /** The credit wallet of a card or a Trả sau; null for a loan. */
  walletId: idSchema.nullable(),
  /** What a loan started at; null for a card. */
  principal: vndAmountSchema.nullable(),
  /** The limit of a wallet's debt, null without one; null for a loan. */
  creditLimit: vndAmountSchema.nullable(),
  /** Never below zero. It comes from sums, so it may pass the cap of one entry. */
  owed: vndTotalSchema,
  aprBps: aprBpsSchema,
  minPayment: vndAmountSchema.nullable(),
  statementDay: dayOfMonthSchema.nullable(),
  dueDay: dayOfMonthSchema.nullable(),
  nextDueOn: isoDateSchema.nullable(),
  /** Paid since the previous due date; false with no due day. */
  paidThisCycle: z.boolean(),
  /** In date order; empty for a debt that has none (ADR-074). */
  schedule: z.array(debtScheduleRowSchema),
  /** A card's used part of its limit, or a loan's paid part. */
  percent: z.int().min(0).max(100),
  /** The place in the chosen strategy's order; null once nothing is owed. */
  rank: z.int().min(1).nullable(),
  lastPayment: z
    .object({
      amount: vndAmountSchema,
      date: isoDateSchema,
      /** The expense category of a loan payment. */
      categoryId: idSchema.nullable(),
    })
    .nullable(),
});

/** What one strategy gives with the chosen extra amount. */
export const debtStrategyResultSchema = z.object({
  /** The ids of the debts that owe something, in the order they are paid. */
  order: z.array(idSchema),
  /** Null, with the two figures after it, when the plan never ends. */
  debtFreeMonth: goalMonthSchema.nullable(),
  months: z.int().min(0).nullable(),
  totalInterest: vndTotalSchema.nullable(),
});

export const debtsViewSchema = z.object({
  /** In the order of the chosen strategy, the paid ones last. */
  debts: z.array(debtSchema),
  totals: z.object({
    owed: vndTotalSchema,
    /** The minimums of the debts that owe something. */
    minPayment: vndTotalSchema,
    /** What was paid to debts in the workspace's current month. */
    paidThisMonth: vndTotalSchema,
  }),
  plan: z.object({
    strategy: debtStrategySchema,
    extraAmount: vndNonNegativeSchema,
  }),
  strategies: z.object({
    avalanche: debtStrategyResultSchema,
    snowball: debtStrategyResultSchema,
  }),
  /** What the chosen strategy leaves owed, from this month on. */
  projection: z.array(
    z.object({ month: goalMonthSchema, owed: vndTotalSchema }),
  ),
  /** The months of the chosen strategy with no extra amount. */
  monthsWithoutExtra: z.int().min(0).nullable(),
});

/** A card takes a free credit wallet, or the request creates one. */
const newCardWalletSchema = z.strictObject({
  name: newWalletNameSchema,
  creditLimit: vndAmountSchema,
});

/** A Trả sau wallet is made by name only: these accounts state no limit. */
const newPayLaterWalletSchema = z.strictObject({
  name: newWalletNameSchema,
});

const common = {
  name: nameSchema,
  icon: debtIconSchema,
  aprBps: aprBpsSchema,
  /** What is owed today. */
  owed: vndNonNegativeSchema,
};

export const createDebtInputSchema = z
  .discriminatedUnion('kind', [
    z.strictObject({
      kind: z.literal('credit_card'),
      ...common,
      walletId: idSchema.optional(),
      newWallet: newCardWalletSchema.optional(),
      minPayment: vndAmountSchema,
      statementDay: dayOfMonthSchema,
      dueDay: dayOfMonthSchema,
    }),
    z.strictObject({
      kind: z.literal('installment'),
      ...common,
      lender: lenderSchema,
      principal: vndAmountSchema,
      minPayment: vndAmountSchema,
      dueDay: dayOfMonthSchema,
    }),
    z.strictObject({
      kind: z.literal('personal'),
      ...common,
      lender: lenderSchema.optional(),
      principal: vndAmountSchema,
      minPayment: vndAmountSchema.optional(),
      dueDay: dayOfMonthSchema.optional(),
    }),
    z.strictObject({
      kind: z.literal('pay_later'),
      ...common,
      walletId: idSchema.optional(),
      newWallet: newPayLaterWalletSchema.optional(),
      minPayment: vndAmountSchema.optional(),
      /** The bill day; with one the due day is derived (ADR-077). */
      statementDay: payLaterBillDaySchema.optional(),
      dueDay: dayOfMonthSchema.optional(),
    }),
  ])
  .superRefine((input, context) => {
    if (
      (input.kind === 'credit_card' || input.kind === 'pay_later') &&
      (input.walletId === undefined) === (input.newWallet === undefined)
    ) {
      context.addIssue({
        code: 'custom',
        path: ['walletId'],
        message: 'Send either walletId or newWallet',
      });
    }
  });

/**
 * Only the fields sent change; null clears a loan's lender, minimum, or due day
 * where its kind allows. Which fields a debt has depends on its kind, which the
 * server judges. `owed` states what is owed today.
 */
export const updateDebtInputSchema = z
  .strictObject({
    name: nameSchema.optional(),
    icon: debtIconSchema.optional(),
    aprBps: aprBpsSchema.optional(),
    owed: vndNonNegativeSchema.optional(),
    lender: lenderSchema.nullable().optional(),
    principal: vndAmountSchema.optional(),
    minPayment: vndAmountSchema.nullable().optional(),
    /** Null clears a Trả sau's bill day; a card keeps its statement day. */
    statementDay: dayOfMonthSchema.nullable().optional(),
    dueDay: dayOfMonthSchema.nullable().optional(),
  })
  .refine((input) => Object.keys(input).length > 0, {
    message: 'Send at least one field to change',
  });

export const debtPaymentInputSchema = z.strictObject({
  amount: vndAmountSchema,
  /** The wallet that pays. */
  walletId: idSchema,
  /** The expense category of a loan payment; a card payment has none. */
  categoryId: idSchema.optional(),
});

/**
 * The whole schedule in one write; an empty list clears it. Whether a date is
 * past is judged by the server against the workspace's day.
 */
export const debtScheduleInputSchema = z
  .strictObject({
    entries: z.array(scheduleEntrySchema).max(MAX_SCHEDULE_ENTRIES),
    /**
     * What was left on the rows that the sender edited. A Trả sau save moves
     * what is owed by the difference to it, so the server refuses a stale one
     * (ADR-098).
     */
    seenLeft: vndTotalSchema.optional(),
    /**
     * What was owed when the sender opened the editor. A Trả sau that owes
     * nothing takes its rows as what is owed, so the server refuses a save
     * that crossed zero since (ADR-099).
     */
    seenOwed: vndTotalSchema.optional(),
  })
  .superRefine((input, context) => {
    const seen = new Set<string>();
    input.entries.forEach((entry, index) => {
      if (seen.has(entry.dueOn)) {
        context.addIssue({
          code: 'custom',
          path: ['entries', index, 'dueOn'],
          message: 'A date appears once',
        });
      }
      seen.add(entry.dueOn);
    });
  });

export const debtPlanInputSchema = z.strictObject({
  strategy: debtStrategySchema,
  extraAmount: vndNonNegativeSchema,
});

export type DebtKind = z.output<typeof debtKindSchema>;
export type DebtStrategy = z.output<typeof debtStrategySchema>;
export type DebtIcon = z.output<typeof debtIconSchema>;
export type Debt = z.output<typeof debtSchema>;
export type DebtStrategyResult = z.output<typeof debtStrategyResultSchema>;
export type DebtsView = z.output<typeof debtsViewSchema>;
export type DebtsViewWire = z.input<typeof debtsViewSchema>;
export type CreateDebtInput = z.output<typeof createDebtInputSchema>;
export type UpdateDebtInput = z.output<typeof updateDebtInputSchema>;
export type DebtPaymentInput = z.output<typeof debtPaymentInputSchema>;
export type DebtPlanInput = z.output<typeof debtPlanInputSchema>;
export type DebtScheduleRow = z.output<typeof debtScheduleRowSchema>;
export type DebtScheduleInput = z.output<typeof debtScheduleInputSchema>;
export type DebtScheduleInputWire = z.input<typeof debtScheduleInputSchema>;

/** The numbers of installments a Trả sau purchase may have (ADR-077). */
export const PURCHASE_INSTALLMENT_COUNTS = [1, 2, 3, 6, 12, 18, 24] as const;

/** A purchase on a Trả sau in installments, written in one save (ADR-077). */
export const debtPurchaseInputSchema = z
  .strictObject({
    /** The title of the expense; the fee's title adds a prefix to it. */
    title: z.string().trim().min(1).max(80),
    categoryId: idSchema,
    /** The category of the fee; the item's category when left out. */
    feeCategoryId: idSchema.optional(),
    price: vndAmountSchema,
    /** When the order was completed, which decides its bill. */
    completedOn: isoDateSchema,
    installments: z.array(scheduleEntrySchema).min(1).max(24),
  })
  .superRefine((input, context) => {
    if (
      !(PURCHASE_INSTALLMENT_COUNTS as readonly number[]).includes(
        input.installments.length,
      )
    ) {
      context.addIssue({
        code: 'custom',
        path: ['installments'],
        message: 'Use 1, 2, 3, 6, 12, 18, or 24 installments',
      });
    }
    const seen = new Set<string>();
    input.installments.forEach((entry, index) => {
      if (seen.has(entry.dueOn)) {
        context.addIssue({
          code: 'custom',
          path: ['installments', index, 'dueOn'],
          message: 'A date appears once',
        });
      }
      seen.add(entry.dueOn);
    });
    const sum = input.installments.reduce(
      (total, entry) => total + entry.amount,
      0n,
    );
    if (sum < input.price) {
      context.addIssue({
        code: 'custom',
        path: ['installments'],
        message: 'The installments sum below the price',
      });
    }
  });

export type DebtPurchaseInput = z.output<typeof debtPurchaseInputSchema>;
export type DebtPurchaseInputWire = z.input<typeof debtPurchaseInputSchema>;
