/** Total assets over the months, drawn on the hero (S-Overview-Desktop, F06). */
import type { OverviewInsights } from '@fintrack/shared';
import { cn } from '@fintrack/ui';
import { useState } from 'react';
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
  { id: '6m', label: '6T' },
  { id: '1y', label: '1N' },
] as const;
type Range = (typeof RANGES)[number]['id'];

/** A place along the chart; shifting by as much keeps a label inside it. */
function along(percent: number) {
  return { left: `${percent}%`, transform: `translateX(-${percent}%)` };
}

export function AssetsChart({
  series,
}: {
  series: OverviewInsights['assets'];
}) {
  const [range, setRange] = useState<Range>('1y');
  const [active, setActive] = useState<number | null>(null);
  const shown = range === '6m' ? series.slice(-HALF_YEAR) : series;
  const totals = shown.map((each) => each.total);
  const points = chartPoints(totals);
  const percentAt = (index: number) =>
    ((points[index]?.x ?? 0) / CHART_WIDTH) * 100;
  // A new read may hold fewer months than the one the pointer was on.
  const point = active === null ? undefined : shown[active];
  const slice = 100 / Math.max(shown.length - 1, 1);

  return (
    <div className="flex min-w-60 flex-1 flex-col justify-end gap-2.5">
      <div
        role="group"
        aria-label={OVERVIEW_COPY.chartRange}
        className="flex justify-end gap-1"
      >
        {RANGES.map((each) => (
          <button
            key={each.id}
            type="button"
            aria-pressed={range === each.id}
            onClick={() => {
              setRange(each.id);
              setActive(null);
            }}
            className={cn(
              'inline-flex h-[30px] cursor-pointer items-center rounded-full px-3 text-caption outline-hidden focus-visible:shadow-button-ring',
              range === each.id
                ? 'bg-card font-bold text-brand-700'
                : 'font-semibold text-hero-currency',
            )}
          >
            {each.label}
          </button>
        ))}
      </div>

      <div
        className="relative h-[140px] text-hero-foreground"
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
              className="absolute inset-y-0 rounded-xs outline-hidden focus-visible:ring-2 focus-visible:ring-card"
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
              className="absolute inset-y-0 w-px bg-card"
              style={along(percentAt(active))}
            />
            <span
              className="absolute -mt-1.5 size-3 rounded-full bg-card ring-2 ring-ink-900"
              style={{
                ...along(percentAt(active)),
                top: `${(points[active]!.y / CHART_HEIGHT) * 100}%`,
              }}
            />
            <div
              data-testid="chart-tooltip"
              // In the half that the point is not in, so it stays in sight.
              className={cn(
                'absolute flex flex-col gap-0.5 rounded-md bg-ink-900 px-3.5 py-2.5 whitespace-nowrap text-card',
                points[active]!.y < CHART_HEIGHT / 2 ? 'bottom-0' : 'top-0',
              )}
              style={along(percentAt(active))}
            >
              <span className="text-caption font-semibold text-ink-400">
                {tooltipMonth(point.month)}
              </span>
              <span className="text-[16px] font-bold tabular-nums">
                {money(point.total)}
              </span>
            </div>
          </div>
        ) : null}
      </div>

      <div
        aria-hidden="true"
        className="relative h-4 text-caption font-semibold text-hero-currency"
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
