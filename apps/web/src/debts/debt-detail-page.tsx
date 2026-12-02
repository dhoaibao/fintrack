/** One debt, as S-Debts-Mobile 02 draws it, on both layouts (ADR-037). */
import type { Debt, DebtStrategy } from '@fintrack/shared';
import { AmountText, Button, Card, cn } from '@fintrack/ui';
import { useNavigate, useParams } from '@tanstack/react-router';
import { Check, ChevronLeft, Pencil, TrendingUp } from 'lucide-react';
import { money } from '../goals/copy.js';
import {
  aprPerYear,
  dayText,
  DEBTS_COPY,
  detailHeading,
  detailUsedLine,
  priorityOf,
} from './copy.js';
import { ACTION_COPY } from './form-copy.js';
import { DEBTS_PATH } from './path.js';
import { LoadError, Loading } from './states.js';
import { useDebtActions } from './use-debt-actions.js';
import { useDebtsScreen } from './use-debts-screen.js';
import { DEBT_LOOKS, DebtBar } from './visuals.js';

export function DebtDetailPage() {
  const screen = useDebtsScreen();
  const navigate = useNavigate();
  const { debtId } = useParams({ strict: false }) as { debtId?: string };
  const { view } = screen;
  const debt = view?.debts.find((each) => each.id === debtId);
  const toList = () => void navigate({ to: DEBTS_PATH });
  const { actions, overlay } = useDebtActions(screen);
  const owner = screen.isOwner && debt ? actions : undefined;

  return (
    <section className="mx-auto flex w-full max-w-[560px] flex-col gap-3.5">
      <header className="flex items-center gap-2.5 pt-2 pb-1">
        <Button
          variant="secondary"
          size="icon-sm"
          aria-label={DEBTS_COPY.back}
          onClick={toList}
          className="size-11 bg-card"
        >
          <ChevronLeft aria-hidden="true" strokeWidth={2.4} />
        </Button>
        <h1 className="min-w-0 flex-1 truncate text-[17px] font-bold lg:text-legacy-h2">
          {debt?.name ?? DEBTS_COPY.title}
        </h1>
        {owner ? (
          // The artboard draws a pencil here (S-Debts-Mobile 02).
          <Button
            variant="secondary"
            size="icon-sm"
            aria-label={ACTION_COPY.edit}
            onClick={() => owner.edit(debt!)}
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
      ) : debt ? (
        <>
          <Detail debt={debt} strategy={view.plan.strategy} />
          {owner && debt.owed > 0n ? (
            <Button
              size="lg"
              disabled={owner.busy}
              onClick={() => owner.pay(debt)}
              className="h-14 w-full font-bold"
            >
              <Check
                aria-hidden="true"
                className="size-4.5"
                strokeWidth={2.6}
              />
              {ACTION_COPY.pay}
            </Button>
          ) : null}
        </>
      ) : (
        <Card className="flex flex-col items-center gap-3 p-6 text-center">
          <p className="text-legacy-body font-semibold">
            {DEBTS_COPY.notFound}
          </p>
          <Button variant="secondary" onClick={toList} className="h-11">
            {DEBTS_COPY.backToList}
          </Button>
        </Card>
      )}
      {overlay}
    </section>
  );
}

const everyMonth = (day: number) => `ngày ${day} hằng tháng`;

function rowsOf(debt: Debt): [string, string][] {
  const rows: [string, string][] = [
    [
      DEBTS_COPY.detailMin,
      debt.minPayment === null ? '—' : money(debt.minPayment),
    ],
    [
      DEBTS_COPY.detailDue,
      debt.dueDay === null ? DEBTS_COPY.flexible : everyMonth(debt.dueDay),
    ],
  ];
  if (debt.statementDay !== null) {
    rows.push([DEBTS_COPY.detailStatement, everyMonth(debt.statementDay)]);
  }
  if (debt.lender !== null) {
    rows.push([DEBTS_COPY.detailLender, debt.lender]);
  }
  rows.push([
    DEBTS_COPY.detailLast,
    debt.lastPayment
      ? `${money(debt.lastPayment.amount)} · ${dayText(debt.lastPayment.date)}`
      : DEBTS_COPY.noPayment,
  ]);
  return rows;
}

function Detail({ debt, strategy }: { debt: Debt; strategy: DebtStrategy }) {
  const look = DEBT_LOOKS[debt.icon];
  const priority = priorityOf(debt, strategy);
  return (
    <>
      <section
        className={cn('flex flex-col gap-2.5 rounded-xl p-5', look.bg, look.fg)}
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-body-sm font-semibold">{detailHeading(debt)}</h2>
          <span className="inline-flex h-[26px] shrink-0 items-center rounded-full bg-card px-3 text-caption font-bold whitespace-nowrap text-danger-fg">
            {aprPerYear(debt.aprBps)}
          </span>
        </div>
        <span className="truncate text-ink-900">
          <AmountText amount={debt.owed} size={36} />
        </span>
        <DebtBar debt={debt} className="h-2.5" trackClassName="bg-card" />
        <p className="text-small font-semibold">{detailUsedLine(debt)}</p>
      </section>
      {priority ? (
        <section className="flex items-start gap-3 rounded-lg bg-tint-blue-bg p-4">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-card text-brand-600">
            <TrendingUp aria-hidden="true" className="size-4" strokeWidth={2} />
          </span>
          <div className="flex min-w-0 flex-col gap-0.5">
            <h2 className="text-body-sm font-semibold">{priority.title}</h2>
            {priority.text ? (
              <p className="text-small text-ink-700">{priority.text}</p>
            ) : null}
          </div>
        </section>
      ) : null}
      <dl className="rounded-xl bg-card px-4">
        {rowsOf(debt).map(([label, value]) => (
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
