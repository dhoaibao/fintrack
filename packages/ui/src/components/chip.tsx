import type { ComponentProps } from 'react';
import { cn } from '../lib/cn.js';
import { useRedesign } from './redesign-scope.js';

export type ChipProps = Omit<ComponentProps<'button'>, 'aria-pressed'> & {
  selected?: boolean;
  count?: number;
};

// The chip of the redesign (docs/DESIGN.md, "Chips"): 30px, with a touch area
// of 44px on a phone.
function redesignChip(selected: boolean) {
  return cn(
    'inline-flex h-7.5 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-caption font-semibold whitespace-nowrap outline-hidden focus-visible:shadow-halo-button disabled:cursor-not-allowed disabled:opacity-40',
    'max-md:relative max-md:after:absolute max-md:after:inset-x-0 max-md:after:-inset-y-2',
    selected
      ? 'border-primary bg-primary-soft text-primary dark:text-primary-hover'
      : 'border-border bg-surface text-text-2',
  );
}

// F02 filter chip: C-Controls.dc.html:185 and 206-207.
export function Chip({
  selected = false,
  count,
  className,
  children,
  type = 'button',
  ...props
}: ChipProps) {
  const redesign = useRedesign();

  return (
    <button
      type={type}
      aria-pressed={selected}
      className={cn(
        redesign
          ? [redesignChip(selected), count !== undefined && 'pr-2']
          : [
              'inline-flex h-11 cursor-pointer items-center gap-2 rounded-full text-body-sm font-semibold whitespace-nowrap outline-hidden focus-visible:shadow-button-ring disabled:cursor-not-allowed disabled:opacity-40 lg:h-10',
              count === undefined ? 'px-4' : 'pr-2 pl-4',
              selected ? 'bg-ink-900 text-card' : 'bg-ink-100 text-ink-700',
            ],
        className,
      )}
      {...props}
    >
      {children}
      {count === undefined ? null : (
        <span
          className={cn(
            redesign
              ? [
                  'inline-flex h-4.5 min-w-4.5 items-center justify-center rounded-full px-1.25 text-overline font-bold tracking-normal tabular-nums',
                  selected
                    ? 'bg-primary text-on-primary'
                    : 'bg-surface-2 text-text-muted',
                ]
              : [
                  // 7px side padding: C-Controls.dc.html:207.
                  'inline-flex h-6 min-w-6 items-center justify-center rounded-full px-[7px] text-caption font-bold',
                  selected ? 'bg-ink-700 text-card' : 'bg-card text-ink-600',
                ],
          )}
        >
          {count}
        </span>
      )}
    </button>
  );
}
