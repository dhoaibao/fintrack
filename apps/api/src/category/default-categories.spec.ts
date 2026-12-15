import { categorySchema } from '@fintrack/shared';
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_CATEGORIES,
  defaultCategoryName,
  defaultNameOf,
} from './default-categories.js';

const entrySchema = categorySchema.omit({ id: true, parentId: true });
const EMOJI_PATTERN = /\p{Extended_Pictographic}/u;

describe('DEFAULT_CATEGORIES', () => {
  it('contains the 12 Vietnamese expense and income defaults with no emoji', () => {
    expect(DEFAULT_CATEGORIES).toHaveLength(12);
    expect(DEFAULT_CATEGORIES.filter((c) => c.kind === 'expense')).toHaveLength(
      9,
    );
    expect(DEFAULT_CATEGORIES.filter((c) => c.kind === 'income')).toHaveLength(
      3,
    );

    for (const category of DEFAULT_CATEGORIES) {
      expect(entrySchema.parse(category)).toMatchObject({
        name: category.name,
        kind: category.kind,
        icon: category.icon,
        colorToken: category.colorToken,
      });
      expect(EMOJI_PATTERN.test(category.name)).toBe(false);
    }
  });

  it('places Cà phê under Ăn uống', () => {
    const coffee = DEFAULT_CATEGORIES.find((c) => c.name === 'Cà phê');
    const food = DEFAULT_CATEGORIES.find((c) => c.name === 'Ăn uống');

    expect(food).toBeDefined();
    expect(coffee?.parentName).toBe('Ăn uống');
    expect(coffee?.kind).toBe(food?.kind);
  });

  it('names every default in both languages, and the Vietnamese name is the stored one', () => {
    for (const category of DEFAULT_CATEGORIES) {
      expect(defaultNameOf(category.key, 'vi')).toBe(category.name);
      expect(defaultCategoryName(category, 'vi')).toBe(category.name);
      expect(defaultNameOf(category.key, 'en')).not.toBe(category.name);
    }
    expect(defaultNameOf('food', 'en')).toBe('Food and drink');
  });
});
