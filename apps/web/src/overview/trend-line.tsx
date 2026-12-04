/** The line of the last six points beside the figure of a card (ADR-069). */
import { cn } from '@fintrack/ui';
import { LINE_HEIGHT, LINE_WIDTH, linePath, linePoints } from './chart.js';

/** Nothing to draw with fewer than two points. */
export function TrendLine({
  values,
  tone,
  className,
}: {
  values: readonly bigint[];
  tone: 'success' | 'primary';
  className?: string;
}) {
  if (values.length < 2) return null;
  const points = linePoints(values);
  const line = linePath(points);
  const end = points.at(-1)!;
  return (
    // The figure beside it and the chip under it say what it shows.
    <svg
      aria-hidden="true"
      data-testid="trend-line"
      width={LINE_WIDTH}
      height={LINE_HEIGHT}
      viewBox={`0 0 ${LINE_WIDTH} ${LINE_HEIGHT}`}
      className={cn(
        'flex-none overflow-visible',
        tone === 'success' ? 'text-success' : 'text-primary',
        className,
      )}
    >
      <path
        d={`${line} L${LINE_WIDTH} ${LINE_HEIGHT} L0 ${LINE_HEIGHT} Z`}
        fill="currentColor"
        fillOpacity="0.1"
      />
      <path
        d={line}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle
        cx={end.x}
        cy={end.y}
        r="2.75"
        stroke="currentColor"
        strokeWidth="1.75"
        className="fill-surface"
      />
    </svg>
  );
}
