/** The blocks of the S06 list: S-Debts-Desktop and S-Debts-Mobile 01. */
import type { Debt, DebtsView, DebtStrategy } from '@fintrack/shared';
import { AmountText, Button, cn } from '@fintrack/ui';
import { Link } from '@tanstack/react-router';
import { ChevronRight } from 'lucide-react';
import { Fragment } from 'react';
import { money, monthText } from '../goals/copy.js';
import {
  aprPerYear,
  aprText,
  DEBTS_COPY,
  dueText,
  dueTitle,
  extraNote,
  forecastBadge,
  listTitle,
  minAndDue,
  orderChip,
  owingOf,
  paidThisMonthText,
  phoneLine,
  phoneSaving,
  savingLine,
  sourceLine,
  STRATEGIES,
  STRATEGY_KEYS,
  totalHeading,
  usedLine,
} from './copy.js';
import { NOTIFICATION_SETTINGS_PATH } from '../notifications/path.js';
import { ACTION_COPY } from './form-copy.js';
import { DEBT_DETAIL_PATH } from './path.js';
import type { DebtActions } from './use-debt-actions.js';
import { DEBT_LOOKS, DebtBar, ProjectionChart } from './visuals.js';

const chosenOf = (view: DebtsView) => view.strategies[view.plan.strategy];

/** The line that stands for the chart when there is nothing to project. */
function forecastText(view: DebtsView): string | null {
  if (owingOf(view.debts).length === 0) return DEBTS_COPY.nothingOwed;
  return chosenOf(view).debtFreeMonth === null ? DEBTS_COPY.neverEnds : null;
}

export function TotalHero({ view, today }: { view: DebtsView; today: string }) {
  const badge = paidThisMonthText(view.totals.paidThisMonth);
  const interest = chosenOf(view).totalInterest;
  const text = forecastText(view);
  const forecast = forecastBadge(view, today);
  return (
    <section className="col-span-8 flex gap-8 rounded-xl bg-card p-7">
      <div className="flex w-[300px] shrink-0 flex-col gap-1.5">
        <h2 className="text-body-sm font-semibold text-ink-500">
          {totalHeading(owingOf(view.debts).length)}
        </h2>
        <span className="truncate">
          <AmountText amount={view.totals.owed} size={40} />
        </span>
        {badge ? (
          <span className="inline-flex min-h-7 items-center self-start rounded-full bg-success-bg px-3 text-small font-bold text-success-fg">
            {badge}
          </span>
        ) : null}
        <dl className="mt-auto flex flex-col gap-2 pt-4 text-body-sm">
          <div className="flex justify-between gap-3">
            <dt className="text-ink-500">{DEBTS_COPY.minPerMonth}</dt>
            <dd className="truncate font-semibold">
              {money(view.totals.minPayment)}
            </dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-ink-500">{DEBTS_COPY.interestLeft}</dt>
            <dd className="truncate font-semibold text-danger-fg">
              {interest === null ? '—' : money(interest)}
            </dd>
          </div>
        </dl>
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-body-sm font-semibold">{DEBTS_COPY.forecast}</h2>
          {forecast && !text ? (
            <span className="inline-flex h-7 items-center rounded-full bg-tint-blue-bg px-3 text-small font-bold whitespace-nowrap text-tint-blue-fg">
              {forecast}
            </span>
          ) : null}
        </div>
        {text ? (
          <p className="my-auto text-body-sm text-ink-600">{text}</p>
        ) : (
          <ProjectionChart projection={view.projection} size="desktop" />
        )}
      </div>
    </section>
  );
}

export function PhoneTotal({ view }: { view: DebtsView }) {
  const text = forecastText(view);
  const { debtFreeMonth } = chosenOf(view);
  return (
    <section className="flex flex-col gap-2.5 rounded-xl bg-card p-5">
      <h2 className="text-body-sm font-semibold text-ink-500">
        {DEBTS_COPY.totalOwed}
      </h2>
      <span className="truncate">
        <AmountText amount={view.totals.owed} size={36} />
      </span>
      {text ? (
        <p className="text-small text-ink-600">{text}</p>
      ) : (
        <ProjectionChart projection={view.projection} size="phone" />
      )}
      <p className="flex justify-between gap-3 text-small">
        <span className="text-ink-500">{DEBTS_COPY.debtFreeRow}</span>
        <span className="font-semibold">
          {debtFreeMonth === null
            ? DEBTS_COPY.notYet
            : monthText(debtFreeMonth)}
        </span>
      </p>
    </section>
  );
}

/** The debt whose due date comes next. */
export function DueCard({
  debt,
  actions,
}: {
  debt: Debt;
  /** The owner's; a member has none. */
  actions?: DebtActions;
}) {
  const { Icon } = DEBT_LOOKS[debt.icon];
  return (
    <section className="flex flex-1 items-start gap-3.5 rounded-xl bg-warning-bg p-5">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-card text-warning-fg">
        <Icon aria-hidden="true" className="size-4.5" strokeWidth={2} />
      </span>
      <div className="flex min-w-0 flex-col gap-1">
        <h2 className="text-legacy-body font-semibold">{dueTitle(debt)}</h2>
        <p className="text-body-sm text-ink-700">{dueText(debt)}</p>
        <div className="flex flex-wrap gap-2 pt-2">
          {actions ? (
            <Button
              disabled={actions.busy}
              onClick={() => actions.pay(debt)}
              className="h-9 bg-warning-fg px-3.5 text-small font-bold text-card not-disabled:hover:bg-warning-fg"
            >
              {ACTION_COPY.pay}
            </Button>
          ) : null}
          {/* Reminders are each member's own, so a member has it too. */}
          <Link
            to={NOTIFICATION_SETTINGS_PATH}
            className="inline-flex h-9 items-center rounded-full bg-card px-3.5 text-small font-bold text-ink-900 outline-hidden hover:bg-ink-100 focus-visible:shadow-button-ring"
          >
            {DEBTS_COPY.remindMe}
          </Link>
        </div>
      </div>
    </section>
  );
}

/**
 * A button whose target covers the whole card around it, which is `relative`,
 * and that takes the card's corners, which a pseudo-element does not inherit.
 */
function CardButton({
  label,
  className,
  disabled,
  onClick,
  children,
}: {
  label: string;
  className: string;
  disabled: boolean;
  onClick: () => void;
  children: string;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'cursor-pointer text-left outline-hidden after:absolute after:inset-0 focus-visible:after:shadow-button-ring disabled:cursor-default',
        className,
      )}
    >
      {children}
    </button>
  );
}

export function ExtraCard({
  view,
  actions,
}: {
  view: DebtsView;
  actions?: DebtActions;
}) {
  return (
    <section className="relative flex flex-1 flex-col justify-center gap-1 rounded-lg bg-card px-[22px] py-5">
      <h2 className="text-body-sm font-semibold text-ink-500">
        {actions ? (
          <CardButton
            label={ACTION_COPY.extra}
            disabled={actions.busy}
            onClick={actions.editExtra}
            className="after:rounded-lg"
          >
            {DEBTS_COPY.extraTitle}
          </CardButton>
        ) : (
          DEBTS_COPY.extraTitle
        )}
      </h2>
      <span className="truncate">
        <AmountText amount={view.plan.extraAmount} size={30} />
      </span>
      <p className="text-small font-semibold text-ink-500">{extraNote(view)}</p>
    </section>
  );
}

function StrategyCard({
  view,
  strategy,
  actions,
}: {
  view: DebtsView;
  strategy: DebtStrategy;
  actions?: DebtActions;
}) {
  const words = STRATEGIES[strategy];
  const result = view.strategies[strategy];
  const chosen = view.plan.strategy === strategy;
  const byId = new Map(view.debts.map((debt) => [debt.id, debt]));
  const order = result.order.flatMap((each) => byId.get(each) ?? []);
  return (
    <li
      aria-current={chosen ? 'true' : undefined}
      className={cn(
        'relative flex min-w-0 flex-1 flex-col gap-3 rounded-lg p-5',
        chosen ? 'bg-brand-50 inset-ring-2 inset-ring-brand-600' : 'bg-ink-50',
      )}
    >
      <div className="flex items-center gap-2.5">
        <span
          aria-hidden="true"
          className={cn(
            'size-[22px] shrink-0 rounded-full',
            chosen
              ? 'border-[7px] border-brand-600'
              : 'border-2 border-ink-300',
          )}
        />
        <h3 className="min-w-0 flex-1 text-[16px] font-semibold">
          {actions && !chosen ? (
            <CardButton
              label={ACTION_COPY.choose(strategy)}
              disabled={actions.busy}
              onClick={() => actions.choose(strategy)}
              className="after:rounded-lg"
            >
              {words.title}
            </CardButton>
          ) : (
            words.title
          )}
        </h3>
        {chosen ? (
          <span className="inline-flex h-6 shrink-0 items-center rounded-full bg-brand-600 px-3 text-caption font-bold text-card">
            {DEBTS_COPY.inUse}
          </span>
        ) : null}
      </div>
      <p className="text-small text-ink-600">{words.description}</p>
      <dl className="flex gap-6">
        <div className="flex flex-col">
          <dt className="text-caption font-medium text-ink-500">
            {DEBTS_COPY.debtFree}
          </dt>
          <dd className="text-[18px] font-semibold">
            {result.debtFreeMonth === null
              ? '—'
              : monthText(result.debtFreeMonth)}
          </dd>
        </div>
        <div className="flex min-w-0 flex-col">
          <dt className="text-caption font-medium text-ink-500">
            {DEBTS_COPY.totalInterest}
          </dt>
          <dd className="truncate text-[18px] font-semibold">
            {result.totalInterest === null ? '—' : money(result.totalInterest)}
          </dd>
        </div>
      </dl>
      <ol
        aria-label={`${DEBTS_COPY.orderLabel} theo ${words.name}`}
        className="flex flex-wrap items-center gap-1.5 text-caption"
      >
        {order.map((debt, index) => (
          <Fragment key={debt.id}>
            {index > 0 ? (
              <li aria-hidden="true" className="text-ink-500">
                →
              </li>
            ) : null}
            <li className="inline-flex min-h-[26px] items-center rounded-full bg-card px-2.5">
              {orderChip(debt, strategy)}
            </li>
          </Fragment>
        ))}
      </ol>
    </li>
  );
}

export function StrategyCompare({
  view,
  actions,
}: {
  view: DebtsView;
  actions?: DebtActions;
}) {
  const line = savingLine(view);
  return (
    <section className="col-span-12 flex flex-col gap-[18px] rounded-xl bg-card p-7">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-h3 font-bold tracking-[-0.02em]">
          {DEBTS_COPY.strategyTitle}
        </h2>
        {line ? (
          <p className="text-body-sm font-semibold text-success-fg">{line}</p>
        ) : null}
      </div>
      <ul className="flex gap-4">
        {STRATEGY_KEYS.map((strategy) => (
          <StrategyCard
            key={strategy}
            view={view}
            strategy={strategy}
            actions={actions}
          />
        ))}
      </ul>
    </section>
  );
}

/** The phone's control of the chosen strategy and of the extra amount. */
export function PhoneStrategy({
  view,
  actions,
}: {
  view: DebtsView;
  actions?: DebtActions;
}) {
  const { lead, compare } = phoneSaving(view);
  return (
    <section className="flex flex-col gap-2 rounded-lg bg-card px-4 py-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-body-sm font-semibold">{DEBTS_COPY.strategy}</h2>
        <div
          role="group"
          aria-label={DEBTS_COPY.strategy}
          className="inline-flex gap-1 rounded-full bg-ink-100 p-1"
        >
          {STRATEGY_KEYS.map((strategy) => (
            <button
              key={strategy}
              type="button"
              // A member sees the chosen one, and cannot change it.
              disabled={!actions || actions.busy}
              onClick={() => actions?.choose(strategy)}
              aria-pressed={view.plan.strategy === strategy}
              className={cn(
                'h-11 cursor-pointer rounded-full px-4 text-body-sm font-semibold whitespace-nowrap outline-hidden focus-visible:shadow-button-ring disabled:cursor-default',
                view.plan.strategy === strategy
                  ? 'bg-ink-900 text-card'
                  : 'text-ink-600',
              )}
            >
              {STRATEGIES[strategy].name}
            </button>
          ))}
        </div>
      </div>
      <p className="text-small text-ink-700">
        {lead}
        {compare ? (
          <>
            {` ${compare.before} `}
            <strong className="font-semibold text-success-fg">
              {compare.amount}
            </strong>
            {` ${compare.after}`}
          </>
        ) : null}
      </p>
      {actions ? (
        <button
          type="button"
          disabled={actions.busy}
          onClick={actions.editExtra}
          className="flex min-h-11 cursor-pointer items-center justify-between gap-2 border-t-2 border-ink-100 pt-2 text-left text-body-sm font-semibold outline-hidden focus-visible:shadow-button-ring disabled:cursor-default"
        >
          {ACTION_COPY.extraRow(view.plan.extraAmount)}
          <ChevronRight
            aria-hidden="true"
            className="size-4 shrink-0 text-ink-500"
            strokeWidth={2.4}
          />
        </button>
      ) : null}
    </section>
  );
}

/**
 * The debt's name, as a link whose target covers the whole row, so a tap
 * anywhere opens the debt.
 */
function DebtLink({ debt }: { debt: Debt }) {
  return (
    <Link
      to={DEBT_DETAIL_PATH}
      params={{ debtId: debt.id }}
      className="outline-hidden after:absolute after:inset-0 after:rounded-md focus-visible:after:shadow-button-ring"
    >
      {debt.name}
    </Link>
  );
}

function DebtIconCircle({ debt, small }: { debt: Debt; small?: boolean }) {
  const look = DEBT_LOOKS[debt.icon];
  return (
    <span
      className={cn(
        'flex shrink-0 items-center justify-center rounded-full',
        small ? 'size-10' : 'size-11',
        look.bg,
        look.fg,
      )}
    >
      <look.Icon
        aria-hidden="true"
        className={small ? 'size-4.5' : 'size-5'}
        strokeWidth={2}
      />
    </span>
  );
}

function Tag({ children }: { children: string }) {
  return (
    <span className="inline-flex h-5 shrink-0 items-center rounded-full bg-tint-blue-bg px-[7px] text-[11px] font-semibold whitespace-nowrap text-tint-blue-fg">
      {children}
    </span>
  );
}

function DebtTableRow({
  debt,
  strategy,
  costliest,
}: {
  debt: Debt;
  strategy: DebtStrategy;
  /** The highest rate among the debts that owe something. */
  costliest: number;
}) {
  const paid = debt.rank === null;
  const stressed = !paid && debt.aprBps > 0 && debt.aprBps === costliest;
  return (
    <li className="relative grid grid-cols-[32px_minmax(0,1fr)_110px_180px_140px_minmax(120px,auto)] items-center gap-4 border-b-2 border-ink-100 py-4 last:border-b-0">
      {paid ? (
        <span />
      ) : (
        <span
          className={cn(
            'flex size-7 items-center justify-center rounded-full text-small font-semibold',
            debt.rank === 1
              ? 'bg-brand-600 text-card'
              : 'bg-ink-100 text-ink-600',
          )}
        >
          {debt.rank}
        </span>
      )}
      <div className="flex min-w-0 items-center gap-3">
        <DebtIconCircle debt={debt} />
        <div className="flex min-w-0 flex-col gap-0.5">
          <h3 className="truncate text-legacy-body font-semibold">
            <DebtLink debt={debt} />
          </h3>
          <p className="flex items-center gap-1.5 text-small text-ink-500">
            {debt.rank === 1 ? <Tag>{STRATEGIES[strategy].topTag}</Tag> : null}
            <span className="truncate">{sourceLine(debt)}</span>
          </p>
        </div>
      </div>
      <span
        className={cn(
          'inline-flex h-6 items-center justify-self-start rounded-full px-3 text-caption font-bold whitespace-nowrap',
          stressed ? 'bg-danger-bg text-danger-fg' : 'bg-ink-100 text-ink-600',
        )}
      >
        {debt.aprBps > 0 ? aprPerYear(debt.aprBps) : aprText(0)}
      </span>
      <div className="flex flex-col gap-1.5">
        <span className="text-caption font-medium text-ink-500">
          {usedLine(debt)}
        </span>
        <DebtBar debt={debt} />
      </div>
      <div className="flex min-w-0 flex-col">
        {paid ? (
          <span className="text-body-sm font-semibold text-success-fg">
            {DEBTS_COPY.paidOff}
          </span>
        ) : (
          <>
            <span className="text-caption font-medium text-ink-500">
              {DEBTS_COPY.minAndDue}
            </span>
            <span className="truncate text-body-sm font-semibold">
              {minAndDue(debt)}
            </span>
          </>
        )}
      </div>
      <span className="text-right">
        <AmountText amount={debt.owed} size={18} />
      </span>
    </li>
  );
}

export function DebtTable({ view }: { view: DebtsView }) {
  const { strategy } = view.plan;
  const costliest = Math.max(
    0,
    ...owingOf(view.debts).map((debt) => debt.aprBps),
  );
  return (
    <section className="col-span-12 flex flex-col gap-1 rounded-xl bg-card p-7">
      <h2 className="text-h3 font-bold tracking-[-0.02em]">
        {listTitle(strategy)}
      </h2>
      <ul aria-label={DEBTS_COPY.listLabel}>
        {view.debts.map((debt) => (
          <DebtTableRow
            key={debt.id}
            debt={debt}
            strategy={strategy}
            costliest={costliest}
          />
        ))}
      </ul>
    </section>
  );
}

/** The phone's rows, in the order of the chosen strategy. */
export function PhoneDebts({ view }: { view: DebtsView }) {
  return (
    <ul
      aria-label={DEBTS_COPY.listLabel}
      className="rounded-xl bg-card px-4 py-0.5"
    >
      {view.debts.map((debt) => (
        <li
          key={debt.id}
          className="relative flex flex-col gap-2 border-b-2 border-ink-100 py-3.5 last:border-b-0"
        >
          <div className="flex items-center gap-3">
            <DebtIconCircle debt={debt} small />
            <div className="flex min-w-0 flex-1 flex-col">
              <h3 className="truncate text-legacy-body font-semibold">
                <DebtLink debt={debt} />
              </h3>
              {/* Beside the tag, the due date takes a second line. */}
              <p className="flex flex-wrap items-center gap-x-1.5 text-caption font-medium text-ink-500">
                {debt.rank === 1 ? <Tag>Ưu tiên #1</Tag> : null}
                <span>{phoneLine(debt)}</span>
              </p>
            </div>
            <AmountText amount={debt.owed} size={15} />
          </div>
          <DebtBar debt={debt} />
        </li>
      ))}
    </ul>
  );
}
