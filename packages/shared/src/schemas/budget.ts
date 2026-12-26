import type { Language } from '../i18n.js';
import { z } from 'zod';
import {
  idSchema,
  isoDateSchema,
  vndAmountSchema,
  vndNonNegativeSchema,
  vndSignedTotalSchema,
  vndTotalSchema,
} from './common.js';

// A total is defined in common.ts, beside the other money codecs, and is
// still exported from here for the callers that read it with the budget.
export { vndSignedTotalSchema, vndTotalSchema };
export type { VndTotal } from './common.js';

/** The four ways that a workspace may plan its money (ADR-032). */
export const budgetMethods = [
  'jars',
  'fifty_thirty_twenty',
  'envelopes',
  'zero_based',
] as const;
export const budgetMethodSchema = z.enum(budgetMethods);
export type BudgetMethod = z.output<typeof budgetMethodSchema>;

/**
 * A share of income in basis points: 5500 is 55%. Whole, so that a share is
 * summed and compared without floating point.
 */
export const shareBpsSchema = z.int().min(0).max(10_000);
export type ShareBps = z.output<typeof shareBpsSchema>;

/** Shares that must add up to the whole income. */
export const sharesSchema = z
  .array(shareBpsSchema)
  .min(1)
  .max(10)
  .refine(
    (shares) => shares.reduce((sum, share) => sum + share, 0) === 10_000,
    {
      message: 'shares must add up to 100%',
    },
  );

/** The calendar month that a budget counts, as `YYYY-MM` (ADR-105). */
export const budgetMonthSchema = z
  .string()
  .regex(/^[1-9]\d{3}-(0[1-9]|1[0-2])$/, 'A month is written as YYYY-MM');
export type BudgetMonth = z.output<typeof budgetMonthSchema>;

/** The first and the last day of that month: both days included. */
export const budgetPeriodSchema = z.object({
  start: isoDateSchema,
  end: isoDateSchema,
});
export type BudgetPeriod = z.output<typeof budgetPeriodSchema>;

/** A jar, an envelope, or a zero-based line: a limit with nothing else. */
export const bucketSchema = z.object({
  id: idSchema,
  name: z.string().trim().min(1).max(60),
  /** The share of income that the bucket was given; null when typed by hand. */
  shareBps: shareBpsSchema.nullable(),
  limit: vndNonNegativeSchema,
});
export type Bucket = z.output<typeof bucketSchema>;

/** The names and default shares that S04 offers before the owner edits them. */
export const JAR_DEFAULTS = [
  {
    key: 'essentials',
    names: { vi: 'Thiết yếu', en: 'Essentials' },
    shareBps: 5500,
  },
  {
    key: 'savings',
    names: { vi: 'Tiết kiệm', en: 'Savings' },
    shareBps: 1000,
  },
  {
    key: 'education',
    names: { vi: 'Giáo dục', en: 'Education' },
    shareBps: 1000,
  },
  {
    key: 'enjoyment',
    names: { vi: 'Hưởng thụ', en: 'Enjoyment' },
    shareBps: 1000,
  },
  {
    key: 'freedom',
    names: { vi: 'Tự do tài chính', en: 'Financial freedom' },
    shareBps: 1000,
  },
  { key: 'giving', names: { vi: 'Cho đi', en: 'Giving' }, shareBps: 500 },
] as const;

export const FIFTY_THIRTY_TWENTY_DEFAULTS = [
  { key: 'needs', names: { vi: 'Nhu cầu', en: 'Needs' }, shareBps: 5000 },
  { key: 'wants', names: { vi: 'Mong muốn', en: 'Wants' }, shareBps: 3000 },
  {
    key: 'savings',
    names: { vi: 'Tiết kiệm và trả nợ', en: 'Savings and debt repayment' },
    shareBps: 2000,
  },
] as const;

type PresetKey = (
  typeof JAR_DEFAULTS | typeof FIFTY_THIRTY_TWENTY_DEFAULTS
)[number]['key'];

/** The buckets a method starts with, named in a language (ADR-090). */
export function presetBuckets(
  method: BudgetMethod,
  language: Language = 'vi',
): { key: PresetKey; name: string; shareBps: number }[] {
  const preset =
    method === 'jars'
      ? JAR_DEFAULTS
      : method === 'fifty_thirty_twenty'
        ? FIFTY_THIRTY_TWENTY_DEFAULTS
        : [];
  return preset.map(({ key, names, shareBps }) => ({
    key,
    name: names[language],
    shareBps,
  }));
}

/** The jars whose only job is to be set aside: they have no pace (ADR-032). */
export const SAVING_JAR_KEYS: readonly string[] = ['savings', 'freedom'];

/** How a bucket stands against its plan. "Over plan" comes first. */
export const bucketStatuses = [
  'over_plan',
  'ahead_of_pace',
  'on_pace',
] as const;
export const bucketStatusSchema = z.enum(bucketStatuses);
export type BucketStatus = z.output<typeof bucketStatusSchema>;

/** Six jars with edited shares still have to add up to the whole income. */
export const jarSharesSchema = sharesSchema.refine(
  (shares) => shares.length === JAR_DEFAULTS.length,
  { message: 'six jars' },
);

/** A plan starts from its method alone: the income is read, never typed. */
export const budgetSetupSchema = z.object({ method: budgetMethodSchema });
export type BudgetSetup = z.output<typeof budgetSetupSchema>;

/**
 * What a bucket is for: a group holds a share of income, a bucket a limit of
 * its own, and "other" the sibling that an over-plan bucket is covered from.
 */
export const budgetBucketRoles = ['group', 'bucket', 'other'] as const;
export const budgetBucketRoleSchema = z.enum(budgetBucketRoles);
export type BudgetBucketRole = z.output<typeof budgetBucketRoleSchema>;

/** How much of a month has passed, counting today. */
export const budgetPaceSchema = z.object({
  elapsedDays: z.int().min(1),
  totalDays: z.int().min(1),
});
export type BudgetPace = z.output<typeof budgetPaceSchema>;

/** One bucket as S04 shows it: its limit, its spending, and where it stands. */
export const budgetBucketViewSchema = z.object({
  id: idSchema,
  parentId: idSchema.nullable(),
  /** `savings` and the like, for the rules that a name alone cannot carry. */
  key: z.string().nullable(),
  role: budgetBucketRoleSchema,
  name: z.string().trim().min(1).max(60),
  shareBps: shareBpsSchema.nullable(),
  /** A group's is a part of the income, which is a sum: a total like it. */
  limit: vndTotalSchema,
  spent: vndTotalSchema,
  expected: vndTotalSchema,
  /** Null where a bucket has no pace, such as a jar to set aside. */
  status: bucketStatusSchema.nullable(),
});
export type BudgetBucketView = z.output<typeof budgetBucketViewSchema>;

/** A category that the method does not map, shown on a line of its own. */
export const budgetUnmappedLineSchema = z.object({
  categoryId: idSchema,
  name: z.string().trim().min(1).max(100),
  spent: vndTotalSchema,
});
export type BudgetUnmappedLine = z.output<typeof budgetUnmappedLineSchema>;

/** The bucket of the method that a category's spending is counted in. */
export const budgetMappingViewSchema = z.object({
  categoryId: idSchema,
  bucketId: idSchema,
});
export type BudgetMappingView = z.output<typeof budgetMappingViewSchema>;

/** The plan of a workspace, as S04 shows it. */
export const budgetPlanViewSchema = z.object({
  method: budgetMethodSchema,
  /** Moves with every write, so an offer cannot outlive the plan it saw. */
  revision: z.int().min(0),
});
export type BudgetPlanView = z.output<typeof budgetPlanViewSchema>;

/** One income of the month, and whether the budget splits it. */
export const budgetIncomeLineSchema = z.object({
  id: idSchema,
  title: z.string().nullable(),
  categoryId: idSchema.nullable(),
  /** Its day on the workspace's clock. */
  day: isoDateSchema,
  amount: vndAmountSchema,
  included: z.boolean(),
});
export type BudgetIncomeLine = z.output<typeof budgetIncomeLineSchema>;

/** The income that the budget splits (ADR-105). */
export const budgetIncomeSchema = z.object({
  /** The ticked incomes of the month, or of the month before it. */
  total: vndTotalSchema,
  /** The month before, while it stands in for a month with none ticked. */
  provisionalFrom: budgetMonthSchema.nullable(),
  /** Every income of the month itself, the newest first, ticked or not. */
  transactions: z.array(budgetIncomeLineSchema),
});
export type BudgetIncome = z.output<typeof budgetIncomeSchema>;

/** Everything S04 and S08 read for one month, always live. */
export const budgetViewSchema = z.object({
  /** Null before the workspace has a plan, which is when S08 opens. */
  plan: budgetPlanViewSchema.nullable(),
  period: budgetPeriodSchema,
  pace: budgetPaceSchema,
  income: budgetIncomeSchema,
  buckets: z.array(budgetBucketViewSchema),
  /** The mapping that the spending is counted with. */
  mapping: z.array(budgetMappingViewSchema),
  unmapped: z.array(budgetUnmappedLineSchema),
  /**
   * What zero-based still has to place, below zero when it placed more than the
   * income; 0 for the other methods.
   */
  unassigned: vndSignedTotalSchema,
  /** Every đồng of spending in the month, mapped or not. */
  spentTotal: vndTotalSchema,
  /**
   * The net moved into savings wallets in the month, never below zero. It is
   * counted in the savings jar and is no spending (ADR-095).
   */
  setAside: vndTotalSchema,
});
export type BudgetView = z.output<typeof budgetViewSchema>;

/** The month that S04 asks for, or writes in; absent is the current one. */
export const budgetViewQuerySchema = z.object({
  month: budgetMonthSchema.optional(),
});
export type BudgetViewQuery = z.output<typeof budgetViewQuerySchema>;

/** What S04 may change on the plan itself. */
export const budgetPlanUpdateSchema = z.object({ method: budgetMethodSchema });
export type BudgetPlanUpdate = z.output<typeof budgetPlanUpdateSchema>;

/** Whether the budget splits one income transaction. */
export const budgetIncomeUpdateSchema = z.object({ included: z.boolean() });
export type BudgetIncomeUpdate = z.output<typeof budgetIncomeUpdateSchema>;

/** A bucket that S04 adds: a limit of its own, under a jar or at the top. */
export const budgetBucketCreateSchema = z.object({
  name: z.string().trim().min(1).max(60),
  parentId: idSchema.nullable().optional(),
  /** "Khác" is the sibling that an over-plan bucket is covered from. */
  role: z.enum(['bucket', 'other']).optional(),
  limit: vndNonNegativeSchema,
});
export type BudgetBucketCreate = z.output<typeof budgetBucketCreateSchema>;

/** What S04 may change on a bucket: its name, or the limit it holds itself. */
export const budgetBucketUpdateSchema = z
  .object({
    name: z.string().trim().min(1).max(60).optional(),
    limit: vndNonNegativeSchema.optional(),
    /**
     * The limit the owner was looking at. A cover or another edit may have moved
     * it since, and this draft must not put the old one back.
     */
    expectedLimit: vndNonNegativeSchema.optional(),
  })
  .refine((value) => value.name !== undefined || value.limit !== undefined, {
    message: 'nothing to change',
  });
export type BudgetBucketUpdate = z.output<typeof budgetBucketUpdateSchema>;

/**
 * The shares of every jar at once. They are written together because they must
 * add up to the whole income, which one share on its own can never do.
 */
export const budgetSharesSchema = z.object({
  /** One entry per jar: the whole set is what adds up to 100%. */
  shares: z
    .array(z.object({ bucketId: idSchema, shareBps: shareBpsSchema }))
    .min(1)
    .max(10),
});
export type BudgetShares = z.output<typeof budgetSharesSchema>;

/** The bucket of the method that a category's spending belongs to. */
export const budgetMappingUpdateSchema = z.object({
  bucketId: idSchema.nullable(),
});
export type BudgetMappingUpdate = z.output<typeof budgetMappingUpdateSchema>;

/** A full cover of an over-plan bucket from "Khác" in the same jar. */
export const budgetCoverSchema = z.object({
  /** The revision of the plan the owner was looking at. */
  expectedRevision: z.int().min(0),
  bucketId: idSchema,
  /** The "Khác" the owner confirmed, never one that only looks the same. */
  sourceBucketId: idSchema,
  /** The first day of the month the offer belonged to. */
  periodStart: isoDateSchema,
  amount: vndAmountSchema,
  /** The two limits the owner saw; the cover writes nothing if either moved. */
  expectedBucketLimit: vndNonNegativeSchema,
  expectedSourceLimit: vndNonNegativeSchema,
});
export type BudgetCover = z.output<typeof budgetCoverSchema>;
