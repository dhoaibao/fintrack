import { z } from 'zod';
import { categoryKindSchema } from './category.js';
import { idSchema, isoDateSchema, vndAmountSchema } from './common.js';
import { transactionSplitSchema } from './transaction.js';

// A blank merchant is no merchant. This is a codec because z.encode rejects a
// one-way transform, and API responses have to be encoded.
export const merchantSchema = z.codec(
  z.string().trim().max(100).nullable(),
  z.string().min(1).max(100).nullable(),
  {
    decode: (text) => (text === '' ? null : text),
    encode: (merchant) => merchant,
  },
);

const fields = {
  kind: categoryKindSchema,
  amount: vndAmountSchema.nullable(),
  merchant: merchantSchema,
  categoryId: idSchema.nullable(),
  walletId: idSchema.nullable(),
  occurredAt: isoDateSchema,
  split: transactionSplitSchema.omit({ myShare: true }).nullable(),
};

// A key set to undefined would still replace the item's value when spread.
function setOnly<T extends object>(values: T): T {
  return Object.fromEntries(
    Object.entries(values).filter(([, value]) => value !== undefined),
  ) as T;
}

const optionSchema = z.object({
  label: z.string().trim().min(1).max(60),
  values: z.object(fields).partial().overwrite(setOnly),
});

const itemSchema = z.object({
  ...fields,
  confidence: z.number().min(0).max(1),
  question: z
    .object({
      text: z.string().trim().min(1).max(200),
      options: z.array(optionSchema).min(2).max(4),
    })
    .nullable(),
});

type Item = z.output<typeof itemSchema>;
type Option = z.output<typeof optionSchema>;

export function withOption(item: Item, option: Option): Item {
  // Also here, because encoding reaches this before the option is cleaned.
  return { ...item, ...setOnly(option.values) };
}

/**
 * The item as it stands, and as it is with each option chosen. `stated` holds
 * what the choice itself says, without what an option inherits.
 */
function choicesOf(item: Item) {
  return [
    { choice: item, stated: item as Option['values'], path: [] },
    ...(item.question?.options.map((option, index) => ({
      choice: withOption(item, option),
      stated: option.values,
      path: ['question', 'options', index, 'values'],
    })) ?? []),
  ];
}

type Split = NonNullable<Item['split']>;

/** Every split the item names, in itself or in an option. */
function splitsOf(item: Item): Split[] {
  return [
    item.split,
    ...(item.question?.options.map(({ values }) => values.split) ?? []),
  ].filter((split) => split != null);
}

function shareOf(split: Split): bigint {
  return split.totalAmount / BigInt(split.peopleCount);
}

/** The amount of a choice in an item whose splits share this total. */
function derivedAmount({ split }: Item, total: bigint): bigint {
  return split === null ? total : shareOf(split);
}

// Zod goes on to a refinement after a field has failed, but the rules about
// splits read and divide the fields, so they need every one of them valid.
function onValidFields(rule: (item: Item, ctx: z.RefinementCtx<Item>) => void) {
  return (item: Item, ctx: z.RefinementCtx<Item>) => {
    if (itemSchema.safeEncode(item).success) {
      rule(item, ctx);
    } else {
      // Never passes unchecked, even if no field had reported a problem.
      ctx.addIssue({ code: 'custom', message: 'a field is not valid' });
    }
  };
}

// What must hold whatever the amounts of an item with splits turn out to be.
const shapeRules = onValidFields((item, ctx) => {
  for (const { choice, path } of choicesOf(item)) {
    if (choice.split !== null && choice.kind !== 'expense') {
      ctx.addIssue({
        code: 'custom',
        path: [...path, 'split'],
        message: 'only an expense can have a split',
      });
    }
  }
  const totals = new Set(splitsOf(item).map((split) => split.totalAmount));
  if (totals.size > 1) {
    ctx.addIssue({
      code: 'custom',
      path: ['split'],
      message: 'every split of an item must have the same totalAmount',
    });
  }
});

const shapeSchema = itemSchema.superRefine(shapeRules);

/**
 * One item of a quick-add parse, as FinTrack keeps it: in an item with a split,
 * every amount is the one `applySplitRules` sets. The item, and the item with
 * any of its options chosen, is one that a manual transaction would accept once
 * its missing fields are filled. Whether the ids exist, and whether the
 * category has the item's kind, is for the caller. An amount that the user has
 * edited belongs in the transaction to save, not here.
 */
export const parsedTxSchema = shapeSchema.superRefine(
  onValidFields((item, ctx) => {
    const total = splitsOf(item)[0]?.totalAmount;
    if (total === undefined) return;
    for (const { choice, stated, path } of choicesOf(item)) {
      // Stated, so that choosing an option never carries over another amount.
      if (stated.amount !== derivedAmount(choice, total)) {
        ctx.addIssue({
          code: 'custom',
          path: [...path, 'amount'],
          message: 'must be the share with a split, or the total without one',
        });
      }
    }
  }),
);

export type ParsedTx = z.output<typeof parsedTxSchema>;
export type ParsedTxWire = z.input<typeof parsedTxSchema>;

/**
 * Sets every amount of an item that has a split, in itself or in an option, from
 * the one total its splits share: the share, rounded down, with a split, and
 * the total without one. Whatever amounts the parser gave are dropped. If a
 * share would be 0, the item loses its split, question, and amount. Only for a
 * fresh parse: it would undo an amount that the user has edited.
 */
export function applySplitRules(item: ParsedTx): ParsedTx {
  const splits = splitsOf(item);
  const total = splits[0]?.totalAmount;
  if (total === undefined) return item;
  if (splits.some((split) => shareOf(split) === 0n)) {
    return { ...item, amount: null, split: null, question: null };
  }
  return {
    ...item,
    amount: derivedAmount(item, total),
    question: item.question && {
      ...item.question,
      options: item.question.options.map((option) => ({
        ...option,
        values: {
          ...option.values,
          amount: derivedAmount(withOption(item, option), total),
        },
      })),
    },
  };
}

/**
 * Reads what a provider returns for one item. The split rules replace the
 * provider's amounts before any of them could matter, and the result passes
 * `parsedTxSchema`. It only decodes.
 */
export const providerParsedTxSchema = shapeSchema.transform(applySplitRules);
