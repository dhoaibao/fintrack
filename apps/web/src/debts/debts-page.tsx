/** Screen S06, the list: S-Debts-Desktop and S-Debts-Mobile 01 (ADR-037). */
import type { DebtsView } from '@fintrack/shared';
import { Button, EmptyState } from '@fintrack/ui';
import { CreditCard, Plus } from 'lucide-react';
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
import { ACTION_COPY } from './form-copy.js';
import { LoadError, Loading } from './states.js';
import { useDebtActions, type DebtActions } from './use-debt-actions.js';
import { useDebtsScreen } from './use-debts-screen.js';

export function DebtsPage() {
  const screen = useDebtsScreen();
  const phone = useIsMobileViewport();
  const { view } = screen;
  const { actions, overlay } = useDebtActions(screen);
  // A member reads only; the API refuses a member's write too.
  const owner = screen.isOwner && view ? actions : undefined;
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
      action={
        owner ? { label: ACTION_COPY.create, onClick: owner.create } : undefined
      }
    />
  ) : phone ? (
    <>
      <PhoneTotal view={view} />
      <PhoneStrategy view={view} actions={owner} />
      <PhoneDebts view={view} />
    </>
  ) : (
    <DesktopGrid
      view={view}
      actions={owner}
      today={getTodayIsoDate(screen.timezone)}
    />
  );

  return (
    <section className="flex flex-col gap-3.5 lg:gap-5">
      <header className="flex items-center justify-between gap-6 px-1 lg:items-end">
        <div className="flex min-w-0 flex-col gap-1">
          {/* On a phone, debts share the tab and the title of the goals. */}
          <h1 className="text-[28px] leading-9 font-bold tracking-[-0.03em] lg:text-legacy-h1">
            {phone ? GOALS_COPY.phoneTitle : DEBTS_COPY.title}
          </h1>
          {!phone && view && !empty ? (
            <p className="text-legacy-body text-ink-600">
              {subtitle(view.plan.strategy)}
            </p>
          ) : null}
        </div>
        {owner ? (
          phone ? (
            <Button
              variant="secondary"
              size="icon-sm"
              aria-label={ACTION_COPY.create}
              onClick={owner.create}
              className="size-11 bg-card"
            >
              <Plus aria-hidden="true" strokeWidth={2} />
            </Button>
          ) : (
            <Button
              onClick={owner.create}
              className="h-11 shrink-0 px-[18px] font-bold"
            >
              <Plus aria-hidden="true" className="size-4.5" strokeWidth={2.6} />
              {ACTION_COPY.create}
            </Button>
          )
        ) : null}
      </header>
      <GoalsSectionSwitch current="debts" />
      {body}
      {overlay}
    </section>
  );
}

function DesktopGrid({
  view,
  actions,
  today,
}: {
  view: DebtsView;
  actions?: DebtActions;
  today: string;
}) {
  const due = dueDebtOf(view.debts);
  return (
    <div className="grid grid-cols-12 gap-5">
      <TotalHero view={view} today={today} />
      <div className="col-span-4 flex min-w-0 flex-col gap-5">
        {due ? <DueCard debt={due} actions={actions} /> : null}
        <ExtraCard view={view} actions={actions} />
      </div>
      <StrategyCompare view={view} actions={actions} />
      <DebtTable view={view} />
    </div>
  );
}
