import { z } from 'zod';
import {
  MAX_RECURRENCE_TEXT_LENGTH,
  parseRecurrenceRule,
  recurrenceStartProblem,
} from '../recurrence.js';
import {
  idSchema,
  isoDateSchema,
  isoDateTimeSchema,
  vndAmountSchema,
} from './common.js';

/** A rule creates income or expenses only: recurring transfers come later. */
export const recurringRuleKindSchema = z.enum(['expense', 'income']);

export const recurringRuleStatusSchema = z.enum(['active', 'paused', 'ended']);

/** Who or what paused a rule. A code, so no message is stored or sent. */
export const recurringPauseReasonSchema = z.enum([
  'owner',
  'wallet_invalid',
  'category_invalid',
]);

const titleSchema = z.string().trim().min(1).max(100);
const noteSchema = z.string().trim().max(500);

const rruleTextSchema = z
  .string()
  .max(MAX_RECURRENCE_TEXT_LENGTH)
  .superRefine((text, context) => {
    const parsed = parseRecurrenceRule(text);
    if (!parsed.ok) {
      context.addIssue({ code: 'custom', message: parsed.message });
    }
  });

export const recurringRuleSchema = z.object({
  id: idSchema,
  kind: recurringRuleKindSchema,
  amount: vndAmountSchema,
  walletId: idSchema,
  categoryId: idSchema,
  title: titleSchema.nullable(),
  note: noteSchema.nullable(),
  rrule: z.string(),
  startsOn: isoDateSchema,
  /** The earliest date still owed; null when the rule has no date left. */
  nextRunOn: isoDateSchema.nullable(),
  status: recurringRuleStatusSchema,
  pausedAt: isoDateTimeSchema.nullable(),
  pauseReason: recurringPauseReasonSchema.nullable(),
});

export const recurringRuleListSchema = z.object({
  rules: z.array(recurringRuleSchema),
});

export const createRecurringRuleInputSchema = z
  .strictObject({
    kind: recurringRuleKindSchema,
    amount: vndAmountSchema,
    walletId: idSchema,
    categoryId: idSchema,
    title: titleSchema.optional(),
    note: noteSchema.optional(),
    rrule: rruleTextSchema,
    startsOn: isoDateSchema,
  })
  .superRefine(({ rrule, startsOn }, context) => {
    const parsed = parseRecurrenceRule(rrule);
    if (!parsed.ok) return;
    const problem = recurrenceStartProblem(parsed.rule, startsOn);
    if (problem) {
      context.addIssue({
        code: 'custom',
        path: [problem.path],
        message: problem.message,
      });
    }
  });

/**
 * Only the fields sent change; null clears a title or a note. A new schedule
 * also needs a `startsOn` of today or later, which only the server can judge.
 */
export const updateRecurringRuleInputSchema = z
  .strictObject({
    kind: recurringRuleKindSchema.optional(),
    amount: vndAmountSchema.optional(),
    walletId: idSchema.optional(),
    categoryId: idSchema.optional(),
    title: titleSchema.nullable().optional(),
    note: noteSchema.nullable().optional(),
    rrule: rruleTextSchema.optional(),
    startsOn: isoDateSchema.optional(),
  })
  .refine((input) => Object.keys(input).length > 0, {
    message: 'Send at least one field to change',
  });

export type RecurringRuleKind = z.output<typeof recurringRuleKindSchema>;
export type RecurringRuleStatus = z.output<typeof recurringRuleStatusSchema>;
export type RecurringPauseReason = z.output<typeof recurringPauseReasonSchema>;
export type RecurringRule = z.output<typeof recurringRuleSchema>;
export type RecurringRuleWire = z.input<typeof recurringRuleSchema>;
export type RecurringRuleListWire = z.input<typeof recurringRuleListSchema>;
export type CreateRecurringRuleInput = z.output<
  typeof createRecurringRuleInputSchema
>;
export type UpdateRecurringRuleInput = z.output<
  typeof updateRecurringRuleInputSchema
>;
