import { z } from 'zod';
import { vndSignedTotalSchema, vndTotalSchema } from './budget.js';
import { idSchema, isoDateSchema } from './common.js';
import { debtKindSchema } from './debt.js';
import { goalMonthSchema } from './goal.js';
import { transactionSchema } from './transaction.js';

// Every figure here is summed or derived, so each travels as a total: a capped
// codec would make the screen fail once enough entries add up (ADR-039).

export const overviewSchema = z.object({
  totalAssets: vndSignedTotalSchema,
  monthIncome: vndTotalSchema,
  monthExpense: vndTotalSchema,
  todayTransactions: z.array(transactionSchema),
});

export type Overview = z.output<typeof overviewSchema>;
export type OverviewWire = z.input<typeof overviewSchema>;

/**
 * What the getting-started card cannot learn from the reads the overview
 * already makes (ADR-083).
 */
export const gettingStartedSchema = z.object({
  /** Whether the workspace has a transaction that is not deleted. */
  transaction: z.boolean(),
});

export type GettingStarted = z.output<typeof gettingStartedSchema>;

/** What one parent category, with its children, adds up to. */
export const overviewCategorySchema = z.object({
  categoryId: idSchema,
  name: z.string().min(1).max(100),
  amount: vndTotalSchema,
});

/** A category that money was spent on, beside what it took last month. */
export const overviewSpendingCategorySchema = overviewCategorySchema.extend({
  /** Spent over the same days of last month; 0 where nothing was. */
  previous: vndTotalSchema,
});

/** A debt or a recurring expense that comes up in the next days. */
export const upcomingPaymentSchema = z.object({
  type: z.enum(['debt', 'recurring']),
  /** The debt's or the recurring rule's. */
  id: idSchema,
  name: z.string().min(1).max(200),
  dueOn: isoDateSchema,
  amount: vndTotalSchema,
});

/** `key` names the subject and its time, so that "Để sau" hides only that. */
const key = z.string().min(1).max(200);

export const overviewSuggestionSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('debt_due'),
    key,
    debtId: idSchema,
    debtName: z.string().min(1).max(100),
    kind: debtKindSchema,
    dueOn: isoDateSchema,
    amount: vndTotalSchema,
  }),
  z.object({
    type: z.literal('bucket_high'),
    key,
    bucketName: z.string().min(1).max(60),
    spent: vndTotalSchema,
    limit: vndTotalSchema,
    percent: z.int().min(0),
  }),
  z.object({
    type: z.literal('goal_behind'),
    key,
    goalId: idSchema,
    goalName: z.string().min(1).max(100),
    saved: vndSignedTotalSchema,
    target: vndTotalSchema,
    deadline: goalMonthSchema,
    neededPerMonth: vndTotalSchema,
  }),
  z.object({
    type: z.literal('category_up'),
    key,
    categoryId: idSchema,
    categoryName: z.string().min(1).max(100),
    spent: vndTotalSchema,
    average: vndTotalSchema,
    /** How far above the average, rounded down. */
    percent: z.int().min(0),
  }),
]);

/**
 * What moved since earlier days (ADR-069): the total against the end of the
 * same day last month, and each wallet since day 1 of this one.
 */
const changesSchema = z.object({
  /** Null where the workspace did not exist on that day. */
  total: z
    .object({
      /** That day of last month. */
      day: isoDateSchema,
      /** The total at its end. */
      previous: vndSignedTotalSchema,
      /** What the total moved since. */
      amount: vndSignedTotalSchema,
    })
    .nullable(),
  /** What moved in and out of each wallet; an opening balance is not in it. */
  wallets: z.array(
    z.object({ walletId: idSchema, amount: vndSignedTotalSchema }),
  ),
});

/** The points of the lines of the figure cards, oldest first (ADR-069). */
const trendsSchema = z.object({
  /** What was owed at the end of each month; the last is owed now. */
  debt: z
    .array(z.object({ month: goalMonthSchema, owed: vndTotalSchema }))
    .min(1)
    .max(6),
  /** What each budget period had left; none without a plan. */
  budget: z
    .array(z.object({ start: isoDateSchema, left: vndTotalSchema }))
    .max(6),
});

/** What S01 shows beyond `/overview` (ADR-039). */
export const overviewInsightsSchema = z.object({
  /** The workspace's current month. */
  month: goalMonthSchema,
  /**
   * Total assets at the end of each month, oldest first; the last is now. Only
   * the wallets counted today are in them (ADR-065).
   */
  assets: z
    .array(z.object({ month: goalMonthSchema, total: vndSignedTotalSchema }))
    .min(1)
    .max(12),
  /**
   * What came in and was spent in each of those months, the current one up to
   * today. Transfers and balance adjustments are neither (ADR-068).
   */
  cashFlow: z
    .array(
      z.object({
        month: goalMonthSchema,
        income: vndTotalSchema,
        expense: vndTotalSchema,
      }),
    )
    .min(1)
    .max(12),
  changes: changesSchema,
  trends: trendsSchema,
  income: z.object({
    total: vndTotalSchema,
    /** The month before, over the same days. */
    previousTotal: vndTotalSchema,
    categories: z.array(overviewCategorySchema),
  }),
  spending: z.object({
    total: vndTotalSchema,
    /** The month before, over the same days. */
    previousTotal: vndTotalSchema,
    categories: z.array(overviewSpendingCategorySchema),
  }),
  upcoming: z.object({
    /** By date. */
    payments: z.array(upcomingPaymentSchema),
    total: vndTotalSchema,
  }),
  /** At most one of each type, the most urgent first. */
  suggestions: z.array(overviewSuggestionSchema).max(4),
});

export type OverviewCategory = z.output<typeof overviewCategorySchema>;
export type OverviewSpendingCategory = z.output<
  typeof overviewSpendingCategorySchema
>;
export type CashFlowMonth = OverviewInsights['cashFlow'][number];
export type UpcomingPayment = z.output<typeof upcomingPaymentSchema>;
export type OverviewSuggestion = z.output<typeof overviewSuggestionSchema>;
export type OverviewInsights = z.output<typeof overviewInsightsSchema>;
