import type { CategoryColorToken, CategoryKind } from '@fintrack/shared';

export interface DefaultCategory {
  readonly name: string;
  readonly kind: CategoryKind;
  readonly icon: string;
  readonly colorToken: CategoryColorToken;
  readonly parentName?: string;
}

export const DEFAULT_CATEGORIES: readonly DefaultCategory[] = [
  { name: 'Ăn uống', kind: 'expense', icon: 'utensils', colorToken: 'blue' },
  {
    name: 'Cà phê',
    kind: 'expense',
    icon: 'coffee',
    colorToken: 'blue',
    parentName: 'Ăn uống',
  },
  { name: 'Di chuyển', kind: 'expense', icon: 'car', colorToken: 'mint' },
  { name: 'Hóa đơn', kind: 'expense', icon: 'zap', colorToken: 'amber' },
  {
    name: 'Mua sắm',
    kind: 'expense',
    icon: 'shopping-bag',
    colorToken: 'peach',
  },
  {
    name: 'Giải trí',
    kind: 'expense',
    icon: 'clapperboard',
    colorToken: 'pink',
  },
  { name: 'Sức khỏe', kind: 'expense', icon: 'heart-pulse', colorToken: 'sky' },
  {
    name: 'Học tập',
    kind: 'expense',
    icon: 'graduation-cap',
    colorToken: 'violet',
  },
  { name: 'Khác', kind: 'expense', icon: 'ellipsis', colorToken: 'sky' },
  { name: 'Lương', kind: 'income', icon: 'briefcase', colorToken: 'green' },
  { name: 'Thưởng', kind: 'income', icon: 'gift', colorToken: 'amber' },
  {
    name: 'Thu nhập khác',
    kind: 'income',
    icon: 'coins',
    colorToken: 'mint',
  },
];
