/**
 * S01, the full overview (ADR-039): S-Overview-Desktop on a wide screen and
 * S-Overview-Mobile on a phone. Each block reads, loads, and fails by itself.
 */
import { Button, Card, Skeleton, cn } from '@fintrack/ui';
import { Link } from '@tanstack/react-router';
import {
  CalendarDays,
  ChartPie,
  ChevronRight,
  Pencil,
  Plus,
  RotateCcw,
  Target,
} from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { useBudgetQuery } from '../budget/queries.js';
import { GOALS_PATH } from '../goals/path.js';
import { useGoalsQuery } from '../goals/queries.js';
import { ApiRequestError } from '../lib/api.js';
import { authClient } from '../lib/auth-client.js';
import {
  formatFullDateInZone,
  formatMonthTitle,
  formatTimeInZone,
  getCurrentYearMonth,
  getTodayIsoDate,
} from '../lib/date.js';
import {
  useActiveWorkspace,
  useCategoriesQuery,
  useOverviewInsightsQuery,
  useOverviewQuery,
  useRecentTransactionsQuery,
  useWalletsQuery,
} from '../lib/workspace.js';
import {
  BLOCK_TITLE,
  BlockError,
  BlockSkeleton,
  MORE_LINK,
  MoreLinkText,
  blockData,
  type BlockData,
} from '../overview/block-parts.js';
import { CategoriesBody, monthTitle } from '../overview/categories-block.js';
import {
  OVERVIEW_COPY,
  compactMoney,
  greeting,
  sharePercent,
  shortDay,
} from '../overview/copy.js';
import { CustomizeOverlay } from '../overview/customize-overlay.js';
import { Hero, MonthCards } from '../overview/figures.js';
import { GoalsBody, allGoals } from '../overview/goals-block.js';
import { JarsBlock } from '../overview/jars-block.js';
import { useOverviewLayout } from '../overview/layout-store.js';
import { MoreRows, type MoreRow } from '../overview/more-rows.js';
import { SuggestionCard } from '../overview/suggestion-card.js';
import {
  RecentBlock,
  TodayBlock,
  type RowNames,
} from '../overview/transactions-block.js';
import { UpcomingBody, upcomingSummary } from '../overview/upcoming-block.js';
import {
  categoryColors,
  categorySegments,
  weight,
} from '../overview/visuals.js';
import { useTransactionModal } from '../transactions/add-transaction-context.js';
import { useIsMobileViewport } from '../transactions/transaction-detail.js';
import { EmptyTransactions } from '../transactions/empty-transactions.js';

function OverviewSkeleton({ phone }: { phone: boolean }) {
  return (
    <div
      aria-label={OVERVIEW_COPY.loading}
      className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:gap-5"
    >
      <Skeleton
        className={cn(
          'rounded-2xl lg:col-span-8',
          phone ? 'h-[220px]' : 'h-[260px]',
        )}
      />
      <div className="grid grid-cols-2 gap-2.5 lg:col-span-4 lg:grid-cols-1 lg:gap-5">
        <Skeleton className="h-[90px] rounded-xl lg:h-[120px]" />
        <Skeleton className="h-[90px] rounded-xl lg:h-[120px]" />
      </div>
    </div>
  );
}

/** A white card of the lower rows, which fills its place in the row. */
function BlockCard({
  title,
  aside,
  className,
  children,
}: {
  title: string;
  aside?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section aria-label={title} className={cn('flex flex-col', className)}>
      <Card padding="none" className="flex min-w-0 flex-1 flex-col gap-2 p-7">
        <div className="flex items-center justify-between gap-3">
          <h2 className={BLOCK_TITLE}>{title}</h2>
          {aside}
        </div>
        {children}
      </Card>
    </section>
  );
}

export function OverviewPage() {
  const { data: session } = authClient.useSession();
  const { openAddTransaction } = useTransactionModal();
  const displayName = session?.user?.name?.trim() || 'bạn';
  const phone = useIsMobileViewport();
  const [customizing, setCustomizing] = useState(false);

  const workspace = useActiveWorkspace();
  const { userId, workspaceId, timezone } = workspace;
  const layout = useOverviewLayout(userId, workspaceId);

  const overviewQuery = useOverviewQuery(workspaceId, timezone);
  const insightsQuery = useOverviewInsightsQuery(workspaceId);
  const walletsQuery = useWalletsQuery(workspaceId);
  const categoriesQuery = useCategoriesQuery(workspaceId);
  const budgetQuery = useBudgetQuery(workspaceId ?? undefined);
  const goalsQuery = useGoalsQuery(userId, workspaceId);
  const currentMonth = getCurrentYearMonth(timezone);
  // The phone shows today's rows only, which `/overview` already holds.
  const recentQuery = useRecentTransactionsQuery(
    phone ? null : workspaceId,
    currentMonth,
  );

  const today = getTodayIsoDate(timezone);
  const hour = Number(
    formatTimeInZone(new Date().toISOString(), timezone).slice(0, 2),
  );

  const insights = blockData(insightsQuery);
  const categories = blockData(categoriesQuery);
  const goals = blockData(goalsQuery);

  const walletById = useMemo(
    () => new Map((walletsQuery.data ?? []).map((w) => [w.id, w])),
    [walletsQuery.data],
  );
  const categoryById = useMemo(
    () => new Map((categoriesQuery.data ?? []).map((c) => [c.id, c])),
    [categoriesQuery.data],
  );
  const names: BlockData<RowNames> = {
    data:
      walletsQuery.data && categoriesQuery.data
        ? { categoryById, walletById, timezone }
        : undefined,
    failed:
      (!walletsQuery.data && walletsQuery.isError) ||
      (!categoriesQuery.data && categoriesQuery.isError),
    retry: () => {
      if (!walletsQuery.data) void walletsQuery.refetch();
      if (!categoriesQuery.data) void categoriesQuery.refetch();
    },
  };

  // Rows of an older read are never shown as today's while a new one runs.
  const overviewLoading =
    overviewQuery.isLoading ||
    (overviewQuery.isStale && overviewQuery.isFetching);
  const overview = overviewQuery.data;
  const monthEmpty =
    overview !== undefined &&
    overview.monthIncome === 0n &&
    overview.monthExpense === 0n &&
    overview.todayTransactions.length === 0;

  const suggestion = insights.data?.suggestions.find(
    (each) => !layout.dismissed.includes(each.key),
  );
  const suggestionBlock = !layout.isShown('suggestion') ? null : suggestion ? (
    <SuggestionCard
      suggestion={suggestion}
      phone={phone}
      onLater={() => layout.dismiss(suggestion.key)}
    />
  ) : insights.failed ? (
    <BlockError
      message={OVERVIEW_COPY.suggestionError}
      onRetry={insights.retry}
      className="flex-none p-4"
    />
  ) : null;

  const goalsLink = (
    <Link to={GOALS_PATH} className={MORE_LINK}>
      <MoreLinkText>{OVERVIEW_COPY.goalsLink}</MoreLinkText>
    </Link>
  );
  const upcomingBadge = insights.data?.upcoming.payments.length ? (
    <span className="inline-flex h-7 items-center rounded-full bg-ink-100 px-3 text-small font-bold whitespace-nowrap text-ink-900 tabular-nums">
      {upcomingSummary(insights.data.upcoming)}
    </span>
  ) : null;

  /** The transactions block, which both layouts fill from `/overview`. */
  function transactionsBlock() {
    if (overviewLoading) {
      return (
        <BlockSkeleton
          label={OVERVIEW_COPY.transactionsLoading}
          className={phone ? undefined : 'min-h-[420px]'}
        />
      );
    }
    if (!overview) {
      return (
        <BlockError
          message={OVERVIEW_COPY.transactionsError}
          onRetry={() => void overviewQuery.refetch()}
        />
      );
    }
    if (!phone) {
      return (
        <RecentBlock
          todays={overview.todayTransactions}
          list={blockData({
            // As with today's rows, an older read is not shown meanwhile.
            data:
              recentQuery.isStale && recentQuery.isFetching
                ? undefined
                : recentQuery.data,
            isError: recentQuery.isError,
            refetch: recentQuery.refetch,
          })}
          names={names}
          today={today}
          monthEmpty={monthEmpty}
        />
      );
    }
    return monthEmpty ? (
      <EmptyTransactions />
    ) : (
      <TodayBlock transactions={overview.todayTransactions} names={names} />
    );
  }

  function figures() {
    if (overviewLoading) return <OverviewSkeleton phone={phone} />;
    if (!overview) {
      const cause = overviewQuery.error;
      return (
        <BlockError
          message={
            cause instanceof ApiRequestError
              ? cause.userMessage
              : OVERVIEW_COPY.loadError
          }
          onRetry={() => void overviewQuery.refetch()}
        />
      );
    }
    return (
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:gap-5">
        <Hero
          overview={overview}
          insights={insights}
          phone={phone}
          className="lg:col-span-8"
        />
        <MonthCards
          overview={overview}
          insights={insights.data}
          month={currentMonth}
          today={today}
          phone={phone}
          className="lg:col-span-4 lg:gap-5"
        />
      </div>
    );
  }

  function phoneRows(): MoreRow[] {
    const rows: MoreRow[] = [];
    const pending = (failed: boolean) =>
      failed ? OVERVIEW_COPY.rowError : OVERVIEW_COPY.rowLoading;

    if (layout.isShown('categories')) {
      const spending = insights.data?.spending;
      const segments =
        spending && categories.data
          ? categorySegments(
              spending.categories,
              categoryColors(categories.data),
            )
          : [];
      const failed =
        (!insights.data && insights.failed) ||
        (!categories.data && categories.failed);
      const top = segments[0];
      rows.push({
        id: 'categories',
        title: OVERVIEW_COPY.categoriesTitle,
        Icon: ChartPie,
        tint: 'bg-tint-blue-bg text-tint-blue-fg',
        summary: !spending
          ? pending(failed)
          : top
            ? `${top.name} nhiều nhất · ${sharePercent(top.amount, spending.total)}%`
            : OVERVIEW_COPY.categoriesEmpty,
        value: spending ? compactMoney(spending.total) : '',
        extra:
          spending && segments.length > 0 ? (
            <span aria-hidden="true" className="flex h-2.5 w-full gap-[3px]">
              {segments.map((each) => (
                <span
                  key={each.key}
                  className={cn('min-w-1 rounded-[4px]', each.color)}
                  style={{
                    flex: `${weight(each.amount, spending.total)} 1 0`,
                  }}
                />
              ))}
            </span>
          ) : null,
        failed,
        body: (
          <CategoriesBody
            insights={insights}
            categories={categories}
            withTotal={false}
          />
        ),
      });
    }

    if (layout.isShown('goals')) {
      const list = goals.data ? allGoals(goals.data) : [];
      const behind = list.filter((each) => each.status === 'behind').length;
      rows.push({
        id: 'goals',
        title: OVERVIEW_COPY.goalsTitle,
        Icon: Target,
        tint: 'bg-tint-green-bg text-tint-green-fg',
        summary: !goals.data
          ? pending(goals.failed)
          : list.length === 0
            ? OVERVIEW_COPY.goalsEmpty
            : `${list.length} mục tiêu${behind > 0 ? ` · ${behind} cần góp thêm` : ''}`,
        value:
          goals.data && list.length > 0
            ? compactMoney(
                goals.data.totals.saved < 0n ? 0n : goals.data.totals.saved,
              )
            : '',
        failed: goals.failed,
        body: (
          <>
            <GoalsBody goals={goals} />
            {goalsLink}
          </>
        ),
      });
    }

    if (layout.isShown('upcoming')) {
      const upcoming = insights.data?.upcoming;
      const first = upcoming?.payments[0];
      rows.push({
        id: 'upcoming',
        title: OVERVIEW_COPY.upcomingTitle,
        Icon: CalendarDays,
        tint: 'bg-tint-amber-bg text-tint-amber-fg',
        summary: !upcoming
          ? pending(insights.failed)
          : first
            ? `${first.name} · ${shortDay(first.dueOn)}`
            : 'Không có khoản nào trong 14 ngày',
        value: upcoming && first ? compactMoney(upcoming.total) : '',
        failed: !insights.data && insights.failed,
        body: <UpcomingBody insights={insights} today={today} />,
      });
    }
    return rows;
  }

  function phoneLayout() {
    const rows = phoneRows();
    return (
      <>
        {figures()}
        {layout.isShown('jars') ? (
          <JarsBlock budget={blockData(budgetQuery)} phone />
        ) : null}
        {suggestionBlock}
        {layout.isShown('transactions') ? transactionsBlock() : null}
        {rows.length > 0 ? <MoreRows rows={rows} /> : null}
        <button
          type="button"
          onClick={() => setCustomizing(true)}
          className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg bg-card p-4 text-left outline-hidden focus-visible:shadow-button-ring"
        >
          <span className="flex size-11 flex-none items-center justify-center rounded-full bg-ink-100 text-ink-900">
            <Pencil
              aria-hidden="true"
              className="size-[18px]"
              strokeWidth={2}
            />
          </span>
          <span className="flex-1 text-body-sm text-ink-700">
            {OVERVIEW_COPY.customizeRow}
          </span>
          <ChevronRight
            aria-hidden="true"
            className="size-[18px] text-ink-500"
            strokeWidth={2.4}
          />
        </button>
      </>
    );
  }

  function desktopLayout() {
    const transactions = layout.isShown('transactions');
    const side = layout.isShown('categories') || suggestionBlock !== null;
    const showGoals = layout.isShown('goals');
    const showUpcoming = layout.isShown('upcoming');

    return (
      <>
        {figures()}
        {layout.isShown('jars') ? (
          <div className="pt-2">
            <JarsBlock budget={blockData(budgetQuery)} phone={false} />
          </div>
        ) : null}

        {transactions || side ? (
          <div className="grid grid-cols-12 items-stretch gap-5">
            {transactions ? (
              <div
                data-block="transactions"
                className={cn(
                  'flex min-w-0 flex-col',
                  side ? 'col-span-7' : 'col-span-12',
                )}
              >
                {transactionsBlock()}
              </div>
            ) : null}
            {side ? (
              <div
                data-block="side"
                className={cn(
                  'flex min-w-0 flex-col gap-5',
                  transactions ? 'col-span-5' : 'col-span-12',
                )}
              >
                {layout.isShown('categories') ? (
                  <section
                    aria-label={OVERVIEW_COPY.categoriesTitle}
                    className="flex flex-1 flex-col"
                  >
                    <Card
                      padding="none"
                      className="flex min-w-0 flex-1 flex-col gap-1 p-7"
                    >
                      <h2 className="text-body-sm font-semibold text-ink-500">
                        {monthTitle(insights.data?.month)}
                      </h2>
                      <CategoriesBody
                        insights={insights}
                        categories={categories}
                      />
                    </Card>
                  </section>
                ) : null}
                {suggestionBlock}
              </div>
            ) : null}
          </div>
        ) : null}

        {showGoals || showUpcoming ? (
          <div className="grid grid-cols-12 items-stretch gap-5">
            {showGoals ? (
              <div
                data-block="goals"
                className={cn(
                  'flex min-w-0 flex-col',
                  showUpcoming ? 'col-span-7' : 'col-span-12',
                )}
              >
                <BlockCard
                  title={OVERVIEW_COPY.goalsTitle}
                  aside={goalsLink}
                  className="flex-1"
                >
                  <GoalsBody goals={goals} />
                </BlockCard>
              </div>
            ) : null}
            {showUpcoming ? (
              <div
                data-block="upcoming"
                className={cn(
                  'flex min-w-0 flex-col',
                  showGoals ? 'col-span-5' : 'col-span-12',
                )}
              >
                <BlockCard
                  title={OVERVIEW_COPY.upcomingTitle}
                  aside={upcomingBadge}
                  className="flex-1"
                >
                  <UpcomingBody insights={insights} today={today} />
                </BlockCard>
              </div>
            ) : null}
          </div>
        ) : null}
      </>
    );
  }

  const title = `${greeting(hour)}, ${displayName}`;

  return (
    <section className="flex flex-col gap-4 lg:gap-5">
      {phone ? (
        // The shell's header greets on a phone, for every screen.
        <h1 className="sr-only">{title}</h1>
      ) : (
        <div className="flex flex-wrap items-end justify-between gap-4 px-1">
          <div className="flex min-w-0 flex-col gap-0.5">
            <span className="text-body-sm font-semibold text-ink-600">
              {formatFullDateInZone(timezone)}
            </span>
            <h1 className="text-legacy-h1 font-bold tracking-[-0.03em] break-words">
              {title}
            </h1>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCustomizing(true)}
              className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-full bg-card px-[18px] text-body-sm font-bold whitespace-nowrap text-ink-900 outline-hidden hover:bg-ink-50 focus-visible:shadow-button-ring"
            >
              <Pencil
                aria-hidden="true"
                className="size-4.5"
                strokeWidth={2.6}
              />
              {OVERVIEW_COPY.customize}
            </button>
            <span className="inline-flex h-11 items-center rounded-full bg-card px-[18px] text-body-sm font-bold whitespace-nowrap text-ink-900">
              {formatMonthTitle(currentMonth)}
            </span>
            <Button
              variant="primary"
              size="md"
              onClick={() => openAddTransaction('expense')}
              className="h-11 px-5 font-bold"
            >
              <Plus aria-hidden="true" className="size-4.5" strokeWidth={2.6} />
              {OVERVIEW_COPY.addTransaction}
            </Button>
          </div>
        </div>
      )}

      {workspace.isLoading ? (
        <OverviewSkeleton phone={phone} />
      ) : workspace.error && !workspaceId ? (
        <Card className="flex flex-col items-center gap-3 p-6 text-center">
          <p
            role="alert"
            className="text-legacy-body font-semibold text-ink-900"
          >
            {workspace.error instanceof ApiRequestError
              ? workspace.error.userMessage
              : OVERVIEW_COPY.loadError}
          </p>
          <Button
            variant="secondary"
            size="md"
            onClick={() => void workspace.refetch()}
            className="h-11"
          >
            <RotateCcw
              aria-hidden="true"
              className="size-4"
              strokeWidth={2.2}
            />
            {OVERVIEW_COPY.retry}
          </Button>
        </Card>
      ) : !workspaceId ? null : phone ? (
        phoneLayout()
      ) : (
        desktopLayout()
      )}

      <CustomizeOverlay
        open={customizing}
        phone={phone}
        isShown={layout.isShown}
        onChange={layout.setShown}
        onClose={() => setCustomizing(false)}
      />
    </section>
  );
}
