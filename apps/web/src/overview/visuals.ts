/** The colours and icons of S01. Whole class names, so Tailwind finds them. */
import {
  DEFAULT_CATEGORY_NAMES,
  isDefaultCategoryName,
  type BudgetBucketView,
  type Category,
  type CategoryColorToken,
  type Language,
  type OverviewCategory,
  type Wallet,
  type WalletColor,
  type WalletType,
} from '@fintrack/shared';
import {
  BookOpen,
  Gift,
  House,
  PartyPopper,
  PiggyBank,
  TrendingUp,
  type LucideIcon,
} from 'lucide-react';
import { OVERVIEW_COPY } from './copy.js';

export interface JarLook {
  Icon: LucideIcon;
  tile: string;
  text: string;
  bar: string;
}

const BLUE = {
  tile: 'bg-tint-blue-bg',
  text: 'text-tint-blue-fg',
  bar: 'bg-tint-blue-fg',
};
const GREEN = {
  tile: 'bg-tint-green-bg',
  text: 'text-tint-green-fg',
  bar: 'bg-tint-green-fg',
};
const VIOLET = {
  tile: 'bg-tint-violet-bg',
  text: 'text-tint-violet-fg',
  bar: 'bg-tint-violet-fg',
};
const PEACH = {
  tile: 'bg-tint-peach-bg',
  text: 'text-tint-peach-fg',
  bar: 'bg-tint-peach-fg',
};
const MINT = {
  tile: 'bg-tint-mint-bg',
  text: 'text-tint-mint-fg',
  bar: 'bg-tint-mint-fg',
};
const PINK = {
  tile: 'bg-tint-pink-bg',
  text: 'text-tint-pink-fg',
  bar: 'bg-tint-pink-fg',
};

/** The six tiles in the order of the artboard. */
const TILES: readonly JarLook[] = [
  { Icon: House, ...BLUE },
  { Icon: PiggyBank, ...GREEN },
  { Icon: BookOpen, ...VIOLET },
  { Icon: PartyPopper, ...PEACH },
  { Icon: TrendingUp, ...MINT },
  { Icon: Gift, ...PINK },
];

const TILE_BY_KEY: Record<string, number> = {
  essentials: 0,
  savings: 1,
  education: 2,
  enjoyment: 3,
  freedom: 4,
  giving: 5,
  needs: 0,
  wants: 3,
};

/** By the bucket's key; one without a key takes the tile of its place. */
export function jarLook(bucket: BudgetBucketView, place: number): JarLook {
  const byKey = bucket.key === null ? undefined : TILE_BY_KEY[bucket.key];
  return TILES[byKey ?? place % TILES.length]!;
}

/** The fills of a wallet; each is a swatch of the wallet form (ADR-065). */
const WALLET_LOOKS: Record<WalletColor, { fill: string; shadow: string }> = {
  indigo: {
    fill: 'bg-wallet-indigo',
    shadow:
      'shadow-[0_12px_24px_-16px_var(--color-wallet-indigo)] dark:shadow-[inset_0_0_0_1px_var(--color-wallet-glow)]',
  },
  magenta: {
    fill: 'bg-wallet-magenta',
    shadow:
      'shadow-[0_12px_24px_-16px_var(--color-wallet-magenta)] dark:shadow-[inset_0_0_0_1px_var(--color-wallet-glow)]',
  },
  teal: {
    fill: 'bg-wallet-teal',
    shadow:
      'shadow-[0_12px_24px_-16px_var(--color-wallet-teal)] dark:shadow-[inset_0_0_0_1px_var(--color-wallet-glow)]',
  },
  slate: {
    fill: 'bg-wallet-slate',
    shadow:
      'shadow-[0_12px_24px_-16px_var(--color-wallet-slate)] dark:shadow-[inset_0_0_0_1px_var(--color-wallet-glow)]',
  },
  orange: {
    fill: 'bg-wallet-orange',
    shadow:
      'shadow-[0_12px_24px_-16px_var(--color-wallet-orange)] dark:shadow-[inset_0_0_0_1px_var(--color-wallet-glow)]',
  },
  sky: {
    fill: 'bg-wallet-sky',
    shadow:
      'shadow-[0_12px_24px_-16px_var(--color-wallet-sky)] dark:shadow-[inset_0_0_0_1px_var(--color-wallet-glow)]',
  },
  pink: {
    fill: 'bg-wallet-pink',
    shadow:
      'shadow-[0_12px_24px_-16px_var(--color-wallet-pink)] dark:shadow-[inset_0_0_0_1px_var(--color-wallet-glow)]',
  },
};

/** The color a wallet takes while none is chosen for it. */
export const TYPE_COLORS: Record<WalletType, WalletColor> = {
  bank: 'indigo',
  ewallet: 'magenta',
  cash: 'teal',
  credit: 'slate',
  savings: 'sky',
};

export function walletColor(wallet: Pick<Wallet, 'type' | 'color'>) {
  return wallet.color ?? TYPE_COLORS[wallet.type];
}

export function walletLook(wallet: Pick<Wallet, 'type' | 'color'>) {
  return WALLET_LOOKS[walletColor(wallet)];
}

/** The solid color of each category tint, for its part of a bar. */
export const TINT_BARS: Record<CategoryColorToken, string> = {
  blue: 'bg-tint-blue-fg',
  mint: 'bg-tint-mint-fg',
  violet: 'bg-tint-violet-fg',
  peach: 'bg-tint-peach-fg',
  pink: 'bg-tint-pink-fg',
  sky: 'bg-tint-sky-fg',
  green: 'bg-tint-green-fg',
  amber: 'bg-tint-amber-fg',
};

/** The chart colours, in the order of F06. */
const CHART_TOKENS = [
  'bg-chart-1',
  'bg-chart-2',
  'bg-chart-3',
  'bg-chart-4',
  'bg-chart-5',
  'bg-chart-6',
  'bg-chart-7',
] as const;
export const OTHER_COLOR = 'bg-chart-other';
const MAX_SEGMENTS = 6;

/** C-Charts binds these defaults; "Sức khỏe" takes the seventh (ADR-039). */
const BOUND_DEFAULTS = [
  'food',
  'transport',
  'shopping',
  'bills',
  'entertainment',
  'education',
  'health',
] as const;

/** By the stored name, which is in either language (ADR-090). */
const COLOR_BY_NAME: Record<string, (typeof CHART_TOKENS)[number]> =
  Object.fromEntries(
    BOUND_DEFAULTS.flatMap((key, index) => {
      const { vi, en } = DEFAULT_CATEGORY_NAMES[key];
      return [
        [vi, CHART_TOKENS[index]!],
        [en, CHART_TOKENS[index]!],
      ];
    }),
  );

/**
 * One colour for each parent category, from the whole list and not from a
 * month's figures, so that a category keeps its colour. A category with no
 * colour left is counted in "Khác".
 */
export function categoryColors(
  categories: readonly Category[],
): Map<string, string> {
  const parents = categories.filter(
    (each) => each.parentId === null && each.kind === 'expense',
  );
  const taken = new Set<string>(
    parents.flatMap((each) => COLOR_BY_NAME[each.name] ?? []),
  );
  const free = CHART_TOKENS.filter((token) => !taken.has(token));
  const colors = new Map<string, string>();
  for (const parent of parents) {
    if (isDefaultCategoryName(parent.name, 'other')) continue;
    const color = COLOR_BY_NAME[parent.name] ?? free.shift();
    if (color) colors.set(parent.id, color);
  }
  return colors;
}

export interface Segment {
  key: string;
  name: string;
  amount: bigint;
  color: string;
}

/** The parts of the bar: up to six categories as served, then "Khác". */
export function categorySegments(
  spending: readonly OverviewCategory[],
  colors: ReadonlyMap<string, string>,
  language: Language = 'vi',
): Segment[] {
  const segments: Segment[] = [];
  let rest = 0n;
  for (const each of spending) {
    const color = colors.get(each.categoryId);
    if (color && segments.length < MAX_SEGMENTS) {
      segments.push({
        key: each.categoryId,
        name: each.name,
        amount: each.amount,
        color,
      });
    } else {
      rest += each.amount;
    }
  }
  if (rest > 0n) {
    segments.push({
      key: 'other',
      name: OVERVIEW_COPY[language].otherCategories,
      amount: rest,
      color: OTHER_COLOR,
    });
  }
  return segments;
}

/** A flex weight in ten-thousandths of the whole, for the width of a part. */
export function weight(amount: bigint, total: bigint): number {
  return total > 0n ? Number((amount * 10_000n) / total) : 0;
}
