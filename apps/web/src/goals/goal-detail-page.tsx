/** One goal, as S-Goals-Mobile 02 draws it, on both layouts (ADR-036). */
import type { Goal, GoalsView } from '@fintrack/shared';
import { AmountText, Button, Card, cn } from '@fintrack/ui';
import { useNavigate, useParams } from '@tanstack/react-router';
import { ChevronLeft, Pencil, Plus } from 'lucide-react';
import {
  GOALS_COPY,
  money,
  monthText,
  STATUS_LABELS,
  tenthsText,
} from './copy.js';
import { ACTION_COPY } from './form-copy.js';
import { GOALS_PATH } from './path.js';
import { LoadError, Loading } from './states.js';
import { useGoalActions } from './use-goal-actions.js';
import { useGoalsScreen } from './use-goals-screen.js';
import { GoalRing, lookOf } from './visuals.js';

export function GoalDetailPage() {
  const screen = useGoalsScreen();
  const navigate = useNavigate();
  const { goalId } = useParams({ strict: false }) as { goalId?: string };
  const { view } = screen;
  const goal = view
    ? [view.emergency, ...view.goals].find((each) => each?.id === goalId)
    : undefined;
  const toList = () => void navigate({ to: GOALS_PATH });
  const { actions, sheet } = useGoalActions({
    ...screen,
    // A deleted goal has no screen of its own left.
    onRemoved: toList,
  });
  const owner = screen.isOwner && goal ? actions : undefined;

  return (
    <section className="mx-auto flex w-full max-w-[560px] flex-col gap-3.5">
      <header className="flex items-center gap-2.5 pt-2 pb-1">
        <Button
          variant="secondary"
          size="icon-sm"
          aria-label={GOALS_COPY.back}
          onClick={toList}
          className="size-11 bg-card"
        >
          <ChevronLeft aria-hidden="true" strokeWidth={2.4} />
        </Button>
        <h1 className="min-w-0 flex-1 truncate text-[17px] font-bold lg:text-legacy-h2">
          {goal?.name ?? GOALS_COPY.phoneTitle}
        </h1>
        {owner ? (
          // The artboard draws a pencil here (S-Goals-Mobile 02).
          <Button
            variant="secondary"
            size="icon-sm"
            aria-label={ACTION_COPY.edit}
            onClick={() => owner.edit(goal!)}
            className="size-11 bg-card"
          >
            <Pencil aria-hidden="true" strokeWidth={2} />
          </Button>
        ) : null}
      </header>
      {!view ? (
        screen.failed ? (
          <LoadError onRetry={screen.retry} />
        ) : (
          <Loading />
        )
      ) : goal ? (
        <>
          <Detail goal={goal} view={view} walletName={screen.walletName} />
          {owner ? (
            <div className="flex gap-2">
              <Button
                variant="secondary"
                size="lg"
                onClick={() => owner.move(goal, 'out')}
                className="h-[52px] bg-card px-[22px] font-bold"
              >
                {ACTION_COPY.take}
              </Button>
              <Button
                size="lg"
                onClick={() => owner.move(goal, 'in')}
                className="h-[52px] flex-1 font-bold"
              >
                <Plus
                  aria-hidden="true"
                  className="size-4.5"
                  strokeWidth={2.6}
                />
                {ACTION_COPY.add}
              </Button>
            </div>
          ) : null}
        </>
      ) : (
        <Card className="flex flex-col items-center gap-3 p-6 text-center">
          <p className="text-legacy-body font-semibold">
            {GOALS_COPY.notFound}
          </p>
          <Button variant="secondary" onClick={toList} className="h-11">
            {GOALS_COPY.backToList}
          </Button>
        </Card>
      )}
      {sheet}
    </section>
  );
}

/** What the pill of the detail says: how the goal or the fund stands. */
function standing(goal: Goal): { text: string; warns: boolean } | null {
  if (goal.status === null) {
    return goal.runwayTenths === null
      ? null
      : {
          text: `Đủ sống ${tenthsText(goal.runwayTenths)} tháng`,
          warns: false,
        };
  }
  if (goal.status !== 'behind') {
    return { text: STATUS_LABELS[goal.status], warns: false };
  }
  return {
    text: `${STATUS_LABELS.behind} ${money(goal.target! - goal.saved)}`,
    warns: true,
  };
}

function targetLine(goal: Goal): string {
  if (goal.target === null) return GOALS_COPY.noBasis;
  return goal.deadline === null
    ? `trên ${money(goal.target)} · ${goal.months} tháng chi tiêu`
    : `trên ${money(goal.target)} · hạn ${monthText(goal.deadline)}`;
}

function Detail({
  goal,
  view,
  walletName,
}: {
  goal: Goal;
  view: GoalsView;
  walletName: (id: string) => string | undefined;
}) {
  const state = standing(goal);
  const { auto } = goal;
  const rows: [string, string][] = [
    [
      GOALS_COPY.detailAuto,
      auto?.enabled
        ? `${money(auto.amount)} · ngày ${auto.day}`
        : GOALS_COPY.off,
    ],
    [
      GOALS_COPY.detailFrom,
      auto?.enabled ? (walletName(auto.walletId) ?? '…') : GOALS_COPY.off,
    ],
  ];
  if (goal.neededPerMonth !== null) {
    rows.push([GOALS_COPY.detailNeeded, `${money(goal.neededPerMonth)}/tháng`]);
  } else if (view.basis.average !== null) {
    rows.push([GOALS_COPY.detailAverage, `${money(view.basis.average)}/tháng`]);
  }

  return (
    <>
      <section className="flex flex-col items-center gap-2.5 rounded-xl bg-card p-[22px] text-center">
        <GoalRing percent={goal.percent} look={lookOf(goal)} size="detail" />
        <span className="max-w-full truncate">
          <AmountText amount={goal.saved} size={30} />
        </span>
        <p className="text-body-sm text-ink-500">{targetLine(goal)}</p>
        {state ? (
          <span
            className={cn(
              'inline-flex min-h-7 items-center rounded-full px-3 text-small font-bold',
              state.warns
                ? 'bg-warning-bg text-warning-fg'
                : 'bg-success-bg text-success-fg',
            )}
          >
            {state.text}
          </span>
        ) : null}
      </section>
      <dl className="rounded-xl bg-card px-4">
        {rows.map(([label, value]) => (
          <div
            key={label}
            className="flex min-h-[52px] items-center justify-between gap-3 border-b-2 border-ink-100 text-body-sm last:border-b-0"
          >
            <dt className="text-ink-500">{label}</dt>
            <dd className="min-w-0 truncate font-semibold">{value}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}
