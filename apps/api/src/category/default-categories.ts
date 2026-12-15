import {
  DEFAULT_CATEGORY_NAMES as NAMES,
  type CategoryColorToken,
  type CategoryKind,
  type DefaultCategoryKey,
  type Language,
} from '@fintrack/shared';

export interface DefaultCategory {
  readonly key: DefaultCategoryKey;
  /** The Vietnamese name; `defaultCategoryName` gives it in a language. */
  readonly name: string;
  readonly kind: CategoryKind;
  readonly icon: string;
  readonly colorToken: CategoryColorToken;
  readonly parentName?: string;
}

export const DEFAULT_CATEGORIES: readonly DefaultCategory[] = [
  {
    key: 'food',
    name: NAMES.food.vi,
    kind: 'expense',
    icon: 'utensils',
    colorToken: 'blue',
  },
  {
    key: 'coffee',
    name: NAMES.coffee.vi,
    kind: 'expense',
    icon: 'coffee',
    colorToken: 'blue',
    parentName: NAMES.food.vi,
  },
  {
    key: 'transport',
    name: NAMES.transport.vi,
    kind: 'expense',
    icon: 'car',
    colorToken: 'mint',
  },
  {
    key: 'bills',
    name: NAMES.bills.vi,
    kind: 'expense',
    icon: 'zap',
    colorToken: 'amber',
  },
  {
    key: 'shopping',
    name: NAMES.shopping.vi,
    kind: 'expense',
    icon: 'shopping-bag',
    colorToken: 'peach',
  },
  {
    key: 'entertainment',
    name: NAMES.entertainment.vi,
    kind: 'expense',
    icon: 'clapperboard',
    colorToken: 'pink',
  },
  {
    key: 'health',
    name: NAMES.health.vi,
    kind: 'expense',
    icon: 'heart-pulse',
    colorToken: 'sky',
  },
  {
    key: 'education',
    name: NAMES.education.vi,
    kind: 'expense',
    icon: 'graduation-cap',
    colorToken: 'violet',
  },
  {
    key: 'other',
    name: NAMES.other.vi,
    kind: 'expense',
    icon: 'ellipsis',
    colorToken: 'sky',
  },
  {
    key: 'salary',
    name: NAMES.salary.vi,
    kind: 'income',
    icon: 'briefcase',
    colorToken: 'green',
  },
  {
    key: 'bonus',
    name: NAMES.bonus.vi,
    kind: 'income',
    icon: 'gift',
    colorToken: 'amber',
  },
  {
    key: 'otherIncome',
    name: NAMES.otherIncome.vi,
    kind: 'income',
    icon: 'coins',
    colorToken: 'mint',
  },
];

export function defaultNameOf(
  key: DefaultCategoryKey,
  language: Language,
): string {
  return NAMES[key][language];
}

export function defaultCategoryName(
  category: DefaultCategory,
  language: Language,
): string {
  return defaultNameOf(category.key, language);
}
