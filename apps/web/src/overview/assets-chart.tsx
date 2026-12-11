/**
 * Cash flow: what came in and was spent in each month (ADR-068). The file
 * keeps the name of the total-asset chart that stood here.
 */
import type { CashFlowMonth, OverviewInsights } from '@fintrack/shared';
import { SegmentedControl, cn, useCopy, useLanguage } from '@fintrack/ui';
import { useState } from 'react';
import {
  BlockCard,
  BlockError,
  BlockSkeleton,
  type BlockData,
} from './block-parts.js';
import {
  CASH_RANGES,
  axisMonth,
  barHeight,
  dayIn,
  highestAmount,
  monthTotals,
  tooltipMonth,
} from './chart.js';
import {
  OVERVIEW_COPY,
  compactMoney,
  money,
  savingsRate,
  shortDay,
} from './copy.js';

const SERIES = [
  { key: 'income', fill: 'bg-primary' },
  { key: 'expense', fill: 'bg-warning' },
] as const;

const LABEL = 'text-caption font-medium text-text-muted';
const FIGURE = 'text-body font-bold text-text tabular-nums';

/** A place along the chart; shifting by as much keeps a label inside it. */
function along(percent: number) {
  return { left: `${percent}%`, transform: `translateX(-${percent}%)` };
}

/** The sums of the range, what was saved of them, and this month so far. */
function Summary({
  shown,
  today,
}: {
  shown: readonly CashFlowMonth[];
  today: string;
}) {
  const copy = useCopy(OVERVIEW_COPY);
  const language = useLanguage();
  const totals = monthTotals(shown);
  const rate = savingsRate(totals.income, totals.expense);
  const current = shown.at(-1)!;
  return (
    <div className="mt-3.5 flex flex-wrap items-start gap-x-6 gap-y-2">
      {SERIES.map((series) => (
        <div key={series.key} className="flex flex-col gap-0.5">
          <span className={cn(LABEL, 'flex items-center gap-1.5')}>
            <span
              aria-hidden="true"
              className={cn('size-2.5 flex-none rounded-[3px]', series.fill)}
            />
            {copy.seriesMonths(copy[series.key], shown.length)}
          </span>
          <span className={FIGURE}>{money(totals[series.key])}</span>
        </div>
      ))}
      {rate ? (
        <div className="flex flex-col gap-0.5">
          <span className={LABEL}>{copy.savingsRate}</span>
          <span
            className={cn(FIGURE, rate.saved ? 'text-success' : 'text-warning')}
          >
            {rate.text}
          </span>
        </div>
      ) : null}
      <div className="ml-auto flex flex-col items-end gap-0.5">
        <span className={LABEL}>
          {/* The device may have passed into a month that the read has not. */}
          {copy.monthUntil(
            current.month,
            shortDay(dayIn(current.month, today)),
          )}
        </span>
        <span className={FIGURE}>
          {copy.income} {compactMoney(current.income, language)} ·{' '}
          {copy.expense} {compactMoney(current.expense, language)}
        </span>
      </div>
    </div>
  );
}

/** A pair of bars for each month, which is a strip to hover, focus, or tap. */
function Plot({ shown }: { shown: readonly CashFlowMonth[] }) {
  const copy = useCopy(OVERVIEW_COPY);
  const language = useLanguage();
  const [active, setActive] = useState<number | null>(null);
  const highest = highestAmount(shown);
  // A new read may hold fewer months than the one the pointer was on.
  const point = active === null ? undefined : shown[active];
  const last = shown.length - 1;

  return (
    <div className="relative mt-4" onMouseLeave={() => setActive(null)}>
      <div className="flex items-stretch">
        {shown.map((each, index) => (
          <button
            key={each.month}
            type="button"
            aria-label={`${tooltipMonth(each.month, language)}: ${copy.income} ${money(each.income)}, ${copy.expense} ${money(each.expense)}`}
            onMouseEnter={() => setActive(index)}
            onFocus={() => setActive(index)}
            onClick={() => setActive(index)}
            onBlur={() => setActive(null)}
            className={cn(
              'flex min-w-0 flex-1 flex-col items-stretch gap-2 rounded-icon-sm pt-2 pb-1 outline-hidden focus-visible:shadow-halo-button',
              index === last && 'bg-surface-2',
            )}
          >
            {/* The strips touch, so that their baselines read as one. */}
            <span className="flex h-35 items-end justify-center gap-1 border-b border-border px-0.5">
              {SERIES.map((series) => (
                <span
                  key={series.key}
                  data-bar={series.key}
                  className={cn(
                    'min-w-0 max-w-4 flex-1 rounded-t-[4px]',
                    // A month with something shows it, however small.
                    each[series.key] > 0n && 'min-h-0.5',
                    series.fill,
                    index !== last && 'opacity-55',
                  )}
                  style={{ height: `${barHeight(each[series.key], highest)}%` }}
                />
              ))}
            </span>
            <span
              aria-hidden="true"
              className={cn(
                'text-overline tracking-normal',
                index === last ? 'font-semibold text-text' : 'text-text-muted',
              )}
            >
              {axisMonth(each.month, language)}
            </span>
          </button>
        ))}
      </div>

      {point && active !== null ? (
        <div
          aria-hidden="true"
          data-testid="chart-tooltip"
          className="pointer-events-none absolute top-0 flex flex-col gap-0.5 rounded-notice border border-border bg-surface px-3 py-2.5 whitespace-nowrap text-text shadow-popover dark:border-border-strong dark:bg-surface-2"
          style={along(((active + 0.5) / shown.length) * 100)}
        >
          <span className={LABEL}>{tooltipMonth(point.month, language)}</span>
          {SERIES.map((series) => (
            <span key={series.key} className={FIGURE}>
              {copy[series.key]} {money(point[series.key])}
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
}

export function CashFlowCard({
  insights,
  today,
}: {
  insights: BlockData<OverviewInsights>;
  /** Today on the workspace's clock, up to which this month counts. */
  today: string;
}) {
  const copy = useCopy(OVERVIEW_COPY);
  const ranges = useCopy(CASH_RANGES);
  const [range, setRange] = useState('6');
  const months = insights.data?.cashFlow;
  const shown = months?.slice(-Number(range));
  const empty = shown && highestAmount(shown) === 0n;
  return (
    <BlockCard
      title={copy.chartTitle}
      subtitle={shown ? copy.chartSubtitle(shown.length) : undefined}
      aside={
        months ? (
          <SegmentedControl
            label={copy.chartRange}
            options={ranges}
            value={range}
            onValueChange={setRange}
          />
        ) : null
      }
    >
      {empty ? (
        <p className="flex min-h-35 items-center justify-center text-center text-small text-text-muted">
          {copy.chartEmpty}
        </p>
      ) : shown ? (
        // A new range starts without a pointed month.
        <div key={range}>
          <Summary shown={shown} today={today} />
          <Plot shown={shown} />
        </div>
      ) : insights.failed ? (
        <BlockError message={copy.chartError} onRetry={insights.retry} />
      ) : (
        <BlockSkeleton label={copy.chartLoading} className="min-h-35" />
      )}
    </BlockCard>
  );
}
