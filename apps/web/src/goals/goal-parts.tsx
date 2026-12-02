/** The blocks of S05: S-Goals-Desktop and S-Goals-Mobile 01. */
import type { Goal, GoalsView } from '@fintrack/shared';
import { AmountText, Button, cn } from '@fintrack/ui';
import { Link } from '@tanstack/react-router';
import { Plus } from 'lucide-react';
import { Switch } from '../ai-providers/switch.js';
import { toFormDateTimeParts } from '../lib/date.js';
import {
  autoLine,
  fundHeading,
  fundPhoneHeading,
  fundProjection,
  fundTargetLine,
  GOALS_COPY,
  money,
  monthText,
  shortMoney,
  STATUS_LABELS,
  transferLine,
  type Suggestion,
} from './copy.js';
import { ACTION_COPY } from './form-copy.js';
import { GOAL_DETAIL_PATH } from './path.js';
import type { GoalActions } from './use-goal-actions.js';
import { GoalRing, lookOf, RunwayBar } from './visuals.js';

export function StatusPill({
  status,
  small = false,
}: {
  status: NonNullable<Goal['status']>;
  small?: boolean;
}) {
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center rounded-full px-3 font-bold whitespace-nowrap',
        small ? 'h-[22px] text-[11px]' : 'h-[26px] text-caption font-bold',
        status === 'behind'
          ? 'bg-warning-bg text-warning-fg'
          : 'bg-success-bg text-success-fg',
      )}
    >
      {STATUS_LABELS[status]}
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
  children: React.ReactNode;
}) {
  return (
    <Link
      to={GOAL_DETAIL_PATH}
      params={{ goalId: goal.id }}
      className={cn(
        'outline-hidden after:absolute after:inset-0 focus-visible:after:shadow-button-ring',
        className,
      )}
    >
      {children}
    </Link>
  );
}

export function FundHero({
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
  const look = lookOf(fund);
  const projection = fundProjection(fund);
  const bar = (
    <RunwayBar
      tenths={fund.runwayTenths}
      months={fund.months!}
      compact={phone}
    />
  );
  const basis =
    average === null || fund.target === null
      ? GOALS_COPY.noBasis
      : fundTargetLine(fund, average);

  if (phone) {
    return (
      <section className="relative flex flex-col gap-3 rounded-xl bg-tint-green-bg p-5">
        <GoalLink
          goal={fund}
          className="text-body-sm font-semibold text-tint-green-fg after:rounded-xl"
        >
          {fundPhoneHeading(fund)}
        </GoalLink>
        <span className="truncate">
          <AmountText amount={fund.saved} size={36} currencyTone="income" />
        </span>
        {bar}
        {fund.runwayTenths === null ? (
          <p className="text-small font-semibold text-tint-green-fg">
            {GOALS_COPY.noBasis}
          </p>
        ) : null}
        {projection ? (
          <p className="text-small font-semibold text-tint-green-fg">
            {projection}
          </p>
        ) : null}
      </section>
    );
  }

  return (
    <section className="relative col-span-8 flex flex-col gap-[18px] rounded-2xl bg-tint-green-bg px-9 py-8">
      <div className="flex items-start justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-1">
          <GoalLink
            goal={fund}
            className="text-body-sm font-semibold text-tint-green-fg after:rounded-2xl"
          >
            {fundHeading(fund)}
          </GoalLink>
          <span className="truncate">
            <AmountText amount={fund.saved} size={52} currencyTone="income" />
          </span>
          <p className="text-body-sm text-ink-700">{basis}</p>
        </div>
        <span
          className={cn(
            'flex size-14 shrink-0 items-center justify-center rounded-full bg-card',
            look.fg,
          )}
        >
          <look.Icon aria-hidden="true" className="size-6.5" strokeWidth={2} />
        </span>
      </div>
      {bar}
      <div className="flex items-center gap-2.5">
        {actions ? (
          // Above the card's link, so that each button does its own thing.
          <div className="relative z-10 flex gap-2.5">
            <Button
              variant="dark"
              onClick={() => actions.move(fund, 'in')}
              className="h-11 px-[18px] font-bold"
            >
              <Plus aria-hidden="true" className="size-4.5" strokeWidth={2.6} />
              {ACTION_COPY.add}
            </Button>
            <Button
              variant="secondary"
              onClick={() => actions.edit(fund)}
              className="h-11 bg-card px-[18px] font-bold"
            >
              {ACTION_COPY.edit}
            </Button>
          </div>
        ) : null}
        {projection ? (
          <span className="ml-auto inline-flex h-7 items-center self-start rounded-full bg-card px-3 text-small font-bold whitespace-nowrap text-tint-green-fg">
            {projection}
          </span>
        ) : null}
      </div>
    </section>
  );
}

export function NoFund({
  className,
  onCreate,
}: {
  className?: string;
  /** The owner's way to set the fund up. */
  onCreate?: () => void;
}) {
  return (
    <section
      className={cn(
        'flex flex-col justify-center gap-2 rounded-2xl bg-tint-green-bg p-5 lg:px-9 lg:py-8',
        className,
      )}
    >
      <h2 className="text-h3 font-bold tracking-[-0.02em]">
        {GOALS_COPY.noFund}
      </h2>
      <p className="text-body-sm text-ink-700">{GOALS_COPY.noFundText}</p>
      {onCreate ? (
        <Button
          variant="dark"
          onClick={onCreate}
          className="mt-1 h-11 self-start px-[18px] font-bold"
        >
          {ACTION_COPY.createFund}
        </Button>
      ) : null}
    </section>
  );
}

export function SummaryCards({ totals }: { totals: GoalsView['totals'] }) {
  const cards = [
    {
      title: GOALS_COPY.totalSaved,
      amount: totals.saved,
      note: `${totals.count} mục tiêu`,
    },
    {
      title: GOALS_COPY.autoMonthly,
      amount: totals.autoMonthly,
      note: `${totals.autoCount} mục tiêu đang tự góp`,
    },
  ];
  return (
    <div className="col-span-4 flex min-w-0 flex-col gap-5">
      {cards.map((card) => (
        <section
          key={card.title}
          className="flex flex-1 flex-col justify-center gap-1 rounded-lg bg-card px-[22px] py-5"
        >
          <h2 className="text-body-sm font-semibold text-ink-500">
            {card.title}
          </h2>
          <span className="truncate">
            <AmountText amount={card.amount} size={30} />
          </span>
          <p className="text-small font-semibold text-ink-500">{card.note}</p>
        </section>
      ))}
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-ink-500">{label}</dt>
      <dd className="font-semibold">{value}</dd>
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
  const look = lookOf(goal);
  return (
    <li className="relative col-span-3 flex min-w-0 flex-col gap-3.5 rounded-xl bg-card p-[22px]">
      <div className="flex items-center justify-between gap-2">
        <span
          className={cn(
            'flex size-10 shrink-0 items-center justify-center rounded-full',
            look.bg,
            look.fg,
          )}
        >
          <look.Icon aria-hidden="true" className="size-4.5" strokeWidth={2} />
        </span>
        <StatusPill status={goal.status!} />
      </div>
      <div className="flex items-center gap-3.5">
        <GoalRing percent={goal.percent!} look={look} size="card" />
        <div className="flex min-w-0 flex-col gap-0.5">
          <h3 className="truncate text-[16px] font-semibold">
            <GoalLink goal={goal} className="after:rounded-xl">
              {goal.name}
            </GoalLink>
          </h3>
          {/* A long figure scrolls nowhere: it is cut with the card. */}
          <span className="truncate">
            <AmountText amount={goal.saved} size={20} />
          </span>
          <span className="truncate text-small font-semibold text-ink-500">
            / {money(goal.target!)}
          </span>
        </div>
      </div>
      <dl className="flex flex-col gap-1.5 border-t-2 border-ink-100 pt-3 text-small">
        <Row label={GOALS_COPY.deadline} value={monthText(goal.deadline!)} />
        <Row label={GOALS_COPY.neededRow} value={money(goal.neededPerMonth!)} />
      </dl>
      <div className="flex items-center justify-between gap-2">
        <span className="text-small font-semibold">{autoLine(goal)}</span>
        {/* A member sees how it stands, and cannot move it. */}
        <Switch
          checked={goal.auto?.enabled ?? false}
          onChange={() => actions?.toggleAuto(goal)}
          disabled={!actions || actions.busy}
          label={`Tự góp cho ${goal.name}`}
          className="relative z-10 min-h-11 disabled:cursor-default disabled:opacity-100"
        />
      </div>
    </li>
  );
}

/** The phone's compact row of S-Goals-Mobile 01. */
export function GoalRow({ goal }: { goal: Goal }) {
  return (
    <li className="relative flex items-center gap-3.5 border-b-2 border-ink-100 py-3.5 last:border-b-0">
      <GoalRing percent={goal.percent!} look={lookOf(goal)} size="row" />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <div className="flex items-center justify-between gap-1.5">
          <h3 className="truncate text-legacy-body font-semibold">
            <GoalLink goal={goal} className="after:rounded-md">
              {goal.name}
            </GoalLink>
          </h3>
          <StatusPill status={goal.status!} small />
        </div>
        <p className="text-small font-semibold">
          {money(goal.saved)}{' '}
          <span className="text-ink-500">/ {shortMoney(goal.target!)}</span>
        </p>
        <p className="text-caption font-medium text-ink-500">
          {GOALS_COPY.deadline} {monthText(goal.deadline!)} ·{' '}
          {money(goal.neededPerMonth!)}/tháng
        </p>
      </div>
    </li>
  );
}

export function RecentTransfers({
  view,
  walletName,
  timezone,
  className,
}: {
  view: GoalsView;
  walletName: (id: string) => string | undefined;
  timezone: string;
  className?: string;
}) {
  const byId = new Map(
    [...(view.emergency ? [view.emergency] : []), ...view.goals].map((goal) => [
      goal.id,
      goal,
    ]),
  );
  return (
    <section
      className={cn('flex flex-col gap-1.5 rounded-xl bg-card p-7', className)}
    >
      <h2 className="text-h3 font-bold tracking-[-0.02em]">
        {GOALS_COPY.recentTitle}
      </h2>
      {view.recent.length === 0 ? (
        <p className="py-4 text-body-sm text-ink-500">{GOALS_COPY.noRecent}</p>
      ) : (
        <ul>
          {view.recent.map((transfer) => {
            const goal = byId.get(transfer.goalId);
            if (!goal) return null;
            const look = lookOf(goal);
            const out = transfer.kind === 'withdraw';
            return (
              <li
                key={transfer.transactionId}
                className="flex min-h-[60px] items-center gap-3.5"
              >
                <span
                  className={cn(
                    'flex size-10 shrink-0 items-center justify-center rounded-full',
                    look.bg,
                    look.fg,
                  )}
                >
                  <look.Icon
                    aria-hidden="true"
                    className="size-4.5"
                    strokeWidth={2}
                  />
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-body-sm font-semibold">
                    {goal.name}
                  </span>
                  <span className="truncate text-small text-ink-500">
                    {transferLine(
                      transfer.kind,
                      walletName(transfer.otherWalletId),
                      toFormDateTimeParts(transfer.occurredAt, timezone).date,
                    )}
                  </span>
                </span>
                {/* Signed by what it does to the goal. */}
                <AmountText
                  amount={transfer.amount}
                  kind={out ? 'expense' : 'income'}
                  currencyTone="muted"
                  size={15}
                />
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

export function SuggestionCard({
  suggestion,
  className,
  actions,
}: {
  suggestion: Suggestion;
  className?: string;
  actions?: GoalActions;
}) {
  const { goal } = suggestion;
  const look = lookOf(goal);
  // Moving the deadline helps only when the auto amount reaches the target later.
  const canPostpone =
    goal.auto?.enabled === true &&
    goal.projectedMonth !== null &&
    goal.projectedMonth > goal.deadline!;
  return (
    <section
      className={cn(
        'flex flex-col gap-3 rounded-xl bg-warning-bg p-6',
        className,
      )}
    >
      <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-card text-warning-fg">
        <look.Icon aria-hidden="true" className="size-5.5" strokeWidth={2} />
      </span>
      <h2 className="text-[18px] leading-6 font-semibold tracking-[-0.02em]">
        {suggestion.title}
      </h2>
      <p className="text-body-sm leading-[21px] text-ink-700">
        {suggestion.text}
      </p>
      {actions ? (
        <div className="mt-auto flex flex-wrap gap-2 pt-1">
          <Button
            disabled={actions.busy}
            onClick={() => actions.raiseAuto(goal)}
            className="h-10 bg-warning-fg px-[18px] font-bold text-card not-disabled:hover:bg-warning-fg"
          >
            {ACTION_COPY.raise}
          </Button>
          {canPostpone ? (
            <Button
              variant="secondary"
              disabled={actions.busy}
              onClick={() => actions.postpone(goal)}
              className="h-10 bg-card px-[18px] font-bold"
            >
              {ACTION_COPY.postpone}
            </Button>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
