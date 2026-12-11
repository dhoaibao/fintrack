/** The looks of a goal, its ring, and the bar of the fund: S05 (ADR-052). */
import type { Goal, GoalIcon } from '@fintrack/shared';
import { useCopy } from '@fintrack/ui';
import {
  BookOpen,
  Gift,
  House,
  PartyPopper,
  PiggyBank,
  TrendingUp,
  type LucideIcon,
} from 'lucide-react';
import { GOALS_PAGE } from './copy.js';

export interface GoalLook {
  Icon: LucideIcon;
  bg: string;
  fg: string;
  /** The arc of the ring, in the tint's ink. */
  arc: string;
}

function tint(Icon: LucideIcon, classes: Omit<GoalLook, 'Icon'>): GoalLook {
  return { Icon, ...classes };
}

// Whole class names, so that Tailwind finds them.
const PEACH = {
  bg: 'bg-tint-peach-bg',
  fg: 'text-tint-peach-fg',
  arc: 'stroke-tint-peach-fg',
};
const VIOLET = {
  bg: 'bg-tint-violet-bg',
  fg: 'text-tint-violet-fg',
  arc: 'stroke-tint-violet-fg',
};
const SKY = {
  bg: 'bg-tint-sky-bg',
  fg: 'text-tint-sky-fg',
  arc: 'stroke-tint-sky-fg',
};
const MINT = {
  bg: 'bg-tint-mint-bg',
  fg: 'text-tint-mint-fg',
  arc: 'stroke-tint-mint-fg',
};
const PINK = {
  bg: 'bg-tint-pink-bg',
  fg: 'text-tint-pink-fg',
  arc: 'stroke-tint-pink-fg',
};
const GREEN = {
  bg: 'bg-tint-green-bg',
  fg: 'text-tint-green-fg',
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

/** The rings of the fund, a goal card, a phone row, and one goal. */
const RINGS = {
  fund: { size: 96, radius: 43.5, width: 9, text: 23 },
  fundPhone: { size: 72, radius: 31.5, width: 9, text: 17 },
  card: { size: 64, radius: 28.5, width: 7, text: 15 },
  row: { size: 52, radius: 23, width: 6, text: 12 },
  detail: { size: 140, radius: 64, width: 12, text: 34 },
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
  const copy = useCopy(GOALS_PAGE);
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
        percent === null ? copy.noProgress : copy.reachedPercent(percent)
      }
      className="shrink-0"
    >
      <circle
        cx={center}
        cy={center}
        r={ring.radius}
        fill="none"
        strokeWidth={ring.width}
        className="stroke-surface-3"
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
        y={center}
        textAnchor="middle"
        dominantBaseline="central"
        fontSize={ring.text}
        fontWeight={700}
        className="fill-text"
      >
        {percent === null ? '' : `${percent}%`}
      </text>
    </svg>
  );
}

/** The runway of the fund against its months. */
export function RunwayBar({
  tenths,
  months,
}: {
  /** Null while there is no average to count with: the bar stays empty. */
  tenths: number | null;
  months: number;
}) {
  const copy = useCopy(GOALS_PAGE);
  const filled = Math.min(100, ((tenths ?? 0) * 10) / months);
  return (
    <div
      role="progressbar"
      aria-label={copy.runwayBar(months)}
      aria-valuemin={0}
      aria-valuemax={months}
      aria-valuenow={
        tenths === null ? undefined : Math.min(months, tenths / 10)
      }
      aria-valuetext={tenths === null ? copy.noRunway : undefined}
      className="h-2 overflow-hidden rounded-full bg-surface-3"
    >
      <div
        className="h-full rounded-full bg-success"
        style={{ width: `${filled}%` }}
      />
    </div>
  );
}
