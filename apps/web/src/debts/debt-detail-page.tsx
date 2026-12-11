/** One debt, as S06-DebtDetail draws it (ADR-037, ADR-053). */
import type { Debt, DebtStrategy } from '@fintrack/shared';
import { AmountText, Button, Card, useCopy, useLanguage } from '@fintrack/ui';
import type { Language } from '@fintrack/shared';
import { Link, useNavigate, useParams } from '@tanstack/react-router';
import { Check, ChevronLeft, ChevronRight, Pencil } from 'lucide-react';
import { money } from '../goals/copy.js';
import { getTodayIsoDate } from '../lib/date.js';
import { PHONE_QUERY, useMediaQuery } from '../lib/use-media-query.js';
import {
  dayText,
  DEBTS_COPY,
  DEBTS_PAGE,
  detailUsedLine,
  dueHeading,
  dueIsOverdue,
  everyMonth,
  fullDateText,
  nextRowOf,
  priorityOf,
} from './copy.js';
import { Callout, DebtTile, DueNote, Rate } from './debt-parts.js';
import { ACTION_COPY, kindLine } from './form-copy.js';
import { DEBTS_PATH } from './path.js';
import { ScheduleCard } from './schedule-card.js';
import { DetailLoading, LoadError } from './states.js';
import { useDebtActions, type DebtActions } from './use-debt-actions.js';
import { useDebtsScreen } from './use-debts-screen.js';
import { DebtBar } from './visuals.js';

export function DebtDetailPage() {
  const copy = useCopy(DEBTS_COPY);
  const screen = useDebtsScreen();
  const navigate = useNavigate();
  const phone = useMediaQuery(PHONE_QUERY);
  const { debtId } = useParams({ strict: false }) as { debtId?: string };
  const { view } = screen;
  const debt = view?.debts.find((each) => each.id === debtId);
  const toList = () => void navigate({ to: DEBTS_PATH });
  const { actions, overlay } = useDebtActions(screen);
  const owner = screen.isOwner && debt ? actions : undefined;
  // Off until the debt is read; gone for a member and for no debt.
  const writing =
    (screen.role !== undefined && !screen.isOwner) || (view && !debt)
      ? null
      : { debt, actions: owner };

  return (
    <section className="flex flex-col gap-3 max-md:px-4 max-md:pt-4 md:gap-6">
      <Header
        phone={phone}
        debt={debt}
        strategy={view?.plan.strategy}
        writing={writing}
        onBack={toList}
      />
      {!view ? (
        screen.failed ? (
          <LoadError onRetry={screen.retry} />
        ) : (
          <DetailLoading />
        )
      ) : debt ? (
        <Detail
          debt={debt}
          strategy={view.plan.strategy}
          today={getTodayIsoDate(screen.timezone)}
          phone={phone}
          actions={owner}
        />
      ) : (
        <Card
          padding="none"
          className="flex flex-col items-center gap-3 px-4 py-10 text-center"
        >
          <p className="text-body font-semibold text-text">{copy.notFound}</p>
          <Button variant="secondary" onClick={toList} className="max-md:h-11">
            {copy.backToList}
          </Button>
        </Card>
      )}
      {overlay}
    </section>
  );
}

function Header({
  phone,
  debt,
  strategy,
  writing,
  onBack,
}: {
  phone: boolean;
  debt: Debt | undefined;
  strategy: DebtStrategy | undefined;
  writing: { debt?: Debt; actions?: DebtActions } | null;
  onBack: () => void;
}) {
  const language = useLanguage();
  const copy = useCopy(DEBTS_COPY);
  const page = useCopy(DEBTS_PAGE);
  const actionCopy = useCopy(ACTION_COPY);
  const title = debt?.name ?? copy.title;
  const ready = Boolean(writing?.actions && writing.debt);
  const act = (run: (actions: DebtActions, debt: Debt) => void) => () => {
    if (writing?.actions && writing.debt) run(writing.actions, writing.debt);
  };

  if (phone) {
    return (
      <header className="flex items-center gap-3">
        <Button
          variant="secondary"
          size="icon-lg"
          aria-label={copy.back}
          onClick={onBack}
          className="[&_svg]:size-[17px]"
        >
          <ChevronLeft aria-hidden="true" strokeWidth={2.2} />
        </Button>
        <h1 className="min-w-0 flex-1 text-center text-[17px] leading-6 font-bold break-words text-text">
          {title}
        </h1>
        {writing ? (
          <Button
            variant="secondary"
            size="icon-lg"
            aria-label={actionCopy.edit}
            disabled={!ready}
            onClick={act((actions, each) => actions.edit(each))}
            className="[&_svg]:size-[17px]"
          >
            <Pencil aria-hidden="true" strokeWidth={2} />
          </Button>
        ) : (
          // Keeps the title in the middle.
          <span className="size-11 flex-none" />
        )}
      </header>
    );
  }

  // A paid debt has nothing left to pay.
  const owing = debt === undefined || debt.owed > 0n;
  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="flex min-w-0 flex-col gap-1">
        <div className="flex min-w-0 items-center gap-1.5 text-small leading-[19px] text-text-muted">
          <Link
            to={DEBTS_PATH}
            className="flex-none rounded-badge outline-hidden hover:text-text focus-visible:shadow-halo-button"
          >
            {copy.title}
          </Link>
          <ChevronRight aria-hidden="true" className="size-3.5 flex-none" />
          <span className="truncate font-semibold text-text-2">{title}</span>
        </div>
        <h1 className="text-h1 break-words text-text">{title}</h1>
        <p className="min-h-5 text-body text-text-muted">
          {debt && strategy ? kindLine(debt, strategy, language) : ''}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {writing ? (
          <>
            <Button
              variant="secondary"
              aria-label={actionCopy.edit}
              disabled={!ready}
              onClick={act((actions, each) => actions.edit(each))}
            >
              <Pencil aria-hidden="true" className="size-4" strokeWidth={2.2} />
              {page.edit}
            </Button>
            {owing ? (
              <Button
                disabled={!ready || writing.actions?.busy}
                onClick={act((actions, each) => actions.pay(each))}
              >
                <Check
                  aria-hidden="true"
                  className="size-4"
                  strokeWidth={2.4}
                />
                {actionCopy.pay}
              </Button>
            ) : null}
          </>
        ) : null}
      </div>
    </header>
  );
}

function rowsOf(debt: Debt, language: Language): [string, string][] {
  const copy = DEBTS_COPY[language];
  const next = nextRowOf(debt);
  const rows: [string, string][] = [
    [copy.detailMin, debt.minPayment === null ? '—' : money(debt.minPayment)],
    [
      copy.detailDue,
      next
        ? fullDateText(next.dueOn)
        : debt.dueDay === null
          ? copy.flexible
          : everyMonth(debt.dueDay, language),
    ],
  ];
  if (debt.statementDay !== null) {
    rows.push([
      // A Trả sau's statement day is its bill day (ADR-077).
      debt.kind === 'pay_later' ? copy.detailBillDay : copy.detailStatement,
      everyMonth(debt.statementDay, language),
    ]);
  }
  if (debt.lender !== null) {
    rows.push([copy.detailLender, debt.lender]);
  }
  rows.push([
    copy.detailLast,
    debt.lastPayment
      ? `${money(debt.lastPayment.amount)} · ${dayText(debt.lastPayment.date)}`
      : copy.noPayment,
  ]);
  return rows;
}

function Detail({
  debt,
  strategy,
  today,
  phone,
  actions,
}: {
  debt: Debt;
  strategy: DebtStrategy;
  today: string;
  phone: boolean;
  actions?: DebtActions;
}) {
  const language = useLanguage();
  const copy = useCopy(DEBTS_COPY);
  const actionCopy = useCopy(ACTION_COPY);
  const priority = priorityOf(debt, strategy, language);
  // The boards of a phone leave the payment note out; its button stays.
  const due =
    !phone &&
    debt.rank !== null &&
    debt.nextDueOn !== null &&
    !debt.paidThisCycle;
  const beside = due || priority !== null;

  return (
    <>
      <div
        className={
          beside
            ? 'grid grid-cols-1 items-start gap-3 md:gap-4 lg:grid-cols-[380px_minmax(0,1fr)]'
            : 'grid grid-cols-1 gap-3 md:gap-4'
        }
      >
        <div className="flex min-w-0 flex-col gap-3 md:gap-4">
          <Card padding="none" className="flex flex-col p-5.5">
            <div className="flex items-center gap-3.5">
              <DebtTile debt={debt} size="summary" />
              <div className="flex min-w-0 flex-col gap-0.5">
                <h2 className="text-small leading-[19px] text-text-muted">
                  {debt.rank === null ? copy.paidOff : copy.owedHeading}
                </h2>
                <AmountText
                  amount={debt.owed}
                  size={30}
                  className="text-[28px] leading-10 break-all"
                />
              </div>
            </div>
            <DebtBar debt={debt} className="mt-4 h-2" />
            <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3">
              <span className="text-caption leading-[17px] font-medium text-text-muted">
                {detailUsedLine(debt, language)}
              </span>
              <Rate debt={debt} />
            </div>
          </Card>
          <Card padding="none" className="px-5 py-1">
            <dl>
              {rowsOf(debt, language).map(([label, value]) => (
                <div
                  key={label}
                  className="flex min-h-12 items-center justify-between gap-3 border-t border-border first:border-t-0"
                >
                  <dt className="text-small leading-[19px] text-text-muted">
                    {label}
                  </dt>
                  <dd className="min-w-0 text-right text-body font-semibold break-words text-text">
                    {value}
                  </dd>
                </div>
              ))}
            </dl>
          </Card>
          <ScheduleCard debt={debt} today={today} actions={actions} />
        </div>
        {beside ? (
          <div className="flex min-w-0 flex-col gap-3 md:gap-4">
            {due ? (
              <DueNote
                debt={debt}
                title={dueHeading(debt, today, language)}
                actions={actions}
                overdue={dueIsOverdue(debt, today)}
              />
            ) : null}
            {priority ? (
              <Callout tone="primary" title={priority.title}>
                {priority.text ? (
                  <p className="text-small leading-[19px] text-text-2">
                    {priority.text}
                  </p>
                ) : null}
              </Callout>
            ) : null}
          </div>
        ) : null}
      </div>
      {phone && actions && debt.owed > 0n ? (
        <Button
          size="lg"
          disabled={actions.busy}
          onClick={() => actions.pay(debt)}
          className="w-full"
        >
          <Check aria-hidden="true" className="size-4" strokeWidth={2.4} />
          {actionCopy.pay}
        </Button>
      ) : null}
    </>
  );
}
