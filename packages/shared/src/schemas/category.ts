import { z } from 'zod';
import { idSchema } from './common.js';

export const categoryKindSchema = z.enum(['expense', 'income']);

// The tint pairs defined in packages/ui/src/theme.css.
export const categoryColorTokenSchema = z.enum([
  'amber',
  'blue',
  'green',
  'mint',
  'peach',
  'pink',
  'sky',
  'violet',
]);

/** The icons the web app draws; a new category takes one of them. */
export const categoryIconSchema = z.enum([
  'utensils',
  'coffee',
  'car',
  'zap',
  'shopping-bag',
  'clapperboard',
  'heart-pulse',
  'graduation-cap',
  'briefcase',
  'gift',
  'coins',
  'ellipsis',
]);

export const categorySchema = z.object({
  id: idSchema,
  parentId: idSchema.nullable(),
  name: z.string().trim().min(1).max(100),
  kind: categoryKindSchema,
  // Wider than `categoryIconSchema`: one unknown icon must not hide the list.
  icon: z.string().regex(/^[a-z0-9-]{1,64}$/),
  colorToken: categoryColorTokenSchema,
});

/** A category of the user's own: top level, so it takes no parent (item 7). */
export const createCategoryInputSchema = z.strictObject({
  // Composed, so that one spelling of a Vietnamese name is stored.
  name: z.string().trim().normalize('NFC').min(1).max(100),
  kind: categoryKindSchema,
  icon: categoryIconSchema,
  colorToken: categoryColorTokenSchema,
});

/** A learned rule that quick add matches the words of an item against. */
export const merchantRuleSchema = z.object({
  // Not capped: one rule over a limit would hide all the others.
  pattern: z.string().min(1),
  categoryId: idSchema,
  walletId: idSchema.nullable(),
  /** What quick add gives as the title of an item that this rule matches. */
  title: z.string().min(1).nullable(),
});

export const merchantRulesResponseSchema = z.object({
  rules: z.array(merchantRuleSchema),
});

export type MerchantRule = z.output<typeof merchantRuleSchema>;
export type CategoryKind = z.output<typeof categoryKindSchema>;
export type CategoryColorToken = z.output<typeof categoryColorTokenSchema>;
export type Category = z.output<typeof categorySchema>;
export type CategoryWire = z.input<typeof categorySchema>;
export type CategoryIcon = z.output<typeof categoryIconSchema>;
export type CreateCategoryInput = z.output<typeof createCategoryInputSchema>;
export type CreateCategoryInputWire = z.input<typeof createCategoryInputSchema>;
