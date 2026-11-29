import { z } from 'zod';
import { splitQuickInput } from '../quick-input.js';
import { aiLastCallSchema } from './ai-provider.js';
import { categoryKindSchema } from './category.js';
import { idSchema, isoDateSchema, vndAmountSchema } from './common.js';
import {
  merchantSchema,
  parsedTxSchema,
  withOption,
  type ParsedTx,
} from './parsed-tx.js';
import { transactionSchema, transactionSplitSchema } from './transaction.js';

const MAX_TEXT = 500;
const MAX_ITEMS = 20;
const MAX_OPTIONS = 4;

// PostgreSQL stores neither a NUL nor half of a surrogate pair.
function isStorable(text: string): boolean {
  return !text.includes('\0') && !/\p{Cs}/u.test(text);
}

const UNSTORABLE = 'has a character that cannot be stored';

/**
 * Whether a parse record can hold these items. A provider chooses their texts,
 * which `parsedTxSchema` does not check for this.
 */
export function canKeepItems(items: readonly ParsedTx[]): boolean {
  return items.every(({ merchant, question }) =>
    [
      merchant,
      question?.text,
      ...(question?.options.flatMap(({ label, values }) => [
        label,
        values.merchant,
      ]) ?? []),
    ].every((text) => text == null || isStorable(text)),
  );
}

export const parseQuickAddInputSchema = z.strictObject({
  text: z
    .string()
    .trim()
    .max(MAX_TEXT)
    .refine(isStorable, UNSTORABLE)
    .refine((text) => {
      const { length } = splitQuickInput(text);
      return length >= 1 && length <= MAX_ITEMS;
    }, `must hold 1 to ${MAX_ITEMS} items`),
});

const parseItemSchema = z.object({
  /** The part of the sentence that this item was read from. */
  text: z.string(),
  parsed: parsedTxSchema,
});

/** A profile that a parse tried. Nothing that its provider wrote is here. */
const parseAttemptSchema = aiLastCallSchema
  .pick({ outcome: true, httpStatus: true })
  .extend({ id: idSchema, name: z.string() });

export const quickAddParseSchema = z.object({
  id: idSchema,
  items: z.array(parseItemSchema),
  /** The profile whose result was used; null for the rule engine. */
  provider: z.object({ id: idSchema, name: z.string() }).nullable(),
  /** The profiles tried, in the order of the chain; empty when none was. */
  attempts: z.array(parseAttemptSchema),
});

const countSchema = z.int().min(0);

/** The parses of one calendar month in the workspace timezone, as numbers. */
export const quickAddFiguresSchema = z.object({
  month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
  parses: countSchema,
  /** The parses that were ever saved, also those undone later. */
  saved: countSchema,
  correctFirstTry: countSchema,
  /** Over every parse of the month; null without one. */
  averageLatencyMs: countSchema.nullable(),
  /** The parses in which the first profile tried gave no result. */
  firstProviderFailed: countSchema,
});

/** The items as a parse record keeps them. */
export const parseRecordItemsSchema = z.array(
  parseItemSchema.extend({
    /** The `pattern` of a `RuleItem`, which learning needs. */
    pattern: z.string().min(1).nullable(),
  }),
);

// Lowercase, as the database returns them, so that ids compare as text.
const savedIdSchema = idSchema.overwrite((id) => id.toLowerCase());

const savedFields = {
  kind: categoryKindSchema,
  amount: vndAmountSchema,
  title: merchantSchema.refine(
    (title) => title === null || isStorable(title),
    UNSTORABLE,
  ),
  categoryId: savedIdSchema,
  walletId: savedIdSchema,
  // The format also allows a year 0000, which PostgreSQL does not have.
  occurredAt: isoDateSchema.refine(
    (date) => !date.startsWith('0000'),
    'is not a date',
  ),
  split: z
    .strictObject(transactionSplitSchema.omit({ myShare: true }).shape)
    .nullable(),
};

interface SplitFields {
  kind: 'expense' | 'income';
  amount: bigint;
  split: { totalAmount: bigint } | null;
}

// The rules of a manual transaction for a split.
function splitRules<T extends SplitFields>(
  { kind, amount, split }: T,
  ctx: z.RefinementCtx<T>,
) {
  if (!split) return;
  if (kind !== 'expense') {
    ctx.addIssue({
      code: 'custom',
      path: ['split'],
      message: 'only an expense can have a split',
    });
  } else if (split.totalAmount < amount) {
    ctx.addIssue({
      code: 'custom',
      path: ['split', 'totalAmount'],
      message: 'totalAmount must be at least the amount',
    });
  }
}

/** An item as the user saved it. */
export const savedItemSchema = z
  .strictObject(savedFields)
  .superRefine(splitRules);

const saveItemSchema = z
  .strictObject({
    /** The position of the item in the parse. */
    index: z
      .int()
      .min(0)
      .max(MAX_ITEMS - 1),
    /** The chosen option of the item's question; null without a question. */
    option: z
      .int()
      .min(0)
      .max(MAX_OPTIONS - 1)
      .nullable(),
    ...savedFields,
  })
  .superRefine(splitRules);

export const pendingItemSchema = z.strictObject({
  index: z
    .int()
    .min(0)
    .max(MAX_ITEMS - 1),
  option: z
    .int()
    .min(0)
    .max(MAX_OPTIONS - 1)
    .nullable(),
  ...savedFields,
  amount: savedFields.amount.nullable(),
  categoryId: savedFields.categoryId.nullable(),
  walletId: savedFields.walletId.nullable(),
});

export const pendingRecordSchema = z.strictObject({
  learn: z.boolean(),
  items: z.array(pendingItemSchema).min(1).max(MAX_ITEMS),
});

export const pendingItemsResponseSchema = z.object({
  items: z.array(
    pendingItemSchema.extend({
      parseId: idSchema,
      text: z.string(),
      parsed: parsedTxSchema,
      createdAt: z.iso.datetime(),
    }),
  ),
});

export const confirmPendingItemInputSchema = z
  .strictObject({
    option: z
      .int()
      .min(0)
      .max(MAX_OPTIONS - 1)
      .nullable(),
    ...savedFields,
  })
  .superRefine(splitRules);

/** An item of the parse not saved or pending is dropped. */
export const saveQuickAddInputSchema = z
  .strictObject({
    /** "Ghi nhớ cách tôi sửa": learn from what was corrected. */
    learn: z.boolean().default(true),
    items: z
      .array(saveItemSchema)
      .min(1)
      .max(MAX_ITEMS)
      .superRefine((items, ctx) => {
        const seen = new Set<number>();
        items.forEach(({ index }, position) => {
          if (seen.has(index)) {
            ctx.addIssue({
              code: 'custom',
              path: [position, 'index'],
              message: 'an item can be saved only once',
            });
          }
          seen.add(index);
        });
      }),
    pending: z.array(pendingItemSchema).max(MAX_ITEMS).optional(),
  })
  .superRefine(({ items, pending }, ctx) => {
    const seen = new Set(items.map(({ index }) => index));
    pending?.forEach(({ index }, position) => {
      if (seen.has(index)) {
        ctx.addIssue({
          code: 'custom',
          path: ['pending', position, 'index'],
          message: 'an item can be saved only once',
        });
      }
      seen.add(index);
    });
  });

export type PendingItem = z.output<typeof pendingItemSchema>;
export type PendingItemWire = z.input<typeof pendingItemSchema>;
export type PendingRecord = z.output<typeof pendingRecordSchema>;
export type PendingRecordWire = z.input<typeof pendingRecordSchema>;
export type PendingItemsResponse = z.output<typeof pendingItemsResponseSchema>;
export type PendingListItem = PendingItemsResponse['items'][number];
export type ConfirmPendingItemInput = z.output<
  typeof confirmPendingItemInputSchema
>;

export const savedQuickAddSchema = z.object({
  transactions: z.array(transactionSchema),
});

export type ParseQuickAddInput = z.output<typeof parseQuickAddInputSchema>;
export type QuickAddParse = z.output<typeof quickAddParseSchema>;
export type QuickAddAttempt = z.output<typeof parseAttemptSchema>;
export type QuickAddFigures = z.output<typeof quickAddFiguresSchema>;
export type QuickAddParseWire = z.input<typeof quickAddParseSchema>;
export type ParseRecordItem = z.output<typeof parseRecordItemsSchema>[number];
export type ParseRecordItemWire = z.input<
  typeof parseRecordItemsSchema
>[number];
export type SavedItem = z.output<typeof savedItemSchema>;
export type SavedItemWire = z.input<typeof savedItemSchema>;
export type SaveQuickAddItem = z.output<typeof saveItemSchema>;
export type SaveQuickAddItemWire = z.input<typeof saveItemSchema>;
export type SaveQuickAddInput = z.output<typeof saveQuickAddInputSchema>;
export type SaveQuickAddInputWire = z.input<typeof saveQuickAddInputSchema>;
export type SavedQuickAddWire = z.input<typeof savedQuickAddSchema>;

/**
 * What a saved item is compared with: the parse result with the chosen option
 * applied. Null when `option` does not fit the item: it must name an option of
 * its question, and be null without one.
 */
export function baselineOf(
  parsed: ParsedTx,
  option: number | null,
): ParsedTx | null {
  if (parsed.question === null) return option === null ? parsed : null;
  const chosen = option === null ? undefined : parsed.question.options[option];
  return chosen ? { ...withOption(parsed, chosen), question: null } : null;
}

/**
 * What the user changed. A field that the parse left empty counts as changed,
 * and the title is not compared.
 */
export function compareWithBaseline(saved: SavedItem, baseline: ParsedTx) {
  const category = saved.categoryId !== baseline.categoryId?.toLowerCase();
  const wallet = saved.walletId !== baseline.walletId?.toLowerCase();
  const corrected =
    category ||
    wallet ||
    saved.kind !== baseline.kind ||
    saved.amount !== baseline.amount ||
    saved.occurredAt !== baseline.occurredAt ||
    saved.split?.totalAmount !== baseline.split?.totalAmount ||
    saved.split?.peopleCount !== baseline.split?.peopleCount;
  return { category, wallet, corrected };
}

/**
 * Whether no item was left out and none was corrected. The indexes of `saved`
 * must be distinct, as `saveQuickAddInputSchema` ensures.
 */
export function isCorrectOnFirstTry(
  parsed: readonly ParsedTx[],
  saved: readonly SaveQuickAddItem[],
): boolean {
  return (
    saved.length === parsed.length &&
    saved.every((item) => {
      const result = parsed[item.index];
      const baseline = result ? baselineOf(result, item.option) : null;
      return (
        baseline !== null && !compareWithBaseline(item, baseline).corrected
      );
    })
  );
}
