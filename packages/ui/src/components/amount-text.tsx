import { formatVnd } from '@fintrack/shared';
import type { ComponentProps } from 'react';
import { cn } from '../lib/cn.js';

// The amount sizes of the screens, with the gap before the ₫.
const SIZES = {
  15: { number: 'text-[15px] leading-[22px]', gap: 'ml-[3px]' },
  18: {
    number: 'text-[18px] leading-[26px] tracking-[-0.02em]',
    gap: 'ml-[3px]',
  },
  20: { number: 'text-[20px] tracking-[-0.02em]', gap: 'ml-[3px]' },
  24: { number: 'text-[24px] leading-8 tracking-[-0.02em]', gap: 'ml-[3px]' },
  30: { number: 'text-[30px] tracking-[-0.03em]', gap: 'ml-1' },
  36: { number: 'text-[36px] leading-11 tracking-[-0.04em]', gap: 'ml-1' },
  40: { number: 'text-[40px] tracking-[-0.04em]', gap: 'ml-[5px]' },
  52: { number: 'text-[52px] leading-15 tracking-[-0.04em]', gap: 'ml-1.5' },
  56: { number: 'text-[56px] leading-16 tracking-[-0.04em]', gap: 'ml-2' },
} as const;

const KINDS = {
  income: { sign: '+', color: 'text-success' },
  // A true minus sign. An expense keeps the color around it.
  expense: { sign: '−', color: '' },
  transfer: { sign: '', color: 'text-text-muted' },
  balance: { sign: '', color: '' },
} as const;

// The ₫ is 62% of the number, never under 11px, and muted (docs/DESIGN.md,
// "Money").
const CURRENCY = 'text-[length:max(11px,0.62em)] text-text-muted';

export type AmountTextProps = Omit<ComponentProps<'span'>, 'children'> & {
  amount: bigint;
  /** Transactions are positive and take their sign from the kind. */
  kind?: keyof typeof KINDS;
  size?: keyof typeof SIZES;
};

export function AmountText({
  amount,
  kind = 'balance',
  size = 15,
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
        'font-bold whitespace-nowrap tabular-nums',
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
          SIZES[size].gap,
          CURRENCY,
        )}
      >
        ₫
      </span>
    </span>
  );
}
