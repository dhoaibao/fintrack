import { describe, expect, it } from 'vitest';
import {
  categoryColorTokenSchema,
  categoryIconSchema,
  categorySchema,
  createCategoryInputSchema,
} from './category.js';

const category = {
  id: '3f0c8a52-6b1e-4d2a-9c77-0a1b2c3d4e5f',
  parentId: null,
  name: 'Ăn uống',
  kind: 'expense',
  icon: 'utensils',
  colorToken: 'peach',
};

describe('categorySchema', () => {
  it('accepts a category and strips the workspace id', () => {
    expect(
      categorySchema.parse({ ...category, workspaceId: category.id }),
    ).toEqual(category);
  });

  it.each([
    { kind: 'transfer' },
    { colorToken: 'red' },
    { colorToken: '#b93815' },
    { icon: 'Utensils Icon' },
    { name: '' },
  ])('rejects %j', (override) => {
    expect(categorySchema.safeParse({ ...category, ...override }).success).toBe(
      false,
    );
  });
});

describe('createCategoryInputSchema', () => {
  const input = {
    name: 'Thú cưng',
    kind: 'expense',
    icon: 'gift',
    colorToken: 'peach',
  };

  it('accepts every icon and tint that the app draws', () => {
    expect(categoryIconSchema.options).toHaveLength(12);
    expect(categoryColorTokenSchema.options).toHaveLength(8);
    for (const icon of categoryIconSchema.options) {
      for (const colorToken of categoryColorTokenSchema.options) {
        expect(
          createCategoryInputSchema.safeParse({ ...input, icon, colorToken })
            .success,
        ).toBe(true);
      }
    }
  });

  it('trims the name and composes it', () => {
    expect(
      createCategoryInputSchema.parse({
        ...input,
        name: `  ${'Ăn vặt'.normalize('NFD')}  `,
      }).name,
    ).toBe('Ăn vặt'.normalize('NFC'));
  });

  it.each([
    { name: '   ' },
    { name: 'a'.repeat(101) },
    { kind: 'transfer' },
    { icon: 'tag' },
    { colorToken: 'red' },
    { parentId: category.id },
  ])('rejects %j', (override) => {
    expect(
      createCategoryInputSchema.safeParse({ ...input, ...override }).success,
    ).toBe(false);
  });
});
