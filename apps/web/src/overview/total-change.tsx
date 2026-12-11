/** How the total moved since the same day of last month (ADR-069). */
import type { OverviewInsights } from '@fintrack/shared';
import { cn, useLanguage } from '@fintrack/ui';
import { ArrowDownRight, ArrowUpRight } from 'lucide-react';
import { totalChange } from './copy.js';

export type Change = NonNullable<OverviewInsights['changes']['total']>;

/**
 * A pill with the percent, where there is one, and the amount with the day.
 * `band` is the phone's band of S01; `short` leaves out the amount.
 */
export function TotalChange({
  change,
  band = false,
  short = false,
}: {
  change: Change;
  band?: boolean;
  short?: boolean;
}) {
  const words = totalChange(change, useLanguage());
  const Arrow = words.up ? ArrowUpRight : ArrowDownRight;
  return (
    <span
      data-testid="total-change"
      className="flex flex-wrap items-center gap-x-2 gap-y-1"
    >
      {words.percent === null ? null : (
        <span
          className={cn(
            'inline-flex items-center gap-1 rounded-badge px-2 text-caption font-semibold whitespace-nowrap tabular-nums',
            band ? 'h-5.5' : 'h-6',
            band
              ? words.up
                ? 'bg-band-good-soft text-band-good'
                : 'bg-band-fill text-on-band'
              : words.up
                ? 'bg-success-soft text-success'
                : 'bg-surface-2 text-text-2',
          )}
        >
          <Arrow aria-hidden="true" className="size-3" strokeWidth={2.6} />
          {words.percent}
        </span>
      )}
      <span
        className={cn(
          'text-caption font-medium whitespace-nowrap tabular-nums',
          band ? 'text-band-label' : 'text-text-muted',
        )}
      >
        {short ? words.since : `${words.amount} ${words.since}`}
      </span>
    </span>
  );
}
