/** Screen S05, the list: S-Goals-Desktop and S-Goals-Mobile 01 (ADR-036). */
import type { GoalsView } from '@fintrack/shared';
import { Button, cn, EmptyState } from '@fintrack/ui';
import { PiggyBank, Plus } from 'lucide-react';
import { getTodayIsoDate } from '../lib/date.js';
import { useIsMobileViewport } from '../transactions/transaction-detail.js';
import { GOALS_COPY, subtitle, suggestionOf } from './copy.js';
import { ACTION_COPY } from './form-copy.js';
import {
  FundHero,
  GoalCard,
  GoalRow,
  NoFund,
  RecentTransfers,
  SuggestionCard,
  SummaryCards,
} from './goal-parts.js';
import { GoalsSectionSwitch } from './section-switch.js';
import { LoadError, Loading } from './states.js';
import { useGoalActions, type GoalActions } from './use-goal-actions.js';
import { useGoalsScreen } from './use-goals-screen.js';

export function GoalsPage() {
  const screen = useGoalsScreen();
  const phone = useIsMobileViewport();
  const { view } = screen;
  const { actions, sheet } = useGoalActions(screen);
  // A member reads only; the API refuses a member's write too.
  const owner = screen.isOwner && view ? actions : undefined;
  const empty = view && !view.emergency && view.goals.length === 0;

  const body = !view ? (
    screen.failed ? (
      <LoadError onRetry={screen.retry} />
    ) : (
      <Loading />
    )
  ) : empty ? (
    <EmptyState
      icon={PiggyBank}
      title={GOALS_COPY.emptyTitle}
      description={
        screen.isOwner ? GOALS_COPY.emptyOwner : GOALS_COPY.emptyMember
      }
      action={
        owner
          ? {
              label: ACTION_COPY.createFund,
              onClick: () => owner.create('emergency'),
            }
          : undefined
      }
    />
  ) : phone ? (
    <PhoneList view={view} actions={owner} />
  ) : (
    <DesktopGrid
      view={view}
      actions={owner}
      timezone={screen.timezone}
      walletName={screen.walletName}
    />
  );

  return (
    <section className="flex flex-col gap-3.5 lg:gap-5">
      <header className="flex items-center justify-between gap-6 px-1 lg:items-end">
        <div className="flex min-w-0 flex-col gap-1">
          <h1 className="text-[28px] leading-9 font-bold tracking-[-0.03em] lg:text-legacy-h1">
            {phone ? GOALS_COPY.phoneTitle : GOALS_COPY.title}
          </h1>
          {!phone && view && !empty ? (
            <p className="text-legacy-body text-ink-600">
              {subtitle(view.goals)}
            </p>
          ) : null}
        </div>
        {owner ? (
          phone ? (
            <Button
              variant="secondary"
              size="icon-sm"
              aria-label={ACTION_COPY.create}
              onClick={() => owner.create('sinking')}
              className="size-11 bg-card"
            >
              <Plus aria-hidden="true" strokeWidth={2} />
            </Button>
          ) : (
            <Button
              onClick={() => owner.create('sinking')}
              className="h-11 shrink-0 px-[18px] font-bold"
            >
              <Plus aria-hidden="true" className="size-4.5" strokeWidth={2.6} />
              {ACTION_COPY.create}
            </Button>
          )
        ) : null}
      </header>
      <GoalsSectionSwitch current="goals" />
      {body}
      {sheet}
    </section>
  );
}

function PhoneList({
  view,
  actions,
}: {
  view: GoalsView;
  actions?: GoalActions;
}) {
  return (
    <>
      {view.emergency ? (
        <FundHero fund={view.emergency} average={view.basis.average} phone />
      ) : (
        <NoFund onCreate={actions && (() => actions.create('emergency'))} />
      )}
      {view.goals.length === 0 ? (
        <p className="rounded-xl bg-card px-4 py-5 text-body-sm text-ink-500">
          {GOALS_COPY.noGoals}
        </p>
      ) : (
        <ul
          aria-label={GOALS_COPY.goalsLabel}
          className="rounded-xl bg-card px-4 py-0.5"
        >
          {view.goals.map((goal) => (
            <GoalRow key={goal.id} goal={goal} />
          ))}
        </ul>
      )}
    </>
  );
}

function DesktopGrid({
  view,
  actions,
  timezone,
  walletName,
}: {
  view: GoalsView;
  actions?: GoalActions;
  timezone: string;
  walletName: (id: string) => string | undefined;
}) {
  const suggestion = suggestionOf(view.goals, getTodayIsoDate(timezone));
  return (
    <div className="grid grid-cols-12 gap-5">
      {view.emergency ? (
        <FundHero
          fund={view.emergency}
          average={view.basis.average}
          phone={false}
          actions={actions}
        />
      ) : (
        <NoFund
          className="col-span-8"
          onCreate={actions && (() => actions.create('emergency'))}
        />
      )}
      <SummaryCards totals={view.totals} />
      {view.goals.length === 0 ? (
        <p className="col-span-12 rounded-xl bg-card p-7 text-body-sm text-ink-500">
          {GOALS_COPY.noGoals}
        </p>
      ) : (
        <ul
          aria-label={GOALS_COPY.goalsLabel}
          className="col-span-12 grid grid-cols-12 gap-5"
        >
          {view.goals.map((goal) => (
            <GoalCard key={goal.id} goal={goal} actions={actions} />
          ))}
        </ul>
      )}
      <RecentTransfers
        view={view}
        timezone={timezone}
        walletName={walletName}
        className={cn(suggestion ? 'col-span-7' : 'col-span-12')}
      />
      {suggestion ? (
        <SuggestionCard
          suggestion={suggestion}
          actions={actions}
          className="col-span-5"
        />
      ) : null}
    </div>
  );
}
