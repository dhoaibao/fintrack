import { describe, expect, it } from 'vitest';
import { categorySchema } from './category.js';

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
