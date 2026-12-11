/** Screen S06, the list, as its boards draw it (ADR-053). */
import { debtKindSchema, type DebtsView } from '@fintrack/shared';
import { Button, Card, useCopy, useLanguage } from '@fintrack/ui';
import { CreditCard, Plus } from 'lucide-react';
import { PlanSwitch } from '../goals/section-switch.js';
import { getTodayIsoDate } from '../lib/date.js';
import {
  NARROW_QUERY,
  PHONE_QUERY,
  useMediaQuery,
} from '../lib/use-media-query.js';
import { DEBTS_COPY, DEBTS_PAGE, dueDebtOf, subtitle } from './copy.js';
import {
  DebtRows,
  DebtTable,
  DueBlock,
  ExtraCard,
  PhoneStrategy,
  StrategyCompare,
  TotalCard,
} from './debt-parts.js';
import { DebtsHeader } from './debts-header.js';
import { ACTION_COPY, KIND_LABELS } from './form-copy.js';
import { ListLoading, LoadError } from './states.js';
import { useDebtActions, type DebtActions } from './use-debt-actions.js';
import { useDebtsScreen } from './use-debts-screen.js';

export function DebtsPage() {
  const language = useLanguage();
  const page = useCopy(DEBTS_PAGE);
  const screen = useDebtsScreen();
  const phone = useMediaQuery(PHONE_QUERY);
  const { view } = screen;
  const { actions, overlay } = useDebtActions(screen);
  // A member reads only; the API refuses a member's write too.
  const owner = screen.isOwner && view ? actions : undefined;
  const member = screen.role !== undefined && !screen.isOwner;
  const empty = view?.debts.length === 0;

  return (
    <section className="flex flex-col gap-3 max-md:px-4 max-md:pt-5 md:gap-6">
      <DebtsHeader
        phone={phone}
        line={
          !view
            ? ''
            : empty
              ? page.emptyLine
              : subtitle(view.plan.strategy, language)
        }
        create={member ? null : { onCreate: owner && (() => owner.create()) }}
      />
      <PlanSwitch current="debts" />
      {!view ? (
        screen.failed ? (
          <LoadError onRetry={screen.retry} />
        ) : (
          <ListLoading />
        )
      ) : empty ? (
        <Empty phone={phone} actions={owner} />
      ) : (
        <List
          view={view}
          phone={phone}
          actions={owner}
          today={getTodayIsoDate(screen.timezone)}
        />
      )}
      {overlay}
    </section>
  );
}

function Empty({
  phone,
  actions,
}: {
  phone: boolean;
  /** The owner's; a member reads words only. */
  actions?: DebtActions;
}) {
  const copy = useCopy(DEBTS_COPY);
  const page = useCopy(DEBTS_PAGE);
  const actionCopy = useCopy(ACTION_COPY);
  const kinds = useCopy(KIND_LABELS);
  return (
    <Card padding="none" className="px-5 py-2">
      <div className="flex flex-col items-center gap-2.5 px-4 py-8 text-center">
        <span
          aria-hidden="true"
          className="flex size-13 items-center justify-center rounded-card bg-primary-soft text-primary"
        >
          <CreditCard className="size-6" strokeWidth={2} />
        </span>
        <h2 className="text-[16px] leading-[23px] font-semibold text-text">
          {page.emptyTitle}
        </h2>
        <p className="max-w-90 text-small leading-5 text-text-muted">
          {!actions
            ? copy.emptyMember
            : phone
              ? page.emptyPhone
              : page.emptyWide}
        </p>
        {actions ? (
          <Button onClick={() => actions.create()} className="max-md:h-11">
            <Plus aria-hidden="true" className="size-4" strokeWidth={2.2} />
            {actionCopy.create}
          </Button>
        ) : null}
      </div>
      {actions && !phone ? (
        <div className="flex flex-wrap justify-center gap-2 pb-6">
          {debtKindSchema.options.map((kind) => (
            <button
              key={kind}
              type="button"
              onClick={() => actions.create(kind)}
              className="inline-flex h-7.5 cursor-pointer items-center rounded-full border border-border bg-surface px-3 text-caption font-semibold text-text-2 outline-hidden hover:bg-surface-2 focus-visible:shadow-halo-button"
            >
              {kinds[kind]}
            </button>
          ))}
        </div>
      ) : null}
    </Card>
  );
}

function List({
  view,
  phone,
  actions,
  today,
}: {
  view: DebtsView;
  phone: boolean;
  actions?: DebtActions;
  today: string;
}) {
  // The table needs the width of the old desktop; below it, the debts are rows.
  const narrow = useMediaQuery(NARROW_QUERY);
  const due = dueDebtOf(view.debts);
  const dueBlock = due ? (
    <DueBlock debt={due} today={today} actions={actions} />
  ) : null;

  if (phone) {
    return (
      <>
        <TotalCard view={view} phone today={today} />
        {dueBlock}
        <PhoneStrategy view={view} actions={actions} />
        <DebtRows view={view} today={today} />
      </>
    );
  }
  return (
    <>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <TotalCard view={view} phone={false} today={today} />
        <div className="grid min-w-0 grid-cols-1 content-start gap-4 md:grid-cols-2 lg:grid-cols-1">
          {dueBlock}
          <ExtraCard view={view} actions={actions} />
        </div>
      </div>
      <StrategyCompare view={view} actions={actions} />
      {narrow ? (
        <DebtRows view={view} today={today} />
      ) : (
        <DebtTable view={view} today={today} />
      )}
    </>
  );
}
