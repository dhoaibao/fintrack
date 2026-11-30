/** The blocks of S05: S-Goals-Desktop and S-Goals-Mobile 01. */
import type { Goal, GoalsView } from '@fintrack/shared';
import { AmountText, cn } from '@fintrack/ui';
import { Link } from '@tanstack/react-router';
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
import { GOAL_DETAIL_PATH } from './path.js';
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
 * while the card's own controls stay separate.
 */
function GoalLink({
  goal,
  className,
  children,
}: {
  goal: Goal;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <Link
      to={GOAL_DETAIL_PATH}
      params={{ goalId: goal.id }}
      className={cn(
        'outline-hidden after:absolute after:inset-0 after:rounded-[inherit] focus-visible:after:shadow-button-ring',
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
}: {
  fund: Goal;
  average: bigint | null;
  phone: boolean;
}) {
  const look = lookOf(fund);
  const projection = fundProjection(fund);
  const bar =
    fund.runwayTenths === null ? null : (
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
          className="text-body-sm font-semibold text-tint-green-fg"
        >
          {fundPhoneHeading(fund)}
        </GoalLink>
        <AmountText amount={fund.saved} size={36} currencyTone="income" />
        {bar ?? (
          <p className="text-small font-semibold text-tint-green-fg">
            {GOALS_COPY.noBasis}
          </p>
        )}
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
            className="text-body-sm font-semibold text-tint-green-fg"
          >
            {fundHeading(fund)}
          </GoalLink>
          <AmountText amount={fund.saved} size={52} currencyTone="income" />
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
      {projection ? (
        <span className="inline-flex h-7 items-center self-end rounded-full bg-card px-3 text-small font-bold whitespace-nowrap text-tint-green-fg">
          {projection}
        </span>
      ) : null}
    </section>
  );
}

export function NoFund({ className }: { className?: string }) {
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
    <div className="col-span-4 flex flex-col gap-5">
      {cards.map((card) => (
        <section
          key={card.title}
          className="flex flex-1 flex-col justify-center gap-1 rounded-lg bg-card px-[22px] py-5"
        >
          <h2 className="text-body-sm font-semibold text-ink-500">
            {card.title}
          </h2>
          <AmountText amount={card.amount} size={30} />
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

export function GoalCard({ goal }: { goal: Goal }) {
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
            <GoalLink goal={goal}>{goal.name}</GoalLink>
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
        {/* Read only here; the owner's switch comes with the actions. */}
        <Switch
          checked={goal.auto?.enabled ?? false}
          onChange={() => {}}
          disabled
          label={`Tự góp cho ${goal.name}`}
          className="relative z-10 disabled:cursor-default disabled:opacity-100"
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
          <h3 className="truncate text-body font-semibold">
            <GoalLink goal={goal}>{goal.name}</GoalLink>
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
}: {
  suggestion: Suggestion;
  className?: string;
}) {
  const look = lookOf(suggestion.goal);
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
    </section>
  );
}
