/** Total assets over the months, in the card that will hold cash flow (ADR-048). */
import type { OverviewInsights } from '@fintrack/shared';
import { SegmentedControl, cn } from '@fintrack/ui';
import { useState } from 'react';
import {
  BlockCard,
  BlockError,
  BlockSkeleton,
  type BlockData,
} from './block-parts.js';
import {
  CHART_HEIGHT,
  CHART_WIDTH,
  HALF_YEAR,
  areaPath,
  axisMonth,
  chartPoints,
  chartSummary,
  labelledIndexes,
  linePath,
  tooltipMonth,
} from './chart.js';
import { OVERVIEW_COPY, money } from './copy.js';

const RANGES = [
  { value: '6m', label: '6T' },
  { value: '1y', label: '1N' },
];

/** A place along the chart; shifting by as much keeps a label inside it. */
function along(percent: number) {
  return { left: `${percent}%`, transform: `translateX(-${percent}%)` };
}

function Plot({ shown }: { shown: OverviewInsights['assets'] }) {
  const [active, setActive] = useState<number | null>(null);
  const totals = shown.map((each) => each.total);
  const points = chartPoints(totals);
  const percentAt = (index: number) =>
    ((points[index]?.x ?? 0) / CHART_WIDTH) * 100;
  // A new read may hold fewer months than the one the pointer was on.
  const point = active === null ? undefined : shown[active];
  const slice = 100 / Math.max(shown.length - 1, 1);

  return (
    <div className="mt-4 flex flex-col gap-2.5">
      <div
        className="relative h-35 text-primary"
        onMouseLeave={() => setActive(null)}
      >
        <svg
          width="100%"
          height="140"
          viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
          preserveAspectRatio="none"
          role="img"
          aria-label={chartSummary(totals)}
          className="block"
        >
          <path d={areaPath(points)} fill="currentColor" fillOpacity="0.14" />
          <path
            d={linePath(points)}
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
        </svg>

        {/* One strip for each month, to hover, focus, or tap. */}
        {shown.map((each, index) => {
          const left = Math.max(0, percentAt(index) - slice / 2);
          const right = Math.min(100, percentAt(index) + slice / 2);
          return (
            <button
              key={each.month}
              type="button"
              aria-label={`${tooltipMonth(each.month)}: ${money(each.total)}`}
              onMouseEnter={() => setActive(index)}
              onFocus={() => setActive(index)}
              onClick={() => setActive(index)}
              onBlur={() => setActive(null)}
              className="absolute inset-y-0 rounded-badge outline-hidden focus-visible:shadow-halo-button"
              style={
                shown.length === 1
                  ? { left: 0, width: '100%' }
                  : { left: `${left}%`, width: `${right - left}%` }
              }
            />
          );
        })}

        {point && active !== null ? (
          <div aria-hidden="true" className="pointer-events-none">
            <span
              className="absolute inset-y-0 w-px bg-border-strong"
              style={along(percentAt(active))}
            />
            <span
              className="absolute -mt-1.5 size-3 rounded-full bg-primary ring-2 ring-surface"
              style={{
                ...along(percentAt(active)),
                top: `${(points[active]!.y / CHART_HEIGHT) * 100}%`,
              }}
            />
            <div
              data-testid="chart-tooltip"
              // In the half that the point is not in, so it stays in sight.
              className={cn(
                'absolute flex flex-col gap-0.5 rounded-notice border border-border bg-surface px-3 py-2.5 whitespace-nowrap text-text shadow-popover dark:border-border-strong dark:bg-surface-2',
                points[active]!.y < CHART_HEIGHT / 2 ? 'bottom-0' : 'top-0',
              )}
              style={along(percentAt(active))}
            >
              <span className="text-caption font-medium text-text-muted">
                {tooltipMonth(point.month)}
              </span>
              <span className="text-body font-semibold tabular-nums">
                {money(point.total)}
              </span>
            </div>
          </div>
        ) : null}
      </div>

      <div
        aria-hidden="true"
        className="relative h-4 text-overline tracking-normal text-text-muted"
      >
        {labelledIndexes(shown.length).map((index) => (
          <span
            key={shown[index]!.month}
            className="absolute top-0 whitespace-nowrap"
            style={along(percentAt(index))}
          >
            {index === shown.length - 1
              ? OVERVIEW_COPY.now
              : axisMonth(shown[index]!.month)}
          </span>
        ))}
      </div>
    </div>
  );
}

export function AssetsCard({
  insights,
}: {
  insights: BlockData<OverviewInsights>;
}) {
  const [range, setRange] = useState('1y');
  const series = insights.data?.assets;
  const shown = series && range === '6m' ? series.slice(-HALF_YEAR) : series;
  return (
    <BlockCard
      title={OVERVIEW_COPY.chartTitle}
      subtitle={shown ? `${shown.length} tháng gần nhất` : undefined}
      aside={
        series ? (
          <SegmentedControl
            label={OVERVIEW_COPY.chartRange}
            options={RANGES}
            value={range}
            onValueChange={setRange}
          />
        ) : null
      }
    >
      {shown ? (
        // A new range starts without a pointed month.
        <Plot key={range} shown={shown} />
      ) : insights.failed ? (
        <BlockError
          message={OVERVIEW_COPY.chartError}
          onRetry={insights.retry}
        />
      ) : (
        <BlockSkeleton
          label={OVERVIEW_COPY.chartLoading}
          className="min-h-35"
        />
      )}
    </BlockCard>
  );
}
