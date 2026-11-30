/** Screen S05, the list: S-Goals-Desktop and S-Goals-Mobile 01 (ADR-036). */
import type { GoalsView } from '@fintrack/shared';
import { cn, EmptyState } from '@fintrack/ui';
import { PiggyBank } from 'lucide-react';
import { getTodayIsoDate } from '../lib/date.js';
import { useIsMobileViewport } from '../transactions/transaction-detail.js';
import { GOALS_COPY, subtitle, suggestionOf } from './copy.js';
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
import { useGoalsScreen } from './use-goals-screen.js';

export function GoalsPage() {
  const screen = useGoalsScreen();
  const phone = useIsMobileViewport();
  const { view } = screen;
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
    />
  ) : phone ? (
    <PhoneList view={view} />
  ) : (
    <DesktopGrid
      view={view}
      timezone={screen.timezone}
      walletName={screen.walletName}
    />
  );

  return (
    <section className="flex flex-col gap-3.5 lg:gap-5">
      <header className="flex flex-col gap-1 px-1">
        <h1 className="text-[28px] leading-9 font-bold tracking-[-0.03em] lg:text-h1">
          {phone ? GOALS_COPY.phoneTitle : GOALS_COPY.title}
        </h1>
        {!phone && view ? (
          <p className="text-body text-ink-600">{subtitle(view.goals)}</p>
        ) : null}
      </header>
      <GoalsSectionSwitch current="goals" />
      {body}
    </section>
  );
}

function PhoneList({ view }: { view: GoalsView }) {
  return (
    <>
      {view.emergency ? (
        <FundHero fund={view.emergency} average={view.basis.average} phone />
      ) : (
        <NoFund />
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
  timezone,
  walletName,
}: {
  view: GoalsView;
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
        />
      ) : (
        <NoFund className="col-span-8" />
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
            <GoalCard key={goal.id} goal={goal} />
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
        <SuggestionCard suggestion={suggestion} className="col-span-5" />
      ) : null}
    </div>
  );
}
