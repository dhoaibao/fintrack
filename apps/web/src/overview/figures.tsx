/** The total beside the wallets, and the figure cards of the month. */
import {
  TREND_POINTS,
  type BudgetView,
  type DebtsView,
  type Language,
  type Overview,
  type OverviewInsights,
} from '@fintrack/shared';
import { AmountText, Card, useCopy, useLanguage } from '@fintrack/ui';
import {
  ArrowDown,
  ArrowDownLeft,
  ArrowUp,
  ArrowUpRight,
  ChartPie,
  CreditCard,
  type LucideIcon,
} from 'lucide-react';
import type { ReactNode } from 'react';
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
  debtComparison,
  incomeBreakdown,
  monthComparison,
  type Comparison,
} from './copy.js';
import { TotalChange, type Change } from './total-change.js';
import { TrendLine } from './trend-line.js';

/** "Tổng tài sản · 4 ví", or without the count while the wallets load. */
export function totalLabel(
  wallets: number | undefined,
  language: Language = 'vi',
): string {
  const copy = OVERVIEW_COPY[language];
  return wallets === undefined
    ? copy.totalAssets
    : copy.totalWithWallets(wallets);
}

export function TotalAssets({
  overview,
  wallets,
  change,
}: {
  overview: Overview;
  wallets: number | undefined;
  /** Left out while it is read, or where there was no total to compare with. */
  change?: Change | null;
}) {
  const language = useLanguage();
  return (
    <div className="flex flex-col gap-1">
      <span className="text-small text-text-muted">
        {totalLabel(wallets, language)}
      </span>
      <div className="flex flex-wrap items-center gap-3">
        <AmountText
          amount={overview.totalAssets}
          className="text-display leading-10 text-text"
        />
        {change ? <TotalChange change={change} /> : null}
      </div>
    </div>
  );
}

function ComparisonLine({ comparison }: { comparison: Comparison }) {
  const copy = useCopy(OVERVIEW_COPY);
  const { chip, words } = comparison;
  const Arrow = chip?.up ? ArrowUp : ArrowDown;
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      {chip ? (
        <Badge tone={chip.good ? 'success' : 'plain'}>
          <Arrow aria-hidden="true" className="size-3" strokeWidth={2.6} />
          <span className="sr-only">{chip.up ? copy.up : copy.down} </span>
          {chip.text}
        </Badge>
      ) : null}
      <span>{words}</span>
    </span>
  );
}

function FigureCard({
  label,
  Icon,
  value,
  line,
  children,
}: {
  label: string;
  Icon: LucideIcon;
  /** Left out where there is no figure to give. */
  value?: bigint;
  /** The line of a wide screen, at the right of the figure. */
  line?: ReactNode;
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
            // Where the card is too narrow for both, the line goes under the
            // figure, which is never cut for it.
            <div className="flex flex-wrap items-end justify-between gap-2">
              <AmountText
                amount={value}
                className="max-w-full truncate text-amount leading-7 text-text max-md:text-[18px] max-md:leading-[26px]"
              />
              {line}
            </div>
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
  lines = false,
}: {
  overview: Overview;
  insights: OverviewInsights | undefined;
  /** `YYYY-MM` on the workspace's clock. */
  month: string;
  today: string;
  /** A wide screen draws a line on each card; a phone none. */
  lines?: boolean;
}) {
  const copy = useCopy(OVERVIEW_COPY);
  const language = useLanguage();
  const ratio =
    overview.monthIncome > 0n
      ? (overview.monthExpense * 100n) / overview.monthIncome
      : null;
  // Only the month's own figures: an older read may still hold last month's.
  const read = insights?.month === month ? insights : undefined;
  const income =
    read &&
    monthComparison(
      read.income.total,
      read.income.previousTotal,
      month,
      'up',
      language,
    );
  const spending =
    read &&
    monthComparison(
      read.spending.total,
      read.spending.previousTotal,
      month,
      'down',
      language,
    );
  const flow = lines ? read?.cashFlow.slice(-TREND_POINTS) : undefined;
  return (
    <>
      <FigureCard
        label={copy.incomeOfMonth(month)}
        Icon={ArrowUpRight}
        value={overview.monthIncome}
        line={
          flow ? (
            <TrendLine
              values={flow.map((each) => each.income)}
              tone="success"
              className="ml-auto"
            />
          ) : null
        }
      >
        {income ? (
          <ComparisonLine comparison={income} />
        ) : read ? (
          incomeBreakdown(read.income.categories, language)
        ) : null}
      </FigureCard>
      <FigureCard
        label={copy.expenseOfMonth(month)}
        Icon={ArrowDownLeft}
        value={overview.monthExpense}
        line={
          flow ? (
            <TrendLine
              values={flow.map((each) => each.expense)}
              tone="primary"
              className="ml-auto"
            />
          ) : null
        }
      >
        {spending ? (
          <ComparisonLine comparison={spending} />
        ) : (
          <>
            {ratio === null ? null : (
              <>
                <Badge tone="plain">{ratio.toString()}%</Badge>
                <span>{copy.incomeShare}</span>
                <span aria-hidden="true">·</span>
              </>
            )}
            <span>{daysLeftText(today, language)}</span>
          </>
        )}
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
  const copy = useCopy(OVERVIEW_COPY);
  const cards = [
    { label: copy.incomeOfMonth(month), Icon: ArrowUpRight },
    { label: copy.expenseOfMonth(month), Icon: ArrowDownLeft },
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
  on_pace: { tone: 'success', text: 'onPace' },
  ahead: { tone: 'warning', text: 'aheadOfPace' },
  over: { tone: 'warning', text: 'overPlan' },
} as const;

function BudgetLeftCard({
  budget,
  points,
}: {
  budget: BlockData<BudgetView>;
  points: OverviewInsights['trends']['budget'] | undefined;
}) {
  const copy = useCopy(OVERVIEW_COPY);
  const language = useLanguage();
  const figure = budget.data ? budgetLeft(budget.data) : null;
  return (
    <FigureCard
      label={copy.budgetLeft}
      Icon={ChartPie}
      value={figure?.left}
      line={
        points ? (
          <TrendLine
            values={points.map((each) => each.left)}
            tone="primary"
            className="ml-auto"
          />
        ) : null
      }
    >
      {figure ? (
        <>
          <Badge tone={PACE_BADGE[figure.state].tone}>
            {copy[PACE_BADGE[figure.state].text]}
          </Badge>
          <span className="tabular-nums">
            {copy.perDay(compactMoney(figure.perDay, language))}
          </span>
        </>
      ) : budget.data ? (
        <span>{copy.noPlanShort}</span>
      ) : budget.failed ? (
        <BlockError message={copy.jarsError} onRetry={budget.retry} />
      ) : (
        <BlockSkeleton label={copy.jarsLoading} className="flex-1" />
      )}
    </FigureCard>
  );
}

function DebtCard({
  debts,
  insights,
}: {
  debts: BlockData<DebtsView>;
  /** Of this month only. */
  insights: OverviewInsights | undefined;
}) {
  const copy = useCopy(OVERVIEW_COPY);
  const language = useLanguage();
  const owing = debts.data?.debts.filter((each) => each.owed > 0n).length;
  // Without a debt every point is 0, which says nothing.
  const points =
    debts.data && debts.data.debts.length > 0
      ? insights?.trends.debt
      : undefined;
  const comparison =
    points && debtComparison(points, insights!.month, language);
  return (
    <FigureCard
      label={copy.debtOwed}
      Icon={CreditCard}
      value={debts.data?.totals.owed}
      line={
        points ? (
          <TrendLine
            values={points.map((each) => each.owed)}
            tone="primary"
            className="ml-auto"
          />
        ) : null
      }
    >
      {comparison ? <ComparisonLine comparison={comparison} /> : null}
      {debts.data ? (
        <span>{owing ? copy.debtCount(owing) : copy.noDebts}</span>
      ) : debts.failed ? (
        <BlockError message={copy.debtsError} onRetry={debts.retry} />
      ) : (
        <BlockSkeleton label={copy.debtsLoading} className="flex-1" />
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
  const read = insights?.month === month ? insights : undefined;
  return (
    <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
      {overview ? (
        <MonthCards
          overview={overview}
          insights={insights}
          month={month}
          today={today}
          lines
        />
      ) : (
        <UnreadMonthCards month={month} error={readError} />
      )}
      <BudgetLeftCard budget={budget} points={read?.trends.budget} />
      <DebtCard debts={debts} insights={read} />
    </div>
  );
}
