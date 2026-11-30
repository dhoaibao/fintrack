/** The looks of a goal, its ring, and the bar of the fund: S05 and F03. */
import type { Goal, GoalIcon } from '@fintrack/shared';
import { cn } from '@fintrack/ui';
import {
  BookOpen,
  Gift,
  House,
  PartyPopper,
  PiggyBank,
  TrendingUp,
  type LucideIcon,
} from 'lucide-react';

export interface GoalLook {
  Icon: LucideIcon;
  bg: string;
  fg: string;
  /** The ring: its track in the tint, its arc in the tint's ink. */
  track: string;
  arc: string;
}

function tint(Icon: LucideIcon, classes: Omit<GoalLook, 'Icon'>): GoalLook {
  return { Icon, ...classes };
}

// Whole class names, so that Tailwind finds them.
const PEACH = {
  bg: 'bg-tint-peach-bg',
  fg: 'text-tint-peach-fg',
  track: 'stroke-tint-peach-bg',
  arc: 'stroke-tint-peach-fg',
};
const VIOLET = {
  bg: 'bg-tint-violet-bg',
  fg: 'text-tint-violet-fg',
  track: 'stroke-tint-violet-bg',
  arc: 'stroke-tint-violet-fg',
};
const SKY = {
  bg: 'bg-tint-sky-bg',
  fg: 'text-tint-sky-fg',
  track: 'stroke-tint-sky-bg',
  arc: 'stroke-tint-sky-fg',
};
const MINT = {
  bg: 'bg-tint-mint-bg',
  fg: 'text-tint-mint-fg',
  track: 'stroke-tint-mint-bg',
  arc: 'stroke-tint-mint-fg',
};
const PINK = {
  bg: 'bg-tint-pink-bg',
  fg: 'text-tint-pink-fg',
  track: 'stroke-tint-pink-bg',
  arc: 'stroke-tint-pink-fg',
};
const GREEN = {
  bg: 'bg-tint-green-bg',
  fg: 'text-tint-green-fg',
  track: 'stroke-tint-green-bg',
  arc: 'stroke-tint-green-fg',
};

export const GOAL_LOOKS: Record<GoalIcon, GoalLook> = {
  gift: tint(Gift, PEACH),
  book: tint(BookOpen, VIOLET),
  plane: tint(PartyPopper, SKY),
  trending: tint(TrendingUp, MINT),
  home: tint(House, PINK),
};

const FUND_LOOK = tint(PiggyBank, GREEN);

export function lookOf(goal: Pick<Goal, 'icon'>): GoalLook {
  return goal.icon === null ? FUND_LOOK : GOAL_LOOKS[goal.icon];
}

/** The ring sizes of the phone row, the desktop card, and the detail. */
const RINGS = {
  row: { size: 56, radius: 23, width: 8, text: 13, baseline: 32.7 },
  card: { size: 76, radius: 32, width: 10, text: 15, baseline: 43.4 },
  detail: { size: 132, radius: 58, width: 14, text: 26, baseline: 75.4 },
} as const;

export function GoalRing({
  percent,
  look,
  size,
}: {
  /** Null while there is no target to count against. */
  percent: number | null;
  look: GoalLook;
  size: keyof typeof RINGS;
}) {
  const ring = RINGS[size];
  const center = ring.size / 2;
  const length = 2 * Math.PI * ring.radius;
  return (
    <svg
      width={ring.size}
      height={ring.size}
      viewBox={`0 0 ${ring.size} ${ring.size}`}
      role="img"
      aria-label={
        percent === null ? 'Chưa tính được tiến độ' : `Đạt ${percent}%`
      }
      className="shrink-0"
    >
      <circle
        cx={center}
        cy={center}
        r={ring.radius}
        fill="none"
        strokeWidth={ring.width}
        className={look.track}
      />
      {percent !== null && percent > 0 ? (
        <circle
          cx={center}
          cy={center}
          r={ring.radius}
          fill="none"
          strokeWidth={ring.width}
          strokeLinecap="round"
          strokeDasharray={`${(length * percent) / 100} ${length}`}
          transform={`rotate(-90 ${center} ${center})`}
          className={look.arc}
        />
      ) : null}
      <text
        x={center}
        y={ring.baseline}
        textAnchor="middle"
        fontSize={ring.text}
        fontWeight={700}
        className="fill-ink-900"
      >
        {percent === null ? '' : `${percent}%`}
      </text>
    </svg>
  );
}

/** Which months have a label under the bar: all up to 6, else three. */
function labelledMonths(months: number): number[] {
  const all = Array.from({ length: months + 1 }, (_, index) => index);
  return months <= 6 ? all : [0, Math.floor(months / 2), months];
}

/** The runway of the fund against its months, with a tick for each month. */
export function RunwayBar({
  tenths,
  months,
  compact = false,
}: {
  /** Null while there is no average to count with: the bar stays empty. */
  tenths: number | null;
  months: number;
  compact?: boolean;
}) {
  const filled = Math.min(100, ((tenths ?? 0) * 10) / months);
  return (
    <div className="flex flex-col gap-2">
      <div
        role="progressbar"
        aria-label={`Số tháng đủ sống trên ${months} tháng`}
        aria-valuemin={0}
        aria-valuemax={months}
        aria-valuenow={
          tenths === null ? undefined : Math.min(months, tenths / 10)
        }
        aria-valuetext={tenths === null ? 'Chưa tính được' : undefined}
        className={cn(
          'relative overflow-hidden rounded-full bg-card',
          compact ? 'h-3' : 'h-4',
        )}
      >
        <div
          className="h-full rounded-full bg-tint-green-fg"
          style={{ width: `${filled}%` }}
        />
        {Array.from({ length: months - 1 }, (_, index) => (
          <span
            key={index}
            aria-hidden="true"
            className="absolute inset-y-0 w-0.5 bg-card"
            style={{ left: `${((index + 1) * 100) / months}%` }}
          />
        ))}
      </div>
      {compact ? null : (
        <div
          aria-hidden="true"
          className="flex justify-between text-caption font-semibold text-tint-green-fg"
        >
          {labelledMonths(months).map((month) => (
            <span key={month}>{month} th</span>
          ))}
        </div>
      )}
    </div>
  );
}
