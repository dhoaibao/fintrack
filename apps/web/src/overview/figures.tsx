/** The total beside the wallets, and the figure cards of the month. */
import type {
  BudgetView,
  DebtsView,
  Overview,
  OverviewInsights,
} from '@fintrack/shared';
import { AmountText, Card, cn } from '@fintrack/ui';
import {
  ArrowDownLeft,
  ArrowDownRight,
  ArrowUpRight,
  ChartPie,
  CreditCard,
  type LucideIcon,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { formatMonthChipLabel } from '../lib/date.js';
import {
  Badge,
  BlockError,
  BlockSkeleton,
  type BlockData,
} from './block-parts.js';
import { budgetLeft } from './budget-figures.js';
import {
  OVERVIEW_COPY,
  compactMoney,
  daysLeftText,
  incomeBreakdown,
} from './copy.js';

/** "Tổng tài sản · 4 ví", or without the count while the wallets load. */
export function totalLabel(wallets: number | undefined): string {
  return wallets === undefined
    ? OVERVIEW_COPY.totalAssets
    : `${OVERVIEW_COPY.totalAssets} · ${wallets} ${OVERVIEW_COPY.wallets.toLowerCase()}`;
}

export function TotalAssets({
  overview,
  wallets,
}: {
  overview: Overview;
  wallets: number | undefined;
}) {
  const net = overview.monthIncome - overview.monthExpense;
  const Arrow = net >= 0n ? ArrowUpRight : ArrowDownRight;
  return (
    <div className="flex flex-col gap-1">
      <span className="text-small text-text-muted">{totalLabel(wallets)}</span>
      <div className="flex flex-wrap items-center gap-3">
        <AmountText
          amount={overview.totalAssets}
          className="text-display leading-10 text-text"
        />
        <span
          className={cn(
            'inline-flex h-6 items-center gap-1 rounded-badge px-2 text-caption font-semibold whitespace-nowrap',
            net >= 0n
              ? 'bg-success-soft text-success'
              : 'bg-surface-2 text-text-2',
          )}
        >
          <Arrow aria-hidden="true" className="size-3" strokeWidth={2.6} />
          <AmountText
            amount={net < 0n ? -net : net}
            kind={net > 0n ? 'income' : net < 0n ? 'expense' : 'balance'}
            className="text-caption leading-4 font-semibold text-current"
          />
          <span>{OVERVIEW_COPY.thisMonth}</span>
        </span>
      </div>
    </div>
  );
}

function FigureCard({
  label,
  Icon,
  value,
  children,
}: {
  label: string;
  Icon: LucideIcon;
  /** Left out where there is no figure to give. */
  value?: bigint;
  children?: ReactNode;
}) {
  return (
    <section aria-label={label} className="flex min-w-0">
      <Card className="flex min-w-0 flex-1 flex-col gap-2.5 p-4.5 max-md:p-3.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-small text-text-muted">{label}</span>
          <span
            aria-hidden="true"
            className="flex size-7 flex-none items-center justify-center rounded-icon-sm bg-surface-2 text-text-2"
          >
            <Icon className="size-[15px]" strokeWidth={2} />
          </span>
        </div>
        <div className="flex flex-col gap-2">
          {value === undefined ? null : (
            <AmountText
              amount={value}
              className="truncate text-amount leading-7 text-text max-md:text-[18px] max-md:leading-[26px]"
            />
          )}
          <div className="flex flex-wrap items-center gap-1.5 text-caption font-medium text-text-muted">
            {children}
          </div>
        </div>
      </Card>
    </section>
  );
}

export function MonthCards({
  overview,
  insights,
  month,
  today,
}: {
  overview: Overview;
  insights: OverviewInsights | undefined;
  /** `YYYY-MM` on the workspace's clock. */
  month: string;
  today: string;
}) {
  const label = formatMonthChipLabel(month).toLowerCase();
  const ratio =
    overview.monthIncome > 0n
      ? (overview.monthExpense * 100n) / overview.monthIncome
      : null;
  // Only the month's own sources: an older read may still hold last month's.
  const sources =
    insights?.month === month
      ? incomeBreakdown(insights.income.categories)
      : '';
  return (
    <>
      <FigureCard
        label={`Thu ${label}`}
        Icon={ArrowUpRight}
        value={overview.monthIncome}
      >
        {sources}
      </FigureCard>
      <FigureCard
        label={`Chi ${label}`}
        Icon={ArrowDownLeft}
        value={overview.monthExpense}
      >
        {ratio === null ? null : (
          <>
            <Badge tone="plain">{ratio.toString()}%</Badge>
            <span>{OVERVIEW_COPY.incomeShare}</span>
            <span aria-hidden="true">·</span>
          </>
        )}
        <span>{daysLeftText(today)}</span>
      </FigureCard>
    </>
  );
}

/** Why `/overview` gave no figures, and how to read it again. */
export interface ReadError {
  message: string;
  retry: () => void;
}

/** "Thu" and "Chi" of a month that was not read: each says why. */
function UnreadMonthCards({
  month,
  error,
}: {
  month: string;
  error: ReadError;
}) {
  const label = formatMonthChipLabel(month).toLowerCase();
  const cards = [
    { label: `Thu ${label}`, Icon: ArrowUpRight },
    { label: `Chi ${label}`, Icon: ArrowDownLeft },
  ];
  return cards.map((card) => (
    <FigureCard key={card.label} label={card.label} Icon={card.Icon}>
      <BlockError
        message={error.message}
        text={error.message}
        onRetry={error.retry}
        className="flex-1"
      />
    </FigureCard>
  ));
}

const PACE_BADGE = {
  on_pace: { tone: 'success', text: OVERVIEW_COPY.onPace },
  ahead: { tone: 'warning', text: OVERVIEW_COPY.aheadOfPace },
  over: { tone: 'warning', text: OVERVIEW_COPY.overPlan },
} as const;

function BudgetLeftCard({ budget }: { budget: BlockData<BudgetView> }) {
  const figure = budget.data ? budgetLeft(budget.data) : null;
  return (
    <FigureCard
      label={OVERVIEW_COPY.budgetLeft}
      Icon={ChartPie}
      value={figure?.left}
    >
      {figure ? (
        <>
          <Badge tone={PACE_BADGE[figure.state].tone}>
            {PACE_BADGE[figure.state].text}
          </Badge>
          <span className="tabular-nums">
            {compactMoney(figure.perDay)}/ngày
          </span>
        </>
      ) : budget.data ? (
        <span>{OVERVIEW_COPY.noPlanShort}</span>
      ) : budget.failed ? (
        <BlockError message={OVERVIEW_COPY.jarsError} onRetry={budget.retry} />
      ) : (
        <BlockSkeleton label={OVERVIEW_COPY.jarsLoading} className="flex-1" />
      )}
    </FigureCard>
  );
}

function DebtCard({ debts }: { debts: BlockData<DebtsView> }) {
  const owing = debts.data?.debts.filter((each) => each.owed > 0n).length;
  return (
    <FigureCard
      label={OVERVIEW_COPY.debtOwed}
      Icon={CreditCard}
      value={debts.data?.totals.owed}
    >
      {debts.data ? (
        <span>{owing ? `${owing} khoản nợ` : OVERVIEW_COPY.noDebts}</span>
      ) : debts.failed ? (
        <BlockError message={OVERVIEW_COPY.debtsError} onRetry={debts.retry} />
      ) : (
        <BlockSkeleton label={OVERVIEW_COPY.debtsLoading} className="flex-1" />
      )}
    </FigureCard>
  );
}

/**
 * The four cards from 768px: two to a row until there is room for four. The
 * budget and the debts have reads of their own, which a failed `/overview` does
 * not hide.
 */
export function FigureCards({
  overview,
  readError,
  insights,
  budget,
  debts,
  month,
  today,
}: {
  /** Left out where its read failed. */
  overview: Overview | undefined;
  readError: ReadError;
  insights: OverviewInsights | undefined;
  budget: BlockData<BudgetView>;
  debts: BlockData<DebtsView>;
  month: string;
  today: string;
}) {
  return (
    <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
      {overview ? (
        <MonthCards
          overview={overview}
          insights={insights}
          month={month}
          today={today}
        />
      ) : (
        <UnreadMonthCards month={month} error={readError} />
      )}
      <BudgetLeftCard budget={budget} />
      <DebtCard debts={debts} />
    </div>
  );
}
