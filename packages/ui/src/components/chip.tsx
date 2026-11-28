import type { ComponentProps } from 'react';
import { cn } from '../lib/cn.js';

export type ChipProps = Omit<ComponentProps<'button'>, 'aria-pressed'> & {
  selected?: boolean;
  count?: number;
};

// F02 filter chip: C-Controls.dc.html:185 and 206-207.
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
        'inline-flex h-11 cursor-pointer items-center gap-2 rounded-full text-body-sm font-semibold whitespace-nowrap outline-hidden focus-visible:shadow-button-ring disabled:cursor-not-allowed disabled:opacity-40 lg:h-10',
        count === undefined ? 'px-4' : 'pr-2 pl-4',
        selected ? 'bg-ink-900 text-card' : 'bg-ink-100 text-ink-700',
        className,
      )}
      {...props}
    >
      {children}
      {count === undefined ? null : (
        <span
          className={cn(
            // 7px side padding: C-Controls.dc.html:207.
            'inline-flex h-6 min-w-6 items-center justify-center rounded-full px-[7px] text-caption font-bold',
            selected ? 'bg-ink-700 text-card' : 'bg-card text-ink-600',
          )}
        >
          {count}
        </span>
      )}
    </button>
  );
}
