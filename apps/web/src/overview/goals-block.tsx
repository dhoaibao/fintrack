/** Goals and funds on S01, as rows with a bar (ADR-048). */
import type { Goal, GoalsView } from '@fintrack/shared';
import { cn, useCopy, useLanguage } from '@fintrack/ui';
import { Link } from '@tanstack/react-router';
import { PiggyBank, Target } from 'lucide-react';
import { percentOf } from '../budget/copy.js';
import { STATUS_LABELS } from '../goals/copy.js';
import { GOAL_DETAIL_PATH, GOALS_PATH } from '../goals/path.js';
import {
  Badge,
  BlockCard,
  BlockError,
  BlockSkeleton,
  Bar,
  MORE_LINK,
  MoreLinkText,
  type BlockData,
} from './block-parts.js';
import { OVERVIEW_COPY, compactMoney, goalLine, money } from './copy.js';

const SHOWN = 3;

/** The fund first, as on S05. */
export function allGoals(view: GoalsView): Goal[] {
  return [...(view.emergency ? [view.emergency] : []), ...view.goals];
}

/** The fund is good, a goal that is behind warns, any other goes on. */
function colorsOf(goal: Goal) {
  if (goal.status === 'behind') {
    return { box: 'bg-warning-soft text-warning', bar: 'bg-warning' };
  }
  return goal.kind === 'emergency'
    ? { box: 'bg-success-soft text-success', bar: 'bg-success' }
    : { box: 'bg-primary-soft text-primary', bar: 'bg-primary' };
}

function GoalRow({ goal }: { goal: Goal }) {
  const language = useLanguage();
  const statuses = useCopy(STATUS_LABELS);
  const colors = colorsOf(goal);
  const Icon = goal.kind === 'emergency' ? PiggyBank : Target;
  const saved = goal.saved < 0n ? 0n : goal.saved;
  return (
    <li className="border-t border-border first:border-t-0">
      <Link
        to={GOAL_DETAIL_PATH}
        params={{ goalId: goal.id }}
        className="flex flex-col gap-2 rounded-control py-3 outline-hidden hover:bg-surface-2 focus-visible:shadow-halo-button"
      >
        <span className="flex items-center gap-2.5">
          <span
            aria-hidden="true"
            className={cn(
              'flex size-7.5 flex-none items-center justify-center rounded-icon-sm',
              colors.box,
            )}
          >
            <Icon className="size-[15px]" strokeWidth={2} />
          </span>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="truncate text-body font-semibold text-text">
              {goal.name}
            </span>
            <span className="truncate text-caption font-medium text-text-muted">
              {goalLine(goal, language)}
            </span>
          </span>
          {goal.status ? (
            <Badge tone={goal.status === 'behind' ? 'warning' : 'primary'}>
              {statuses[goal.status]}
            </Badge>
          ) : null}
          <span
            className="text-small font-bold whitespace-nowrap text-text tabular-nums"
            title={
              goal.target === null
                ? money(goal.saved)
                : `${money(goal.saved)} / ${money(goal.target)}`
            }
          >
            {compactMoney(saved, language)}
            {goal.target === null
              ? null
              : ` / ${compactMoney(goal.target, language)}`}
          </span>
        </span>
        {goal.target === null ? null : (
          <Bar percent={percentOf(saved, goal.target)} fill={colors.bar} />
        )}
      </Link>
    </li>
  );
}

/** The rows without the card around them, for the card and the phone row. */
export function GoalsBody({ goals }: { goals: BlockData<GoalsView> }) {
  const copy = useCopy(OVERVIEW_COPY);
  if (!goals.data) {
    return goals.failed ? (
      <BlockError message={copy.goalsError} onRetry={goals.retry} />
    ) : (
      <BlockSkeleton label={copy.goalsLoading} />
    );
  }
  const list = allGoals(goals.data).slice(0, SHOWN);
  if (list.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2 py-6 text-center">
        <p className="text-small text-text-muted">{copy.goalsEmpty}</p>
        <Link to={GOALS_PATH} className={MORE_LINK}>
          {copy.goalsCreate}
        </Link>
      </div>
    );
  }
  return (
    <ul className="mt-1 flex flex-col">
      {list.map((goal) => (
        <GoalRow key={goal.id} goal={goal} />
      ))}
    </ul>
  );
}

export function GoalsLink() {
  const copy = useCopy(OVERVIEW_COPY);
  return (
    <Link to={GOALS_PATH} className={MORE_LINK}>
      <MoreLinkText>{copy.goalsLink}</MoreLinkText>
    </Link>
  );
}

export function GoalsCard({ goals }: { goals: BlockData<GoalsView> }) {
  const copy = useCopy(OVERVIEW_COPY);
  const view = goals.data;
  const count = view ? allGoals(view).length : 0;
  return (
    <BlockCard
      title={copy.goalsTitle}
      subtitle={
        view && count > 0
          ? copy.goalsSaved(
              money(view.totals.saved < 0n ? 0n : view.totals.saved),
              count,
            )
          : undefined
      }
      aside={<GoalsLink />}
    >
      <GoalsBody goals={goals} />
    </BlockCard>
  );
}
