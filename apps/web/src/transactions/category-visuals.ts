import {
  ADJUSTMENT_TITLES,
  isAdjustment,
  type Category,
  type CategoryColorToken,
  type CategoryIcon,
  type Language,
  type Transaction,
  type TransactionKind,
  type Wallet,
} from '@fintrack/shared';
import {
  ArrowLeftRight,
  Briefcase,
  Car,
  Clapperboard,
  Coffee,
  Coins,
  Ellipsis,
  Gift,
  GraduationCap,
  HeartPulse,
  Scale,
  ShoppingBag,
  Tag,
  Utensils,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { LABELS_COPY } from './copy.js';

const ICON_MAP: Record<CategoryIcon, LucideIcon> = {
  utensils: Utensils,
  coffee: Coffee,
  car: Car,
  zap: Zap,
  'shopping-bag': ShoppingBag,
  clapperboard: Clapperboard,
  'heart-pulse': HeartPulse,
  'graduation-cap': GraduationCap,
  ellipsis: Ellipsis,
  briefcase: Briefcase,
  gift: Gift,
  coins: Coins,
};

export interface TintClasses {
  readonly bg: string;
  readonly fg: string;
  readonly dot: string;
}

const TINT_MAP: Record<CategoryColorToken, TintClasses> = {
  blue: {
    bg: 'bg-tint-blue-bg',
    fg: 'text-tint-blue-fg',
    dot: 'bg-chart-1',
  },
  mint: {
    bg: 'bg-tint-mint-bg',
    fg: 'text-tint-mint-fg',
    dot: 'bg-chart-2',
  },
  violet: {
    bg: 'bg-tint-violet-bg',
    fg: 'text-tint-violet-fg',
    dot: 'bg-chart-3',
  },
  amber: {
    bg: 'bg-tint-amber-bg',
    fg: 'text-tint-amber-fg',
    dot: 'bg-chart-4',
  },
  pink: {
    bg: 'bg-tint-pink-bg',
    fg: 'text-tint-pink-fg',
    dot: 'bg-chart-5',
  },
  sky: {
    bg: 'bg-tint-sky-bg',
    fg: 'text-tint-sky-fg',
    dot: 'bg-chart-6',
  },
  green: {
    bg: 'bg-tint-green-bg',
    fg: 'text-tint-green-fg',
    dot: 'bg-chart-7',
  },
  peach: {
    bg: 'bg-tint-peach-bg',
    fg: 'text-tint-peach-fg',
    dot: 'bg-tint-peach-fg',
  },
};

const TRANSFER_TINT: TintClasses = {
  bg: 'bg-surface-2',
  fg: 'text-text-2',
  dot: 'bg-text-muted',
};

const FALLBACK_TINT: TintClasses = TINT_MAP.blue;

export function getTransactionVisual(
  tx: Transaction,
  categoryById: ReadonlyMap<string, Category>,
): { Icon: LucideIcon; tint: TintClasses } {
  if (tx.kind === 'transfer') {
    return { Icon: ArrowLeftRight, tint: TRANSFER_TINT };
  }
  // An adjustment is neither earned nor spent, so it takes no category color.
  if (isAdjustment(tx.kind)) {
    return { Icon: Scale, tint: TRANSFER_TINT };
  }
  const category = tx.categoryId ? categoryById.get(tx.categoryId) : undefined;
  if (!category) {
    return { Icon: Tag, tint: FALLBACK_TINT };
  }
  return {
    Icon: getCategoryIcon(category.icon),
    tint: TINT_MAP[category.colorToken] ?? FALLBACK_TINT,
  };
}

/** The icon of a name; a tag for one that the app does not draw. */
export function getCategoryIcon(iconName: string): LucideIcon {
  return Object.hasOwn(ICON_MAP, iconName)
    ? ICON_MAP[iconName as CategoryIcon]
    : Tag;
}

export function getCategoryTint(colorToken: CategoryColorToken): TintClasses {
  return TINT_MAP[colorToken] ?? FALLBACK_TINT;
}

export function getTransactionDisplayTitle(
  tx: Transaction,
  categoryById: ReadonlyMap<string, Category>,
  language: Language = 'vi',
): string {
  if (tx.title && tx.title.trim().length > 0) {
    return tx.title;
  }
  if (tx.kind === 'transfer') {
    return LABELS_COPY[language].transfer;
  }
  if (isAdjustment(tx.kind)) {
    return ADJUSTMENT_TITLES[language];
  }
  const category = tx.categoryId ? categoryById.get(tx.categoryId) : undefined;
  return category?.name ?? LABELS_COPY[language].transaction;
}

/** How an amount of this kind is signed. */
export function amountKindOf(
  kind: TransactionKind,
): 'income' | 'expense' | 'transfer' {
  if (kind === 'adjustment_in') return 'income';
  if (kind === 'adjustment_out') return 'expense';
  return kind;
}

/**
 * Whether an amount is written in the text color: money that moved between
 * wallets or was set by hand is neither earned nor spent.
 */
export function isPlainAmount(kind: TransactionKind): boolean {
  return kind === 'transfer' || isAdjustment(kind);
}

export function getTransactionCategoryLabel(
  tx: Transaction,
  categoryById: ReadonlyMap<string, Category>,
  options: { includeParent?: boolean } = {},
  language: Language = 'vi',
): string {
  const copy = LABELS_COPY[language];
  if (tx.kind === 'transfer') {
    return copy.transfer;
  }
  if (isAdjustment(tx.kind)) {
    return tx.kind === 'adjustment_in' ? copy.adjustmentIn : copy.adjustmentOut;
  }
  const category = tx.categoryId ? categoryById.get(tx.categoryId) : undefined;
  if (!category) {
    return copy.other;
  }
  if (options.includeParent && category.parentId) {
    const parent = categoryById.get(category.parentId);
    if (parent) {
      return `${parent.name} › ${category.name}`;
    }
  }
  return category.name;
}

export function getTransactionWalletLabel(
  tx: Transaction,
  walletById: ReadonlyMap<string, Wallet>,
  language: Language = 'vi',
): string {
  const copy = LABELS_COPY[language];
  const fromName = walletById.get(tx.walletId)?.name ?? copy.wallet;
  if (tx.kind === 'transfer') {
    const toName = tx.toWalletId
      ? (walletById.get(tx.toWalletId)?.name ?? copy.targetWallet)
      : copy.targetWallet;
    return `${fromName} → ${toName}`;
  }
  return fromName;
}
