import { formatVnd } from '@fintrack/shared';
import type { ComponentProps } from 'react';
import { cn } from '../lib/cn.js';
import { useRedesign } from './redesign-scope.js';

// Number and ₫ pairs as drawn on the screens, and the F03 hero at 56. The
// canvas sets a line height only at 36, 52, and 56.
const SIZES = {
  // S-Tx-Mobile.dc.html:24
  15: { number: 'text-legacy-body', currency: 'ml-[3px] text-small' },
  // S-Tx-Mobile.dc.html:20
  18: {
    number: 'text-h3 tracking-[-0.02em]',
    currency: 'ml-[3px] text-small',
  },
  // S-Overview-Mobile.dc.html:31
  20: {
    number: 'text-[20px] tracking-[-0.02em]',
    currency: 'ml-[3px] text-body-sm',
  },
  // S-Tx-Desktop.dc.html:23
  24: {
    number: 'text-legacy-h2 tracking-[-0.02em]',
    currency: 'ml-[3px] text-[17px]',
  },
  // S-Overview-Desktop.dc.html:44
  30: {
    number: 'text-[30px] tracking-[-0.03em]',
    currency: 'ml-1 text-[19px]',
  },
  // S-Overview-Mobile.dc.html:26
  36: {
    number: 'text-[36px] leading-11 tracking-[-0.04em]',
    currency: 'ml-1 text-[22px]',
  },
  // S-Tx-Mobile.dc.html:55
  40: {
    number: 'text-[40px] tracking-[-0.04em]',
    currency: 'ml-[5px] text-legacy-h2',
  },
  // S-Overview-Desktop.dc.html:33
  52: {
    number: 'text-[52px] leading-15 tracking-[-0.04em]',
    currency: 'ml-1.5 text-[31px]',
  },
  // C-Cards.dc.html:32
  56: {
    number: 'text-[56px] leading-16 tracking-[-0.04em]',
    currency: 'ml-2 text-[34px]',
  },
} as const;

const CURRENCY_TONES = {
  muted: 'text-ink-500',
  'muted-on-tint': 'text-ink-600',
  income: 'text-success-fg',
  hero: 'text-hero-currency',
} as const;

const KINDS = {
  income: { sign: '+', color: 'text-success-fg' },
  // A true minus sign. An expense keeps the color around it.
  expense: { sign: '\u2212', color: '' },
  transfer: { sign: '', color: 'text-ink-500' },
  balance: { sign: '', color: '' },
} as const;

// The same numbers in the redesign, without the sizes of the old screens. Its ₫
// is 62% of the number, never under 11px, and muted (docs/DESIGN.md, "Money").
const REDESIGN_NUMBERS: Record<keyof typeof SIZES, string> = {
  15: 'text-[15px] leading-[22px]',
  18: 'text-[18px] leading-[26px] tracking-[-0.02em]',
  20: SIZES[20].number,
  24: 'text-[24px] leading-8 tracking-[-0.02em]',
  30: SIZES[30].number,
  36: SIZES[36].number,
  40: SIZES[40].number,
  52: SIZES[52].number,
  56: SIZES[56].number,
};

const REDESIGN_COLORS: Record<keyof typeof KINDS, string> = {
  income: 'text-success',
  expense: '',
  transfer: 'text-text-muted',
  balance: '',
};

const REDESIGN_CURRENCY = 'text-[length:max(11px,0.62em)] text-text-muted';

export type AmountTextProps = Omit<ComponentProps<'span'>, 'children'> & {
  amount: bigint;
  /** Transactions are positive and take their sign from the kind. */
  kind?: keyof typeof KINDS;
  size?: keyof typeof SIZES;
  currencyTone?: keyof typeof CURRENCY_TONES;
};

export function AmountText({
  amount,
  kind = 'balance',
  size = 15,
  currencyTone = 'muted',
  className,
  ...props
}: AmountTextProps) {
  if (kind !== 'balance' && amount < 0n) {
    throw new RangeError(`A negative amount cannot have the kind "${kind}"`);
  }
  const { sign, color } = KINDS[kind];
  const redesign = useRedesign();
  const margin = SIZES[size].currency.split(' ')[0];

  return (
    <span
      data-money=""
      className={cn(
        'font-bold whitespace-nowrap tabular-nums',
        redesign
          ? [REDESIGN_NUMBERS[size], REDESIGN_COLORS[kind]]
          : [SIZES[size].number, color],
        className,
      )}
      {...props}
    >
      {sign}
      {formatVnd(amount)}
      <span
        className={cn(
          'font-semibold tracking-normal',
          redesign
            ? [margin, REDESIGN_CURRENCY]
            : [SIZES[size].currency, CURRENCY_TONES[currencyTone]],
        )}
      >
        ₫
      </span>
    </span>
  );
}
