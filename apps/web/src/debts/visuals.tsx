/** The looks of a debt, its bar, and the projection chart of S06. */
import {
  isWalletDebt,
  type Debt,
  type DebtIcon,
  type DebtsView,
} from '@fintrack/shared';
import { cn } from '@fintrack/ui';
import { BookOpen, Car, CreditCard, Gift, type LucideIcon } from 'lucide-react';
import { monthText } from '../goals/copy.js';
import { chartMonths, hasShare } from './copy.js';

export interface DebtLook {
  Icon: LucideIcon;
  bg: string;
  fg: string;
  /** The filled part of the debt's bar, in the ink of its tint. */
  bar: string;
}

// Whole class names, so that Tailwind finds them.
export const DEBT_LOOKS: Record<DebtIcon, DebtLook> = {
  card: {
    Icon: CreditCard,
    bg: 'bg-tint-peach-bg',
    fg: 'text-tint-peach-fg',
    bar: 'bg-tint-peach-fg',
  },
  vehicle: {
    Icon: Car,
    bg: 'bg-tint-mint-bg',
    fg: 'text-tint-mint-fg',
    bar: 'bg-tint-mint-fg',
  },
  book: {
    Icon: BookOpen,
    bg: 'bg-tint-violet-bg',
    fg: 'text-tint-violet-fg',
    bar: 'bg-tint-violet-fg',
  },
  gift: {
    Icon: Gift,
    bg: 'bg-tint-pink-bg',
    fg: 'text-tint-pink-fg',
    bar: 'bg-tint-pink-fg',
  },
};

/**
 * A loan's paid part is `success`. A card's used part keeps the ink of its
 * look: credit that is used up is no good state.
 */
export function DebtBar({
  debt,
  className,
}: {
  debt: Debt;
  className?: string;
}) {
  // A Trả sau with no limit has nothing to fill (ADR-076).
  if (!hasShare(debt)) return null;
  return (
    <div
      role="progressbar"
      aria-label={
        isWalletDebt(debt.kind)
          ? `Hạn mức đã dùng của ${debt.name}`
          : `Phần đã trả của ${debt.name}`
      }
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={debt.percent}
      className={cn(
        'h-1.5 overflow-hidden rounded-full bg-surface-3',
        className,
      )}
    >
      <div
        className={cn(
          'h-full rounded-full',
          isWalletDebt(debt.kind) ? DEBT_LOOKS[debt.icon].bar : 'bg-success',
        )}
        style={{ width: `${debt.percent}%` }}
      />
    </div>
  );
}

/** The drawing boxes from 768px and of a phone. */
const CHARTS = {
  desktop: { width: 520, height: 96, top: 8, bottom: 90 },
  phone: { width: 340, height: 64, top: 8, bottom: 58 },
} as const;

/** `part` of `whole` as a number from 0 to 1, for drawing only. */
function ratio(part: bigint, whole: bigint): number {
  return whole === 0n ? 0 : Number((part * 10_000n) / whole) / 10_000;
}

/** What the chosen strategy leaves owed, month by month, down to nothing. */
export function ProjectionChart({
  projection,
  size,
}: {
  projection: DebtsView['projection'];
  size: keyof typeof CHARTS;
}) {
  const box = CHARTS[size];
  const most = projection.reduce(
    (max, point) => (point.owed > max ? point.owed : max),
    0n,
  );
  const step = box.width / Math.max(1, projection.length - 1);
  const line = projection
    .map((point, index) => {
      const x = (index * step).toFixed(1);
      const y = (
        box.bottom -
        ratio(point.owed, most) * (box.bottom - box.top)
      ).toFixed(1);
      return `${index === 0 ? 'M' : 'L'}${x},${y}`;
    })
    .join(' ');
  const last = projection.at(-1);
  if (!last) return null;

  return (
    <div className="flex flex-col gap-2">
      <div className="relative">
        <svg
          width="100%"
          height={box.height}
          viewBox={`0 0 ${box.width} ${box.height}`}
          preserveAspectRatio="none"
          role="img"
          aria-label={`Dư nợ giảm về 0 vào ${monthText(last.month)}`}
          className="block"
        >
          <path
            d={`${line} L${box.width},${box.height} L0,${box.height} Z`}
            className="fill-primary"
            fillOpacity={0.12}
          />
          <path
            d={line}
            fill="none"
            strokeWidth={3}
            strokeLinecap="round"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
            className="stroke-primary"
          />
        </svg>
        {size === 'desktop' ? (
          <span
            aria-hidden="true"
            className="absolute right-0 bottom-0 size-2.5 rounded-full bg-primary ring-3 ring-surface dark:ring-surface"
          />
        ) : null}
      </div>
      {size === 'desktop' ? (
        <div
          aria-hidden="true"
          className="relative h-4 text-caption font-medium text-text-muted"
        >
          {chartMonths(projection).map((month) => (
            // Under its point: the shift keeps both ends inside the chart.
            <span
              key={month.key}
              className="absolute top-0"
              style={{
                left: `${month.at * 100}%`,
                transform: `translateX(${month.at * -100}%)`,
              }}
            >
              {month.label}
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
}
