/** Goals and funds on S01: S-Overview-Desktop:109-130. */
import type { Goal, GoalsView } from '@fintrack/shared';
import { cn } from '@fintrack/ui';
import { Link } from '@tanstack/react-router';
import { STATUS_LABELS } from '../goals/copy.js';
import { GOAL_DETAIL_PATH, GOALS_PATH } from '../goals/path.js';
import { GoalRing, lookOf } from '../goals/visuals.js';
import { BlockError, BlockSkeleton, type BlockData } from './block-parts.js';
import { OVERVIEW_COPY, goalLine, money } from './copy.js';

const SHOWN = 3;

/** The fund first, as on S05. */
export function allGoals(view: GoalsView): Goal[] {
  return [...(view.emergency ? [view.emergency] : []), ...view.goals];
}

function GoalRow({ goal }: { goal: Goal }) {
  return (
    <li className="border-t-2 border-ink-100 first:border-t-0">
      <Link
        to={GOAL_DETAIL_PATH}
        params={{ goalId: goal.id }}
        className="flex items-center gap-4 rounded-md py-3.5 outline-hidden hover:bg-ink-50 focus-visible:shadow-button-ring"
      >
        <GoalRing percent={goal.percent} look={lookOf(goal)} size="row" />
        <span className="flex min-w-0 flex-1 flex-col gap-[3px]">
          <span className="flex items-center justify-between gap-2">
            <span className="truncate text-legacy-body font-bold text-ink-900">
              {goal.name}
            </span>
            {goal.status ? (
              <span
                className={cn(
                  'inline-flex h-6 shrink-0 items-center rounded-full px-3 text-caption font-bold whitespace-nowrap',
                  goal.status === 'behind'
                    ? 'bg-warning-bg text-warning-fg'
                    : 'bg-success-bg text-success-fg',
                )}
              >
                {STATUS_LABELS[goal.status]}
              </span>
            ) : null}
          </span>
          <span className="text-body-sm font-semibold text-ink-900 tabular-nums">
            {money(goal.saved)}
            {goal.target === null ? null : (
              <span className="text-ink-500"> / {money(goal.target)}</span>
            )}
          </span>
          <span className="text-small text-ink-500">{goalLine(goal)}</span>
        </span>
      </Link>
    </li>
  );
}

/** The rows without the card around them, for the card and the phone row. */
export function GoalsBody({ goals }: { goals: BlockData<GoalsView> }) {
  if (!goals.data) {
    return goals.failed ? (
      <BlockError
        message={OVERVIEW_COPY.goalsError}
        onRetry={goals.retry}
        className="p-3"
      />
    ) : (
      <BlockSkeleton label={OVERVIEW_COPY.goalsLoading} />
    );
  }
  const list = allGoals(goals.data).slice(0, SHOWN);
  if (list.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2 py-6 text-center">
        <p className="text-body-sm text-ink-600">{OVERVIEW_COPY.goalsEmpty}</p>
        <Link
          to={GOALS_PATH}
          className="inline-flex min-h-11 items-center rounded-full px-3 text-body-sm font-bold text-brand-600 outline-hidden hover:underline focus-visible:shadow-button-ring"
        >
          {OVERVIEW_COPY.goalsCreate}
        </Link>
      </div>
    );
  }
  return (
    <ul className="flex flex-col">
      {list.map((goal) => (
        <GoalRow key={goal.id} goal={goal} />
      ))}
    </ul>
  );
}
