/** Screen S06, the list: S-Debts-Desktop and S-Debts-Mobile 01 (ADR-037). */
import type { DebtsView } from '@fintrack/shared';
import { EmptyState } from '@fintrack/ui';
import { CreditCard } from 'lucide-react';
import { GOALS_COPY } from '../goals/copy.js';
import { GoalsSectionSwitch } from '../goals/section-switch.js';
import { getTodayIsoDate } from '../lib/date.js';
import { useIsMobileViewport } from '../transactions/transaction-detail.js';
import { DEBTS_COPY, dueDebtOf, subtitle } from './copy.js';
import {
  DebtTable,
  DueCard,
  ExtraCard,
  PhoneDebts,
  PhoneStrategy,
  PhoneTotal,
  StrategyCompare,
  TotalHero,
} from './debt-parts.js';
import { LoadError, Loading } from './states.js';
import { useDebtsScreen } from './use-debts-screen.js';

export function DebtsPage() {
  const screen = useDebtsScreen();
  const phone = useIsMobileViewport();
  const { view } = screen;
  const empty = view?.debts.length === 0;

  const body = !view ? (
    screen.failed ? (
      <LoadError onRetry={screen.retry} />
    ) : (
      <Loading />
    )
  ) : empty ? (
    <EmptyState
      icon={CreditCard}
      title={DEBTS_COPY.emptyTitle}
      description={
        screen.isOwner ? DEBTS_COPY.emptyOwner : DEBTS_COPY.emptyMember
      }
    />
  ) : phone ? (
    <>
      <PhoneTotal view={view} />
      <PhoneStrategy view={view} />
      <PhoneDebts view={view} />
    </>
  ) : (
    <DesktopGrid view={view} today={getTodayIsoDate(screen.timezone)} />
  );

  return (
    <section className="flex flex-col gap-3.5 lg:gap-5">
      <header className="flex flex-col gap-1 px-1">
        {/* On a phone, debts share the tab and the title of the goals. */}
        <h1 className="text-[28px] leading-9 font-bold tracking-[-0.03em] lg:text-h1">
          {phone ? GOALS_COPY.phoneTitle : DEBTS_COPY.title}
        </h1>
        {!phone && view && !empty ? (
          <p className="text-body text-ink-600">
            {subtitle(view.plan.strategy)}
          </p>
        ) : null}
      </header>
      <GoalsSectionSwitch current="debts" />
      {body}
    </section>
  );
}

function DesktopGrid({ view, today }: { view: DebtsView; today: string }) {
  const due = dueDebtOf(view.debts);
  return (
    <div className="grid grid-cols-12 gap-5">
      <TotalHero view={view} today={today} />
      <div className="col-span-4 flex min-w-0 flex-col gap-5">
        {due ? <DueCard debt={due} /> : null}
        <ExtraCard view={view} />
      </div>
      <StrategyCompare view={view} />
      <DebtTable view={view} />
    </div>
  );
}
