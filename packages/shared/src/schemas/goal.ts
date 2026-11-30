import { z } from 'zod';
import { MAX_CONTRIBUTION_DAY, MAX_EMERGENCY_MONTHS } from '../goal.js';
import { vndTotalSchema } from './budget.js';
import {
  idSchema,
  isoDateSchema,
  isoDateTimeSchema,
  vndAmountSchema,
  vndNonNegativeSchema,
} from './common.js';
import { newWalletNameSchema } from './wallet.js';

const MAX_SIGNED_TOTAL = 10n ** 30n - 1n;
/** A balance or a sum of balances: as long as a total, and it may be negative. */
const vndSignedTotalSchema = z.codec(
  z.string().regex(/^(0|-?[1-9][0-9]{0,29})$/),
  z.bigint().min(-MAX_SIGNED_TOTAL).max(MAX_SIGNED_TOTAL),
  {
    decode: (text) => BigInt(text),
    encode: (amount) => amount.toString(),
  },
);

/** The emergency fund, and a goal with a deadline (ADR-036). */
export const goalKindSchema = z.enum(['emergency', 'sinking']);
/** The looks of a deadline goal on the canvas. */
export const goalIconSchema = z.enum([
  'gift',
  'book',
  'plane',
  'trending',
  'home',
]);
export const goalStatusSchema = z.enum(['reached', 'on_track', 'behind']);
export const goalMonthSchema = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'A month is written as YYYY-MM');

const goalNameSchema = z.string().trim().min(1).max(100);
const monthsSchema = z.int().min(1).max(MAX_EMERGENCY_MONTHS);
const daySchema = z.int().min(1).max(MAX_CONTRIBUTION_DAY);

export const goalAutoSchema = z.object({
  amount: vndAmountSchema,
  day: daySchema,
  walletId: idSchema,
  enabled: z.boolean(),
  /** The next contribution; null while it is off. */
  nextOn: isoDateSchema.nullable(),
});

export const goalSchema = z.object({
  id: idSchema,
  kind: goalKindSchema,
  name: goalNameSchema,
  /** Null for the emergency fund. */
  icon: goalIconSchema.nullable(),
  walletId: idSchema,
  /** The balance of the goal's wallet, which a manual entry can take below 0. */
  saved: vndSignedTotalSchema,
  /**
   * Null for a fund that has no average yet. A fund's target comes from sums, so
   * it may pass the cap of one entry.
   */
  target: vndTotalSchema.nullable(),
  deadline: goalMonthSchema.nullable(),
  months: monthsSchema.nullable(),
  percent: z.int().min(0).max(100).nullable(),
  auto: goalAutoSchema.nullable(),
  neededPerMonth: vndTotalSchema.nullable(),
  status: goalStatusSchema.nullable(),
  projectedMonth: goalMonthSchema.nullable(),
  /** How far the projected month is past the deadline, 0 when it is not. */
  monthsLate: z.int().min(0).nullable(),
  /** Months of spending covered, in tenths; the emergency fund only. */
  runwayTenths: z.int().min(0).nullable(),
});

/** A transfer into or out of a goal's wallet. */
export const goalTransferKindSchema = z.enum(['auto', 'manual', 'withdraw']);

export const goalTransferSchema = z.object({
  transactionId: idSchema,
  goalId: idSchema,
  kind: goalTransferKindSchema,
  amount: vndAmountSchema,
  /** The wallet on the other side. */
  otherWalletId: idSchema,
  occurredAt: isoDateTimeSchema,
});

export const goalsViewSchema = z.object({
  emergency: goalSchema.nullable(),
  goals: z.array(goalSchema),
  totals: z.object({
    saved: vndSignedTotalSchema,
    count: z.int().min(0),
    autoMonthly: vndTotalSchema,
    autoCount: z.int().min(0),
  }),
  /** The past periods that the emergency fund averages. */
  basis: z.object({
    periods: z.array(
      z.object({
        start: isoDateSchema,
        end: isoDateSchema,
        spent: vndTotalSchema,
      }),
    ),
    average: vndTotalSchema.nullable(),
  }),
  recent: z.array(goalTransferSchema),
});

/** Turning it on says that the money really moves each month. */
export const goalAutoInputSchema = z.strictObject({
  enabled: z.boolean(),
  amount: vndAmountSchema,
  day: daySchema,
  walletId: idSchema,
});

const newGoalWalletSchema = z.strictObject({
  name: newWalletNameSchema,
  type: z.enum(['cash', 'bank', 'ewallet']),
  /** The money already saved. */
  openingBalance: vndNonNegativeSchema,
});

const walletChoice = {
  walletId: idSchema.optional(),
  newWallet: newGoalWalletSchema.optional(),
  auto: goalAutoInputSchema.optional(),
};

export const createGoalInputSchema = z
  .discriminatedUnion('kind', [
    z.strictObject({
      kind: z.literal('emergency'),
      months: monthsSchema,
      ...walletChoice,
    }),
    z.strictObject({
      kind: z.literal('sinking'),
      name: goalNameSchema,
      icon: goalIconSchema,
      target: vndAmountSchema,
      deadline: goalMonthSchema,
      ...walletChoice,
    }),
  ])
  .superRefine((input, context) => {
    if ((input.walletId === undefined) === (input.newWallet === undefined)) {
      context.addIssue({
        code: 'custom',
        path: ['walletId'],
        message: 'Send either walletId or newWallet',
      });
    }
  });

/**
 * Only the fields sent change; `auto: null` forgets the auto-contribution. Which
 * fields a goal has depends on its kind, which the server judges.
 */
export const updateGoalInputSchema = z
  .strictObject({
    name: goalNameSchema.optional(),
    icon: goalIconSchema.optional(),
    target: vndAmountSchema.optional(),
    deadline: goalMonthSchema.optional(),
    months: monthsSchema.optional(),
    auto: goalAutoInputSchema.nullable().optional(),
  })
  .refine((input) => Object.keys(input).length > 0, {
    message: 'Send at least one field to change',
  });

/** `in` adds to the goal from `walletId`; `out` takes from the goal to it. */
export const goalContributionInputSchema = z.strictObject({
  direction: z.enum(['in', 'out']),
  amount: vndAmountSchema,
  walletId: idSchema,
});

export type GoalKind = z.output<typeof goalKindSchema>;
export type GoalIcon = z.output<typeof goalIconSchema>;
export type GoalAuto = z.output<typeof goalAutoSchema>;
export type Goal = z.output<typeof goalSchema>;
export type GoalWire = z.input<typeof goalSchema>;
export type GoalTransferKind = z.output<typeof goalTransferKindSchema>;
export type GoalTransfer = z.output<typeof goalTransferSchema>;
export type GoalsView = z.output<typeof goalsViewSchema>;
export type GoalsViewWire = z.input<typeof goalsViewSchema>;
export type GoalAutoInput = z.output<typeof goalAutoInputSchema>;
export type CreateGoalInput = z.output<typeof createGoalInputSchema>;
export type UpdateGoalInput = z.output<typeof updateGoalInputSchema>;
export type GoalContributionInput = z.output<
  typeof goalContributionInputSchema
>;
