import { z } from 'zod';
import { idSchema } from './common.js';

export const categoryKindSchema = z.enum(['expense', 'income']);

// The tint pairs defined in docs/design-assets/tokens/theme.css.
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

export const categorySchema = z.object({
  id: idSchema,
  parentId: idSchema.nullable(),
  name: z.string().trim().min(1).max(100),
  kind: categoryKindSchema,
  icon: z.string().regex(/^[a-z0-9-]{1,64}$/),
  colorToken: categoryColorTokenSchema,
});

export type CategoryKind = z.output<typeof categoryKindSchema>;
export type CategoryColorToken = z.output<typeof categoryColorTokenSchema>;
export type Category = z.output<typeof categorySchema>;
export type CategoryWire = z.input<typeof categorySchema>;
