import { formatVnd } from '@fintrack/shared';
import type { ComponentProps } from 'react';
import { cn } from '../lib/cn.js';

// Number and ₫ pairs as drawn on the screens, and the F03 hero at 56. The
// canvas sets a line height only at 36, 52, and 56.
const SIZES = {
  // S-Tx-Mobile.dc.html:24
  15: { number: 'text-body', currency: 'ml-[3px] text-small' },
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
    number: 'text-h2 tracking-[-0.02em]',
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
    currency: 'ml-[5px] text-h2',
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

  return (
    <span
      data-money=""
      className={cn(
        'whitespace-nowrap tabular-nums',
        // Weight 800 is for amounts of 36px and up (DESIGN.md).
        size >= 36 ? 'font-extrabold' : 'font-bold',
        SIZES[size].number,
        color,
        className,
      )}
      {...props}
    >
      {sign}
      {formatVnd(amount)}
      <span
        className={cn(
          'font-semibold tracking-normal',
          SIZES[size].currency,
          CURRENCY_TONES[currencyTone],
        )}
      >
        ₫
      </span>
    </span>
  );
}
