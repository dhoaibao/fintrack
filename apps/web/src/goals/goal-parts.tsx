/** The blocks of S05, as its boards draw them (ADR-052). */
import type { Goal, GoalsView, GoalTransfer, Language } from '@fintrack/shared';
import {
  AmountText,
  Button,
  Card,
  Switch,
  cn,
  useCopy,
  useLanguage,
} from '@fintrack/ui';
import { Link } from '@tanstack/react-router';
import {
  ArrowDown,
  CircleAlert,
  PiggyBank,
  Plus,
  type LucideIcon,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { toFormDateTimeParts } from '../lib/date.js';
import { compactMoney } from '../overview/copy.js';
import {
  autoNote,
  canPostpone,
  fundBasisLine,
  fundCardHeading,
  fundProjection,
  GOALS_COPY,
  GOALS_PAGE,
  listTransfer,
  money,
  monthText,
  offerText,
  savedNote,
  STATUS_LABELS,
  type Suggestion,
} from './copy.js';
import { ACTION_COPY } from './form-copy.js';
import { GOAL_DETAIL_PATH } from './path.js';
import type { GoalActions } from './use-goal-actions.js';
import { GoalRing, lookOf, RunwayBar } from './visuals.js';

export const BADGE =
  'inline-flex h-5 flex-none items-center rounded-badge px-2 text-caption font-semibold whitespace-nowrap';

export function StatusBadge({
  status,
}: {
  status: NonNullable<Goal['status']>;
}) {
  const statuses = useCopy(STATUS_LABELS);
  return (
    <span
      className={cn(
        BADGE,
        status === 'behind'
          ? 'bg-warning-soft text-warning'
          : 'bg-success-soft text-success',
      )}
    >
      {statuses[status]}
    </span>
  );
}

/**
 * A link whose target covers the whole card, so a tap anywhere opens the goal,
 * while the card's own controls stay separate. `className` gives the target the
 * card's corners, which a pseudo-element does not take from the card.
 */
function GoalLink({
  goal,
  className,
  children,
}: {
  goal: Goal;
  className: string;
  children: ReactNode;
}) {
  return (
    <Link
      to={GOAL_DETAIL_PATH}
      params={{ goalId: goal.id }}
      className={cn(
        'outline-hidden after:absolute after:inset-0 focus-visible:after:shadow-halo-button',
        className,
      )}
    >
      {children}
    </Link>
  );
}

export function FundCard({
  fund,
  average,
  phone,
  actions,
}: {
  fund: Goal;
  average: bigint | null;
  phone: boolean;
  /** The owner's; a member has none. */
  actions?: GoalActions;
}) {
  const actionCopy = useCopy(ACTION_COPY);
  const language = useLanguage();
  const projection = fundProjection(fund, language);
  const pill = projection ? (
    <span className={cn(BADGE, 'h-5.5 bg-success-soft text-success')}>
      {projection}
    </span>
  ) : null;

  return (
    <Card
      padding="none"
      className="relative flex min-w-0 flex-col p-5.5"
      data-testid="fund-card"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <h2>
            <GoalLink
              goal={fund}
              className="text-small font-semibold text-success after:rounded-card"
            >
              {fundCardHeading(fund, language)}
            </GoalLink>
          </h2>
          <AmountText
            amount={fund.saved}
            size={36}
            className="truncate text-[28px] leading-10 md:text-display"
          />
          <p className="text-small leading-[19px] text-text-muted">
            {fundBasisLine(fund, average, language)}
          </p>
        </div>
        <GoalRing
          percent={fund.percent}
          look={lookOf(fund)}
          size={phone ? 'fundPhone' : 'fund'}
        />
      </div>
      <div className="mt-4">
        <RunwayBar tenths={fund.runwayTenths} months={fund.months!} />
      </div>
      {actions ? (
        <div className="mt-auto flex flex-wrap items-center gap-2 pt-4">
          {/* Above the card's link, so that each button does its own thing. */}
          <div className="relative z-10 flex flex-wrap gap-2 max-md:*:h-11">
            <Button size="sm" onClick={() => actions.move(fund, 'in')}>
              <Plus aria-hidden="true" className="size-4" strokeWidth={2.2} />
              {actionCopy.add}
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => actions.move(fund, 'out')}
            >
              {actionCopy.take}
            </Button>
            {phone ? null : (
              <Button
                size="sm"
                variant="secondary"
                onClick={() => actions.edit(fund)}
              >
                {actionCopy.edit}
              </Button>
            )}
          </div>
          {pill}
        </div>
      ) : pill ? (
        <div className="mt-auto flex pt-4">{pill}</div>
      ) : null}
    </Card>
  );
}

/** The offer of a fund where the workspace has none. */
export function FundOffer({
  average,
  phone,
  onCreate,
}: {
  average: bigint | null;
  phone: boolean;
  /** The owner's way to set the fund up. */
  onCreate?: () => void;
}) {
  const copy = useCopy(GOALS_COPY);
  const page = useCopy(GOALS_PAGE);
  const actionCopy = useCopy(ACTION_COPY);
  const language = useLanguage();
  return (
    <Card
      padding="none"
      className="flex flex-col gap-4 p-5.5 md:flex-row md:items-center"
    >
      <span
        aria-hidden="true"
        className="flex size-11 flex-none items-center justify-center rounded-[12px] bg-success-soft text-success"
      >
        <PiggyBank className="size-5" strokeWidth={2} />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <h2 className="text-[16px] leading-[23px] font-bold text-text">
          {onCreate ? page.offerTitle : copy.noFund}
        </h2>
        <p className="text-small leading-[19px] text-text-muted">
          {onCreate ? offerText(average, phone, language) : copy.noFundText}
        </p>
      </div>
      {onCreate ? (
        <Button onClick={onCreate} className="max-md:h-11">
          <Plus aria-hidden="true" className="size-4" strokeWidth={2.2} />
          {actionCopy.createFund}
        </Button>
      ) : null}
    </Card>
  );
}

export function SummaryCards({ view }: { view: GoalsView }) {
  const copy = useCopy(GOALS_COPY);
  const language = useLanguage();
  const cards = [
    {
      title: copy.totalSaved,
      amount: view.totals.saved,
      note: savedNote(view, language),
    },
    {
      title: copy.autoMonthly,
      amount: view.totals.autoMonthly,
      note: autoNote(view.totals.autoCount, language),
    },
  ];
  return (
    <div className="grid min-w-0 grid-cols-2 gap-4 lg:flex lg:flex-col">
      {cards.map((card) => (
        <Card
          key={card.title}
          padding="none"
          className="flex min-w-0 flex-col justify-center p-4.5 lg:flex-1"
        >
          <h2 className="text-small leading-[19px] text-text-muted">
            {card.title}
          </h2>
          <AmountText
            amount={card.amount}
            size={24}
            className="mt-1.5 truncate"
          />
          <p className="text-caption leading-[17px] font-medium text-text-muted">
            {card.note}
          </p>
        </Card>
      ))}
    </div>
  );
}

function CardRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex min-h-12 items-center justify-between gap-3 border-t border-border first:border-t-0">
      <dt className="text-small leading-[19px] text-text-muted">{label}</dt>
      <dd className="min-w-0 truncate text-body font-semibold text-text tabular-nums">
        {value}
      </dd>
    </div>
  );
}

export function GoalCard({
  goal,
  actions,
}: {
  goal: Goal;
  actions?: GoalActions;
}) {
  const copy = useCopy(GOALS_COPY);
  const page = useCopy(GOALS_PAGE);
  const language = useLanguage();
  const look = lookOf(goal);
  const { auto } = goal;
  return (
    <li className="flex min-w-0">
      <Card
        padding="none"
        className="relative flex w-full min-w-0 flex-col p-4.5"
      >
        <div className="flex items-center justify-between gap-3">
          <span
            aria-hidden="true"
            className={cn(
              'flex size-9 flex-none items-center justify-center rounded-icon',
              look.bg,
              look.fg,
            )}
          >
            <look.Icon className="size-[17px]" strokeWidth={2} />
          </span>
          <StatusBadge status={goal.status!} />
        </div>
        <div className="mt-3.5 flex items-center gap-3.5">
          <GoalRing percent={goal.percent!} look={look} size="card" />
          <div className="flex min-w-0 flex-col gap-px">
            <h3 className="truncate text-card-title text-text">
              <GoalLink goal={goal} className="after:rounded-card">
                {goal.name}
              </GoalLink>
            </h3>
            {/* A long figure is cut with the card. */}
            <AmountText
              amount={goal.saved}
              size={15}
              className="truncate text-[16px] leading-[23px]"
            />
            <span className="truncate text-caption leading-[17px] font-medium text-text-muted tabular-nums">
              / {money(goal.target!)}
            </span>
          </div>
        </div>
        <dl className="mt-3.5 border-t border-border pt-1">
          <CardRow label={copy.deadline} value={monthText(goal.deadline!)} />
          <CardRow label={copy.neededRow} value={money(goal.neededPerMonth!)} />
        </dl>
        <div className="mt-auto flex items-center justify-between gap-3 pt-2">
          <span className="min-w-0 text-caption leading-[17px] text-text-2">
            {auto
              ? page.autoLine(compactMoney(auto.amount, language), auto.day)
              : copy.noAuto}
          </span>
          {/* A member sees how it stands, and cannot move it. */}
          <Switch
            checked={auto?.enabled ?? false}
            onChange={() => actions?.toggleAuto(goal)}
            disabled={!actions || actions.busy}
            label={page.autoFor(goal.name)}
            // The cards also stand on a tablet, where a switch is touched too.
            className="relative z-10 flex-none max-lg:after:absolute max-lg:after:-inset-x-1 max-lg:after:-inset-y-3"
          />
        </div>
      </Card>
    </li>
  );
}

/** A goal as the list of a phone shows it. */
export function GoalRow({ goal }: { goal: Goal }) {
  const copy = useCopy(GOALS_COPY);
  return (
    <li className="relative flex min-h-18 items-center gap-3 border-t border-border py-2 first:border-t-0">
      <GoalRing percent={goal.percent!} look={lookOf(goal)} size="row" />
      <div className="flex min-w-0 flex-1 flex-col gap-px">
        <h3 className="truncate text-body font-semibold text-text">
          <GoalLink goal={goal} className="after:rounded-icon-sm">
            {goal.name}
          </GoalLink>
        </h3>
        <p className="text-caption font-medium break-words text-text-muted tabular-nums">
          {money(goal.saved).replace(' ₫', '')} / {money(goal.target!)}
        </p>
        <p className="text-caption font-medium text-text-muted">
          {copy.deadline} {monthText(goal.deadline!)}
        </p>
      </div>
      <StatusBadge status={goal.status!} />
    </li>
  );
}

export interface TransferRow {
  id: string;
  out: boolean;
  title: string;
  line: string;
  amount: bigint;
}

/** Transfers of goals, each signed by what it does to its goal. */
export function TransferList({ rows }: { rows: readonly TransferRow[] }) {
  return (
    <ul className="mt-1.5">
      {rows.map((row) => {
        const Icon: LucideIcon = row.out ? ArrowDown : Plus;
        return (
          <li
            key={row.id}
            className="flex min-h-15 items-center gap-3 border-t border-border py-2 first:border-t-0"
          >
            <span
              aria-hidden="true"
              className={cn(
                'flex size-8.5 flex-none items-center justify-center rounded-control',
                row.out
                  ? 'bg-surface-2 text-text-2'
                  : 'bg-success-soft text-success',
              )}
            >
              <Icon className="size-4" strokeWidth={2} />
            </span>
            <span className="flex min-w-0 flex-1 flex-col gap-px">
              <span className="truncate text-body font-semibold text-text">
                {row.title}
              </span>
              <span className="text-caption font-medium break-words text-text-muted">
                {row.line}
              </span>
            </span>
            <AmountText
              amount={row.amount}
              kind={row.out ? 'expense' : 'income'}
              size={15}
              className="text-body leading-5"
            />
          </li>
        );
      })}
    </ul>
  );
}

/** The names of the wallets could not be read: said where they are missing. */
export function WalletsFailed({ onRetry }: { onRetry: () => void }) {
  const copy = useCopy(GOALS_COPY);
  const page = useCopy(GOALS_PAGE);
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 py-2">
      <p role="alert" className="text-small text-text-2">
        {page.walletsError}
      </p>
      <Button
        size="sm"
        variant="secondary"
        onClick={onRetry}
        className="max-md:h-11"
        aria-label={`${copy.retry}: ${page.walletsError}`}
      >
        {copy.retry}
      </Button>
    </div>
  );
}

export function TransfersCard({
  rows,
  walletsFailed,
  onRetryWallets,
}: {
  rows: readonly TransferRow[];
  walletsFailed: boolean;
  onRetryWallets: () => void;
}) {
  const copy = useCopy(GOALS_COPY);
  return (
    <Card className="min-w-0 max-md:p-4">
      <h2 className="text-card-title text-text">{copy.recentTitle}</h2>
      {walletsFailed ? <WalletsFailed onRetry={onRetryWallets} /> : null}
      {rows.length === 0 ? (
        <p className="py-4 text-small text-text-muted">{copy.noRecent}</p>
      ) : (
        <TransferList rows={rows} />
      )}
    </Card>
  );
}

/** The latest transfers of every goal, as the list shows them. */
export function listTransfers(
  view: GoalsView,
  walletName: (id: string) => string | undefined,
  timezone: string,
  language: Language = 'vi',
): TransferRow[] {
  const names = new Map(
    [view.emergency, ...view.goals].flatMap((goal) =>
      goal
        ? [
            [
              goal.id,
              goal.kind === 'emergency' ? GOALS_PAGE[language].fund : goal.name,
            ],
          ]
        : [],
    ),
  );
  return view.recent.flatMap((transfer: GoalTransfer) => {
    const name = names.get(transfer.goalId);
    if (name === undefined) return [];
    return [
      {
        id: transfer.transactionId,
        out: transfer.kind === 'withdraw',
        amount: transfer.amount,
        ...listTransfer(
          transfer,
          name,
          walletName(transfer.otherWalletId),
          toFormDateTimeParts(transfer.occurredAt, timezone).date,
          language,
        ),
      },
    ];
  });
}

/** A note that something is behind, in the warning's own ground. */
export function BehindNote({ title, text }: { title: string; text: string }) {
  return (
    <div className="flex items-start gap-3 rounded-notice border border-warning/30 bg-warning-soft px-4 py-3.5">
      <span
        aria-hidden="true"
        className="flex size-7.5 flex-none items-center justify-center rounded-icon-sm bg-surface text-warning"
      >
        <CircleAlert className="size-4" strokeWidth={2} />
      </span>
      <div className="flex min-w-0 flex-col gap-0.5">
        <h2 className="text-body font-semibold break-words text-text">
          {title}
        </h2>
        <p className="text-small leading-[19px] text-text-2">{text}</p>
      </div>
    </div>
  );
}

export function SuggestionBlock({
  suggestion,
  actions,
}: {
  suggestion: Suggestion;
  actions?: GoalActions;
}) {
  const actionCopy = useCopy(ACTION_COPY);
  const { goal } = suggestion;
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <BehindNote title={suggestion.title} text={suggestion.text} />
      {actions ? (
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            disabled={actions.busy}
            onClick={() => actions.raiseAuto(goal)}
          >
            {actionCopy.raise}
          </Button>
          {canPostpone(goal) ? (
            <Button
              size="sm"
              variant="secondary"
              disabled={actions.busy}
              onClick={() => actions.postpone(goal)}
            >
              {actionCopy.postpone}
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
