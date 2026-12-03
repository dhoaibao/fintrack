import type { ComponentProps } from 'react';
import { cn } from '../lib/cn.js';

export type ChipProps = Omit<ComponentProps<'button'>, 'aria-pressed'> & {
  selected?: boolean;
  count?: number;
};

// docs/DESIGN.md, "Chips": 30px, with a touch area of 44px on a phone.
export function Chip({
  selected = false,
  count,
  className,
  children,
  type = 'button',
  ...props
}: ChipProps) {
  return (
    <button
      type={type}
      aria-pressed={selected}
      className={cn(
        'inline-flex h-7.5 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-caption font-semibold whitespace-nowrap outline-hidden focus-visible:shadow-halo-button disabled:cursor-not-allowed disabled:opacity-40',
        'max-md:relative max-md:after:absolute max-md:after:inset-x-0 max-md:after:-inset-y-2',
        selected
          ? 'border-primary bg-primary-soft text-primary dark:text-primary-hover'
          : 'border-border bg-surface text-text-2',
        count !== undefined && 'pr-2',
        className,
      )}
      {...props}
    >
      {children}
      {count === undefined ? null : (
        <span
          className={cn(
            'inline-flex h-4.5 min-w-4.5 items-center justify-center rounded-full px-1.25 text-overline font-bold tracking-normal tabular-nums',
            selected
              ? 'bg-primary text-on-primary'
              : 'bg-surface-2 text-text-muted',
          )}
        >
          {count}
        </span>
      )}
    </button>
  );
}
