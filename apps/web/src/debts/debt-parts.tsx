/** The blocks of S06, as its boards draw them (ADR-053). */
import type { Debt, DebtsView, DebtStrategy, Language } from '@fintrack/shared';
import {
  AmountText,
  Button,
  Card,
  cn,
  useCopy,
  useLanguage,
} from '@fintrack/ui';
import { Link } from '@tanstack/react-router';
import { ChevronRight, CircleAlert, TrendingUp } from 'lucide-react';
import type { ReactNode } from 'react';
import { money } from '../goals/copy.js';
import { NOTIFICATION_SETTINGS_PATH } from '../notifications/path.js';
import {
  aprPerYear,
  aprText,
  debtFreeText,
  DEBTS_COPY,
  DEBTS_PAGE,
  dueIsOverdue,
  dueText,
  extraShort,
  listLine,
  minAndDue,
  namedDueHeading,
  orderChip,
  overdueTextOf,
  owingOf,
  paidThisMonthText,
  phoneSaving,
  rowLine,
  savingLine,
  sourceLine,
  STRATEGIES,
  STRATEGY_KEYS,
  totalHeading,
  usedLine,
} from './copy.js';
import { ACTION_COPY } from './form-copy.js';
import { DEBT_DETAIL_PATH } from './path.js';
import type { DebtActions } from './use-debt-actions.js';
import { DEBT_LOOKS, DebtBar, ProjectionChart } from './visuals.js';

const chosenOf = (view: DebtsView) => view.strategies[view.plan.strategy];

/** A line of a debt that ends on its next row, with "Quá hạn dd/mm" in danger. */
function WithOverdue({
  text,
  debt,
  today,
}: {
  text: string;
  debt: Debt;
  today: string;
}) {
  const language = useLanguage();
  const overdue = overdueTextOf(debt, today, language);
  if (!overdue || !text.endsWith(overdue)) return text;
  return (
    <>
      {text.slice(0, -overdue.length)}
      <span className="text-danger">{overdue}</span>
    </>
  );
}

/** The line that stands for the chart when there is nothing to project. */
function forecastText(view: DebtsView, language: Language): string | null {
  const copy = DEBTS_COPY[language];
  if (owingOf(view.debts).length === 0) return copy.nothingOwed;
  return chosenOf(view).debtFreeMonth === null ? copy.neverEnds : null;
}

const FOCUS = 'outline-hidden focus-visible:shadow-halo-button';

/**
 * The debt's name, as a link whose target covers the row or tile around it,
 * which is `relative`.
 */
function DebtLink({ debt, className }: { debt: Debt; className: string }) {
  return (
    <Link
      to={DEBT_DETAIL_PATH}
      params={{ debtId: debt.id }}
      className={cn(
        'outline-hidden after:absolute after:inset-0 focus-visible:after:shadow-halo-button',
        className,
      )}
    >
      {debt.name}
    </Link>
  );
}

export function DebtTile({
  debt,
  size = 'row',
}: {
  debt: Debt;
  size?: 'row' | 'summary';
}) {
  const look = DEBT_LOOKS[debt.icon];
  return (
    <span
      aria-hidden="true"
      className={cn(
        'flex flex-none items-center justify-center',
        size === 'row' ? 'size-9 rounded-icon' : 'size-12 rounded-notice',
        look.bg,
        look.fg,
      )}
    >
      <look.Icon
        className={size === 'row' ? 'size-[17px]' : 'size-5.5'}
        strokeWidth={2}
      />
    </span>
  );
}

export function TotalCard({
  view,
  phone,
  today,
}: {
  view: DebtsView;
  phone: boolean;
  today: string;
}) {
  const language = useLanguage();
  const copy = useCopy(DEBTS_COPY);
  const owing = owingOf(view.debts);
  const paid = paidThisMonthText(view.totals.paidThisMonth, language);
  const { debtFreeMonth, totalInterest } = chosenOf(view);
  const text = forecastText(view, language);
  return (
    <Card className="flex min-w-0 flex-col max-md:p-4">
      <h2 className="text-small leading-[19px] text-text-muted">
        {totalHeading(owing.length, language)}
      </h2>
      <AmountText
        amount={view.totals.owed}
        size={30}
        className="mt-1.5 leading-11 break-all max-md:text-h1"
      />
      <div className="mt-2 flex flex-wrap items-center gap-2">
        {paid ? (
          <span className="inline-flex h-5.5 items-center rounded-badge bg-success-soft px-2 text-caption font-semibold whitespace-nowrap text-success">
            {paid}
          </span>
        ) : null}
        <span className="text-caption leading-[17px] text-text-2">
          {copy.debtFreeRow} {debtFreeText(debtFreeMonth, language)}
        </span>
      </div>
      {!phone && owing.length > 0 ? (
        <ul className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-3">
          {owing.map((debt) => (
            <li
              key={debt.id}
              className="relative flex min-w-0 flex-col gap-1 rounded-[12px] bg-surface-2 px-3.5 py-3"
            >
              <h3 className="flex items-start gap-1.5 text-caption font-semibold text-text-2">
                <span
                  aria-hidden="true"
                  className={cn(
                    'mt-1 size-2 flex-none rounded-[2px]',
                    DEBT_LOOKS[debt.icon].bar,
                  )}
                />
                <DebtLink
                  debt={debt}
                  className="min-w-0 break-words after:rounded-[12px]"
                />
              </h3>
              <AmountText
                amount={debt.owed}
                size={15}
                className="leading-[21px] break-all"
              />
              <p className="text-[11px] leading-[14px] font-medium text-text-muted">
                <WithOverdue
                  text={rowLine(debt, today, language)}
                  debt={debt}
                  today={today}
                />
              </p>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="mt-auto pt-3.5">
        {text ? (
          <p className="text-small text-text-2">{text}</p>
        ) : (
          <ProjectionChart
            projection={view.projection}
            size={phone ? 'phone' : 'desktop'}
          />
        )}
      </div>
      <dl className="mt-3 flex flex-wrap justify-between gap-x-4 gap-y-1 text-caption font-medium text-text-muted">
        <div className="flex gap-1">
          <dt>{copy.minPerMonth}</dt>
          <dd className="font-semibold text-text tabular-nums">
            {money(view.totals.minPayment)}
          </dd>
        </div>
        <div className="flex gap-1">
          <dt>{copy.interestLeft}</dt>
          <dd className="font-semibold text-text tabular-nums">
            {totalInterest === null ? '—' : money(totalInterest)}
          </dd>
        </div>
      </dl>
    </Card>
  );
}

/** A note on its own ground, with a small icon before it. */
export function Callout({
  tone,
  title,
  children,
}: {
  tone: 'warning' | 'primary';
  title: string;
  children?: ReactNode;
}) {
  const Icon = tone === 'warning' ? CircleAlert : TrendingUp;
  return (
    <div
      className={cn(
        'flex items-start gap-3 rounded-notice border px-4 py-3.5',
        tone === 'warning'
          ? 'border-warning/30 bg-warning-soft'
          : 'border-primary/30 bg-primary-soft',
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          'flex size-7.5 flex-none items-center justify-center rounded-icon-sm bg-surface',
          tone === 'warning' ? 'text-warning' : 'text-primary',
        )}
      >
        <Icon className="size-4" strokeWidth={2} />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <h2 className="text-body font-semibold break-words text-text">
          {title}
        </h2>
        {children}
      </div>
    </div>
  );
}

/** The payment that comes next, with the ways to act on it. */
export function DueNote({
  debt,
  title,
  actions,
  overdue = false,
}: {
  debt: Debt;
  title: string;
  /** The owner's; a member has none. */
  actions?: DebtActions;
  /** The next row of its schedule is past. */
  overdue?: boolean;
}) {
  const language = useLanguage();
  const copy = useCopy(DEBTS_COPY);
  const actionCopy = useCopy(ACTION_COPY);
  return (
    <Callout tone="warning" title={title}>
      <p
        className={cn(
          'text-small leading-[19px]',
          overdue ? 'text-danger' : 'text-text-2',
        )}
      >
        {dueText(debt, language)}
      </p>
      <div className="mt-2.5 flex flex-wrap gap-2 max-md:*:h-11">
        {actions ? (
          <Button
            size="sm"
            disabled={actions.busy}
            onClick={() => actions.pay(debt)}
          >
            {actionCopy.pay}
          </Button>
        ) : null}
        {/* Reminders are each member's own, so a member has it too. */}
        <Link
          to={NOTIFICATION_SETTINGS_PATH}
          // The look of a secondary button; it leads to a screen.
          className={cn(
            'inline-flex h-8.5 items-center justify-center rounded-control border border-border bg-surface px-3.5 text-small font-semibold whitespace-nowrap text-text hover:bg-surface-2',
            FOCUS,
          )}
        >
          {copy.remindMe}
        </Link>
      </div>
    </Callout>
  );
}

export function DueBlock({
  debt,
  today,
  actions,
}: {
  debt: Debt;
  today: string;
  actions?: DebtActions;
}) {
  const language = useLanguage();
  return (
    <DueNote
      debt={debt}
      title={namedDueHeading(debt, today, language)}
      actions={actions}
      overdue={dueIsOverdue(debt, today)}
    />
  );
}

export function ExtraCard({
  view,
  actions,
}: {
  view: DebtsView;
  actions?: DebtActions;
}) {
  const language = useLanguage();
  const copy = useCopy(DEBTS_COPY);
  const page = useCopy(DEBTS_PAGE);
  const actionCopy = useCopy(ACTION_COPY);
  const note = extraShort(view, language);
  return (
    <Card padding="none" className="flex min-w-0 flex-col p-4.5">
      <h2 className="text-small leading-[19px] text-text-muted">
        {copy.extraTitle}
      </h2>
      <AmountText
        amount={view.plan.extraAmount}
        size={24}
        className="mt-1.5 text-amount break-all"
      />
      <p
        className={cn(
          'text-caption leading-[17px]',
          note.good ? 'text-success' : 'text-text-muted',
        )}
      >
        {note.text}
      </p>
      {actions ? (
        <div className="mt-3">
          <Button
            size="sm"
            variant="secondary"
            aria-label={actionCopy.extra}
            disabled={actions.busy}
            onClick={actions.editExtra}
          >
            {page.changeExtra}
          </Button>
        </div>
      ) : null}
    </Card>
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
  const language = useLanguage();
  const copy = useCopy(DEBTS_COPY);
  const page = useCopy(DEBTS_PAGE);
  const actionCopy = useCopy(ACTION_COPY);
  const words = useCopy(STRATEGIES)[strategy];
  const result = view.strategies[strategy];
  const chosen = view.plan.strategy === strategy;
  const byId = new Map(view.debts.map((debt) => [debt.id, debt]));
  const order = result.order.flatMap((each) => byId.get(each) ?? []);
  return (
    <li
      aria-current={chosen ? 'true' : undefined}
      className={cn(
        'relative flex min-w-0 flex-1 flex-col gap-3 rounded-notice p-4',
        chosen
          ? 'border-2 border-primary bg-primary-soft'
          : 'border border-border bg-surface',
      )}
    >
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
        <span
          aria-hidden="true"
          className={cn(
            'size-4.5 flex-none rounded-full bg-surface',
            chosen
              ? 'border-[5px] border-primary'
              : 'border-[1.5px] border-border-strong',
          )}
        />
        <h3 className="min-w-0 flex-1 text-card-title text-text">
          {actions && !chosen ? (
            <button
              type="button"
              aria-label={actionCopy.choose(strategy)}
              disabled={actions.busy}
              onClick={() => actions.choose(strategy)}
              // Its target covers the whole card.
              className="cursor-pointer text-left outline-hidden after:absolute after:inset-0 after:rounded-notice focus-visible:after:shadow-halo-button disabled:cursor-default"
            >
              {words.title}
            </button>
          ) : (
            words.title
          )}
        </h3>
        {chosen ? (
          <span className="inline-flex h-5.5 flex-none items-center rounded-badge bg-primary-soft px-2 text-caption font-semibold text-primary">
            {copy.inUse}
          </span>
        ) : null}
      </div>
      <p className="text-small leading-[19px] text-text-muted">
        {words.description}
      </p>
      <dl className="flex flex-wrap gap-6">
        <div className="flex flex-col">
          <dt className="text-caption leading-[17px] font-medium text-text-muted">
            {copy.debtFree}
          </dt>
          <dd className="text-[16px] leading-[23px] font-bold text-text tabular-nums">
            {result.debtFreeMonth === null
              ? '—'
              : debtFreeText(result.debtFreeMonth, language)}
          </dd>
        </div>
        <div className="flex min-w-0 flex-col">
          <dt className="text-caption leading-[17px] font-medium text-text-muted">
            {copy.totalInterest}
          </dt>
          <dd className="text-[16px] leading-[23px] font-bold break-all text-text tabular-nums">
            {result.totalInterest === null ? '—' : money(result.totalInterest)}
          </dd>
        </div>
      </dl>
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-caption leading-[17px] font-medium text-text-muted">
          {page.order}
        </span>
        <ol
          aria-label={listLine(strategy, language)}
          className="flex flex-wrap gap-1.5"
        >
          {order.map((debt, index) => (
            <li
              key={debt.id}
              className="inline-flex min-h-5.5 items-center rounded-badge bg-surface-2 px-2 text-caption font-semibold text-text-2"
            >
              {orderChip(debt, index + 1)}
            </li>
          ))}
        </ol>
      </div>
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
  const language = useLanguage();
  const copy = useCopy(DEBTS_COPY);
  const line = savingLine(view, language);
  return (
    <Card className="flex flex-col gap-3.5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h2 className="text-card-title text-text">{copy.strategyTitle}</h2>
        {line ? (
          <p className="text-small leading-[19px] font-semibold text-success">
            {line}
          </p>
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
    </Card>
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
  const language = useLanguage();
  const copy = useCopy(DEBTS_COPY);
  const actionCopy = useCopy(ACTION_COPY);
  const strategies = useCopy(STRATEGIES);
  const { lead, compare } = phoneSaving(view, language);
  return (
    <Card padding="none" className="flex flex-col p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-body font-semibold text-text">{copy.strategy}</h2>
        {/* Buttons and not radios: a press writes the plan. */}
        <div
          role="group"
          aria-label={copy.strategy}
          className="inline-flex gap-0.5 rounded-control bg-surface-2 p-0.75"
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
                'relative inline-flex h-7 cursor-pointer items-center rounded-segment px-2.5 text-caption font-semibold whitespace-nowrap after:absolute after:inset-x-0 after:-inset-y-2 disabled:cursor-default',
                FOCUS,
                view.plan.strategy === strategy
                  ? 'bg-surface text-text shadow-segment'
                  : 'text-text-muted',
              )}
            >
              {strategies[strategy].name}
            </button>
          ))}
        </div>
      </div>
      <p className="mt-2 text-caption leading-[17px] font-medium text-text-muted">
        {lead}
        {compare ? (
          <>
            {` ${compare.before} `}
            <strong className="font-semibold text-success">
              {compare.amount}
            </strong>
            {` ${compare.after}`}
          </>
        ) : null}
      </p>
      {actions ? (
        // The line sits on its own box: the button's corners would curve it.
        <div className="mt-2 border-t border-border pt-1">
          <button
            type="button"
            disabled={actions.busy}
            onClick={actions.editExtra}
            className={cn(
              'flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 rounded-icon-sm text-left text-body font-semibold text-text disabled:cursor-default',
              FOCUS,
            )}
          >
            {actionCopy.extraRow(view.plan.extraAmount)}
            <ChevronRight
              aria-hidden="true"
              className="size-4 flex-none text-text-muted"
            />
          </button>
        </div>
      ) : null}
    </Card>
  );
}

const COLUMNS =
  'grid grid-cols-[24px_minmax(0,1fr)_90px_150px_150px_130px] items-center gap-4';

function TableRow({
  debt,
  costliest,
  today,
}: {
  debt: Debt;
  costliest: number;
  today: string;
}) {
  const language = useLanguage();
  const copy = useCopy(DEBTS_COPY);
  const page = useCopy(DEBTS_PAGE);
  const paid = debt.rank === null;
  const stressed = !paid && debt.aprBps > 0 && debt.aprBps === costliest;
  return (
    <li
      className={cn(
        COLUMNS,
        'relative min-h-17 border-t border-border py-2 first:border-t-0',
      )}
    >
      {paid ? (
        <span />
      ) : (
        <span
          className={cn(
            'flex size-6 items-center justify-center rounded-segment text-caption font-bold',
            debt.rank === 1
              ? 'bg-primary text-on-primary'
              : 'bg-surface-2 text-text-2',
          )}
        >
          {debt.rank}
        </span>
      )}
      <div className="flex min-w-0 items-center gap-3">
        <DebtTile debt={debt} />
        <div className="flex min-w-0 flex-col gap-px">
          <h3 className="text-body font-semibold break-words text-text">
            <DebtLink debt={debt} className="after:rounded-icon-sm" />
          </h3>
          <p className="text-caption leading-[17px] font-medium break-words text-text-muted">
            {sourceLine(debt, language)}
          </p>
        </div>
      </div>
      <p className="flex flex-col">
        <span
          className={cn(
            'text-body font-semibold tabular-nums',
            stressed ? 'text-danger' : 'text-text',
          )}
        >
          {aprText(debt.aprBps)}
        </span>
        <span className="text-caption leading-[17px] font-medium text-text-muted">
          {page.perYear}
        </span>
      </p>
      <div className="flex min-w-0 flex-col gap-1.5">
        <span className="text-caption leading-[17px] font-medium text-text-muted">
          {usedLine(debt, language)}
        </span>
        <DebtBar debt={debt} />
      </div>
      <div className="flex min-w-0 flex-col">
        {paid ? (
          <span className="text-small font-semibold text-success">
            {copy.paidOff}
          </span>
        ) : (
          <>
            <span className="text-caption leading-[17px] font-medium text-text-muted">
              {copy.minAndDue}
            </span>
            <span className="text-small leading-[19px] font-semibold text-text tabular-nums">
              <WithOverdue
                text={minAndDue(debt, today, language)}
                debt={debt}
                today={today}
              />
            </span>
          </>
        )}
      </div>
      <span className="text-right">
        <AmountText
          amount={debt.owed}
          size={15}
          className="leading-[21px] break-all"
        />
      </span>
    </li>
  );
}

function costliestOf(debts: readonly Debt[]): number {
  return Math.max(0, ...owingOf(debts).map((debt) => debt.aprBps));
}

export function DebtTable({ view, today }: { view: DebtsView; today: string }) {
  const language = useLanguage();
  const copy = useCopy(DEBTS_COPY);
  const page = useCopy(DEBTS_PAGE);
  const costliest = costliestOf(view.debts);
  return (
    <Card className="flex flex-col">
      <h2 className="text-card-title text-text">{copy.listLabel}</h2>
      <p className="text-small leading-[19px] text-text-muted">
        {listLine(view.plan.strategy, language)}
      </p>
      <div
        aria-hidden="true"
        className={cn(
          COLUMNS,
          'pt-3 pb-1 text-[11px] leading-[14px] font-semibold tracking-[0.04em] text-text-muted uppercase',
        )}
      >
        {page.columns.map((column, index) => (
          <span
            key={column}
            className={
              index === page.columns.length - 1 ? 'text-right' : undefined
            }
          >
            {column}
          </span>
        ))}
      </div>
      <ul aria-label={copy.listLabel}>
        {view.debts.map((debt) => (
          <TableRow
            key={debt.id}
            debt={debt}
            costliest={costliest}
            today={today}
          />
        ))}
      </ul>
    </Card>
  );
}

/** The rows of a screen too narrow for the table, in the strategy's order. */
export function DebtRows({ view, today }: { view: DebtsView; today: string }) {
  const language = useLanguage();
  const copy = useCopy(DEBTS_COPY);
  return (
    <Card padding="none" className="px-4 py-0.5">
      <ul aria-label={copy.listLabel}>
        {view.debts.map((debt) => (
          <li
            key={debt.id}
            className="relative flex flex-col gap-2.5 border-t border-border py-3.5 first:border-t-0"
          >
            <div className="flex items-center gap-3">
              <DebtTile debt={debt} />
              <div className="flex min-w-0 flex-1 flex-col gap-px">
                <h3 className="text-body font-semibold break-words text-text">
                  <DebtLink debt={debt} className="after:rounded-icon-sm" />
                </h3>
                <p className="text-caption leading-[17px] font-medium text-text-muted">
                  <WithOverdue
                    text={rowLine(debt, today, language)}
                    debt={debt}
                    today={today}
                  />
                </p>
              </div>
              <AmountText
                amount={debt.owed}
                size={15}
                className="text-body leading-5"
              />
            </div>
            <DebtBar debt={debt} />
          </li>
        ))}
      </ul>
    </Card>
  );
}

/** "28%/năm", in the color of what costs money. */
export function Rate({ debt }: { debt: Debt }) {
  const language = useLanguage();
  return (
    <span
      className={cn(
        'text-caption leading-[17px] font-bold whitespace-nowrap tabular-nums',
        debt.aprBps > 0 ? 'text-danger' : 'text-text-muted',
      )}
    >
      {aprPerYear(debt.aprBps, language)}
    </span>
  );
}
