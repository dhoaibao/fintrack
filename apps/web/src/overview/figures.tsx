/** The hero and the two month cards: S-Overview-Desktop:30-51, mobile:24-32. */
import type { Overview, OverviewInsights } from '@fintrack/shared';
import { AmountText, Card, Skeleton, cn } from '@fintrack/ui';
import {
  ArrowDownLeft,
  ArrowDownRight,
  ArrowLeftRight,
  ArrowUpRight,
  Plus,
  Sparkle,
  type LucideIcon,
} from 'lucide-react';
import { formatMonthChipLabel, formatShortMonth } from '../lib/date.js';
import { useTransactionModal } from '../transactions/add-transaction-context.js';
import { AssetsChart } from './assets-chart.js';
import type { BlockData } from './block-parts.js';
import { OVERVIEW_COPY, daysLeftText, incomeBreakdown } from './copy.js';

function HeroAction({
  Icon,
  label,
  onClick,
  main = false,
}: {
  Icon: LucideIcon;
  label: string;
  onClick: () => void;
  main?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex cursor-pointer flex-col items-center gap-2 rounded-lg outline-hidden focus-visible:shadow-button-ring"
    >
      <span
        className={cn(
          'flex size-13 items-center justify-center rounded-full lg:size-14',
          main ? 'bg-card text-brand-600' : 'bg-brand-700 text-hero-foreground',
        )}
      >
        <Icon aria-hidden="true" className="size-[22px]" strokeWidth={2.2} />
      </span>
      <span className="text-small font-semibold text-hero-foreground">
        {label}
      </span>
    </button>
  );
}

/** What this month changed, as the white pill under the total says it. */
function MonthChange({ net }: { net: bigint }) {
  const Arrow = net >= 0n ? ArrowUpRight : ArrowDownRight;
  return (
    <span className="inline-flex h-8 items-center gap-1.5 self-start rounded-full bg-card px-3.5 text-small font-bold text-brand-700 tabular-nums">
      <Arrow aria-hidden="true" className="size-3.5" strokeWidth={2.6} />
      <AmountText
        amount={net < 0n ? -net : net}
        kind={net > 0n ? 'income' : net < 0n ? 'expense' : 'balance'}
        currencyTone="muted"
        size={15}
        className="text-small font-bold text-brand-700"
      />
      <span>{OVERVIEW_COPY.thisMonth}</span>
    </span>
  );
}

export function Hero({
  overview,
  insights,
  phone,
  className,
}: {
  overview: Overview;
  /** The chart's months; the phone artboard draws no chart. */
  insights: BlockData<OverviewInsights>;
  phone: boolean;
  className?: string;
}) {
  const { openAddTransaction, openQuickAdd } = useTransactionModal();

  return (
    <Card
      tone="hero"
      padding="none"
      className={cn(
        'flex flex-wrap gap-x-8 gap-y-5 rounded-xl px-5 py-[22px] lg:rounded-2xl lg:px-9 lg:py-8',
        className,
      )}
    >
      <div className="flex flex-none flex-col justify-between gap-5 lg:gap-6">
        <div className="flex flex-col gap-2">
          <span className="text-legacy-body font-semibold text-hero-label">
            {OVERVIEW_COPY.totalAssets}
          </span>
          <AmountText
            amount={overview.totalAssets}
            kind="balance"
            currencyTone="hero"
            size={phone ? 36 : 52}
          />
          <MonthChange net={overview.monthIncome - overview.monthExpense} />
        </div>
        <div className="flex items-center gap-6">
          <HeroAction
            main
            Icon={Plus}
            label={OVERVIEW_COPY.add}
            onClick={() => openAddTransaction('expense')}
          />
          <HeroAction
            Icon={ArrowLeftRight}
            label={OVERVIEW_COPY.transfer}
            onClick={() => openAddTransaction('transfer')}
          />
          <HeroAction
            Icon={Sparkle}
            label={OVERVIEW_COPY.quickAdd}
            onClick={() => openQuickAdd()}
          />
        </div>
      </div>

      {phone ? null : insights.data ? (
        <AssetsChart series={insights.data.assets} />
      ) : insights.failed ? (
        <div className="flex min-w-60 flex-1 flex-col items-center justify-center gap-3">
          <p role="alert" className="text-body-sm font-semibold">
            {OVERVIEW_COPY.chartError}
          </p>
          <button
            type="button"
            onClick={insights.retry}
            aria-label={`${OVERVIEW_COPY.retry}: ${OVERVIEW_COPY.chartError}`}
            className="inline-flex h-11 cursor-pointer items-center rounded-full bg-card px-5 text-body-sm font-bold text-brand-700 outline-hidden focus-visible:shadow-button-ring"
          >
            {OVERVIEW_COPY.retry}
          </button>
        </div>
      ) : (
        <div
          role="status"
          aria-label={OVERVIEW_COPY.chartLoading}
          className="flex min-w-60 flex-1 flex-col justify-end"
        >
          <Skeleton className="h-[140px] rounded-lg opacity-30" />
        </div>
      )}
    </Card>
  );
}

export function MonthCards({
  overview,
  insights,
  month,
  today,
  phone,
  className,
}: {
  overview: Overview;
  insights: OverviewInsights | undefined;
  /** `YYYY-MM` on the workspace's clock. */
  month: string;
  today: string;
  phone: boolean;
  className?: string;
}) {
  const label = phone
    ? formatShortMonth(month)
    : formatMonthChipLabel(month).toLowerCase();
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
    <div
      className={cn('grid grid-cols-2 gap-2.5 lg:flex lg:flex-col', className)}
    >
      <Card
        tone="income"
        padding="none"
        className="flex flex-col justify-between gap-1 rounded-lg px-4 py-3.5 lg:flex-1 lg:gap-2 lg:rounded-xl lg:p-6"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-small font-bold text-tint-green-fg lg:text-body-sm">
            Thu {label}
          </span>
          {phone ? null : (
            <span className="flex size-10 items-center justify-center rounded-full bg-card text-success-fg">
              <ArrowUpRight
                aria-hidden="true"
                className="size-[18px]"
                strokeWidth={2.4}
              />
            </span>
          )}
        </div>
        <AmountText
          amount={overview.monthIncome}
          currencyTone="income"
          size={phone ? 20 : 30}
        />
        {!phone && sources ? (
          <span className="text-small font-semibold text-tint-green-fg">
            {sources}
          </span>
        ) : null}
      </Card>

      <Card
        padding="none"
        className="flex flex-col justify-between gap-1.5 rounded-lg px-4 py-3.5 lg:flex-1 lg:gap-2 lg:rounded-xl lg:p-6"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-small font-bold text-ink-600 lg:text-body-sm">
            Chi {label}
          </span>
          {phone ? null : (
            <span className="flex size-10 items-center justify-center rounded-full bg-ink-100 text-ink-900">
              <ArrowDownLeft
                aria-hidden="true"
                className="size-[18px]"
                strokeWidth={2.4}
              />
            </span>
          )}
        </div>
        <AmountText
          amount={overview.monthExpense}
          currencyTone="muted"
          size={phone ? 20 : 30}
        />
        {phone ? null : (
          <>
            {ratio === null ? null : (
              <div
                aria-hidden="true"
                className="h-2.5 overflow-hidden rounded-full bg-ink-100"
              >
                <div
                  className="h-full rounded-full bg-ink-900"
                  style={{ width: `${ratio > 100n ? 100n : ratio}%` }}
                />
              </div>
            )}
            <span className="text-small font-semibold text-ink-500">
              {ratio === null ? '' : `${ratio}% thu nhập · `}
              {daysLeftText(today)}
            </span>
          </>
        )}
      </Card>
    </div>
  );
}
