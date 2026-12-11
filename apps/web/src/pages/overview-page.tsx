/**
 * S01, the overview (ADR-039, ADR-048): the wide screen of Main from 768px and
 * the phone of S01-Overview-Mobile below. Each block reads, loads, and fails by
 * itself.
 */
import type { Wallet } from '@fintrack/shared';
import { Button, Card, Skeleton, cn, useCopy, useLanguage } from '@fintrack/ui';
import {
  CalendarDays,
  ChartPie,
  ChevronRight,
  Pencil,
  Target,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { useAiProvidersQuery } from '../ai-providers/queries.js';
import { useBudgetQuery } from '../budget/queries.js';
import { useDebtsQuery } from '../debts/queries.js';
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
import { PHONE_QUERY, useMediaQuery } from '../lib/use-media-query.js';
import {
  useActiveWorkspace,
  useCategoriesQuery,
  useGettingStartedQuery,
  useOverviewInsightsQuery,
  useOverviewQuery,
  useRecentTransactionsQuery,
  useWalletsQuery,
} from '../lib/workspace.js';
import { pickableWallets } from '../lib/wallets.js';
import { CashFlowCard } from '../overview/assets-chart.js';
import {
  GettingStartedCard,
  gettingStartedSteps,
} from '../overview/getting-started.js';
import {
  BlockCard,
  BlockError,
  BlockSkeleton,
  blockData,
  type BlockData,
} from '../overview/block-parts.js';
import {
  CategoriesBody,
  CategoriesCard,
  CategoryBar,
} from '../overview/categories-block.js';
import {
  OVERVIEW_COPY,
  compactMoney,
  greeting,
  sharePercent,
  shortDay,
} from '../overview/copy.js';
import { CustomizeOverlay } from '../overview/customize-overlay.js';
import {
  FigureCards,
  MonthCards,
  TotalAssets,
  totalLabel,
  type ReadError,
} from '../overview/figures.js';
import {
  GoalsBody,
  GoalsCard,
  GoalsLink,
  allGoals,
} from '../overview/goals-block.js';
import { OverviewHeader, PhoneBand } from '../overview/header.js';
import { JarsBlock } from '../overview/jars-block.js';
import { useOverviewLayout } from '../overview/layout-store.js';
import { MoreRows, type MoreRow } from '../overview/more-rows.js';
import { SuggestionCard } from '../overview/suggestion-card.js';
import {
  RecentBlock,
  TodayBlock,
  type RowNames,
} from '../overview/transactions-block.js';
import { UpcomingBody } from '../overview/upcoming-block.js';
import { categoryColors, categorySegments } from '../overview/visuals.js';
import { movesOf, WalletActions, WalletBlock } from '../overview/wallets.js';
import { WalletForm } from '../wallets/wallet-form.js';
import { EmptyTransactions } from '../transactions/empty-transactions.js';

function FigureSkeletons() {
  return (
    <div
      data-testid="figures-loading"
      className="grid grid-cols-2 gap-4 xl:grid-cols-4"
    >
      <Skeleton className="h-28 rounded-card" />
      <Skeleton className="h-28 rounded-card" />
      <Skeleton className="h-28 rounded-card max-md:hidden" />
      <Skeleton className="h-28 rounded-card max-md:hidden" />
    </div>
  );
}

/** The figures of a phone, whose total waits in the band. */
function MonthSkeleton() {
  const copy = useCopy(OVERVIEW_COPY);
  return (
    <div aria-label={copy.loading}>
      <FigureSkeletons />
    </div>
  );
}

/** While the workspace is read, in the order that the wide screen loads in. */
function WideSkeleton({ wallets }: { wallets: BlockData<readonly Wallet[]> }) {
  const copy = useCopy(OVERVIEW_COPY);
  return (
    <div aria-label={copy.loading} className="flex flex-col gap-6">
      <div className="flex flex-col gap-3.5">
        <Skeleton className="h-20 rounded-card" />
        <WalletBlock wallets={wallets} phone={false} />
      </div>
      <FigureSkeletons />
    </div>
  );
}

function ReadFailed({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  const copy = useCopy(OVERVIEW_COPY);
  return (
    <Card className="flex flex-col items-center gap-3 p-6 text-center">
      <p role="alert" className="text-body text-text">
        {message}
      </p>
      <Button
        variant="secondary"
        onClick={onRetry}
        className="max-md:h-11"
        aria-label={`${copy.retry}: ${message}`}
      >
        {copy.retry}
      </Button>
    </Card>
  );
}

export function OverviewPage() {
  const { data: session } = authClient.useSession();
  const copy = useCopy(OVERVIEW_COPY);
  const language = useLanguage();
  const displayName = session?.user?.name?.trim() || copy.you;
  const phone = useMediaQuery(PHONE_QUERY);
  const [customizing, setCustomizing] = useState(false);
  const [addingWallet, setAddingWallet] = useState(false);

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
  // A phone shows today's rows only, which `/overview` already holds, and no
  // figure of what is owed.
  const recentQuery = useRecentTransactionsQuery(
    phone ? null : workspaceId,
    currentMonth,
  );
  const debtsQuery = useDebtsQuery(userId, phone ? null : workspaceId);
  const gettingStartedQuery = useGettingStartedQuery(workspaceId);
  const providersQuery = useAiProvidersQuery(workspaceId);

  const today = getTodayIsoDate(timezone);
  const hour = Number(
    formatTimeInZone(new Date().toISOString(), timezone).slice(0, 2),
  );

  const insights = blockData(insightsQuery);
  // Only this month's: an older read may still hold last month's moves.
  const changes =
    insights.data?.month === currentMonth ? insights.data.changes : undefined;
  const moves = changes && movesOf(changes);
  const categories = blockData(categoriesQuery);
  const goals = blockData(goalsQuery);
  const budget = blockData(budgetQuery);
  // An archived wallet has no card, and no place in the count (ADR-066).
  const active = walletsQuery.data && pickableWallets(walletsQuery.data);
  // The total counts only these, and so does its label (ADR-065).
  const counted = active?.filter((wallet) => wallet.includeInNetWorth).length;
  const walletBlock = { ...blockData(walletsQuery), data: active };
  // Shown once the first read of all four has landed; a failed first read
  // hides it, and a later failed read keeps the last answer (ADR-083).
  const steps = gettingStartedSteps({
    wallets: active,
    transaction: gettingStartedQuery.data?.transaction,
    budget: budgetQuery.data,
    providers: providersQuery.data,
  });
  const gettingStarted = steps ? <GettingStartedCard steps={steps} /> : null;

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
  const shownOverview = overviewLoading ? undefined : overview;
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
      onLater={() => layout.dismiss(suggestion.key)}
    />
  ) : insights.failed ? (
    <BlockCard title={copy.suggestionTitle}>
      <BlockError message={copy.suggestionError} onRetry={insights.retry} />
    </BlockCard>
  ) : null;

  /** The transactions block, which both layouts fill from `/overview`. */
  function transactionsBlock() {
    if (overviewLoading || !overview) {
      return (
        <BlockCard title={phone ? copy.todayTitle : copy.recentTitle}>
          {overviewLoading ? (
            <BlockSkeleton label={copy.transactionsLoading} />
          ) : (
            <BlockError
              message={copy.transactionsError}
              onRetry={() => void overviewQuery.refetch()}
            />
          )}
        </BlockCard>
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

  const readError: ReadError = {
    message:
      overviewQuery.error instanceof ApiRequestError
        ? overviewQuery.error.userMessage
        : copy.loadError,
    retry: () => void overviewQuery.refetch(),
  };
  const readFailed = (
    <ReadFailed message={readError.message} onRetry={readError.retry} />
  );

  function phoneRows(): MoreRow[] {
    const rows: MoreRow[] = [];
    const pending = (failed: boolean) =>
      failed ? copy.rowError : copy.rowLoading;

    if (layout.isShown('categories')) {
      const spending = insights.data?.spending;
      const top =
        spending && categories.data
          ? categorySegments(
              spending.categories,
              categoryColors(categories.data),
              language,
            )[0]
          : undefined;
      const failed =
        (!insights.data && insights.failed) ||
        (!categories.data && categories.failed);
      rows.push({
        id: 'categories',
        title: copy.categoriesTitle,
        Icon: ChartPie,
        tint: 'bg-primary-soft text-primary',
        summary: !spending
          ? pending(failed)
          : top
            ? copy.topCategory(
                top.name,
                sharePercent(top.amount, spending.total),
              )
            : copy.categoriesEmpty,
        value: spending ? compactMoney(spending.total, language) : '',
        extra:
          insights.data && categories.data ? (
            // The row's summary says it in words.
            <span aria-hidden="true" className="flex w-full">
              <CategoryBar
                insights={insights.data}
                categories={categories.data}
              />
            </span>
          ) : null,
        failed,
        body: <CategoriesBody insights={insights} categories={categories} />,
      });
    }

    if (layout.isShown('goals')) {
      const list = goals.data ? allGoals(goals.data) : [];
      const behind = list.filter((each) => each.status === 'behind').length;
      rows.push({
        id: 'goals',
        title: copy.goalsTitle,
        Icon: Target,
        tint: 'bg-success-soft text-success',
        summary: !goals.data
          ? pending(goals.failed)
          : list.length === 0
            ? copy.goalsEmpty
            : copy.goalsSummary(list.length, behind),
        value:
          goals.data && list.length > 0
            ? compactMoney(
                goals.data.totals.saved < 0n ? 0n : goals.data.totals.saved,
                language,
              )
            : '',
        failed: goals.failed,
        body: (
          <>
            <GoalsBody goals={goals} />
            <GoalsLink />
          </>
        ),
      });
    }

    if (layout.isShown('upcoming')) {
      const upcoming = insights.data?.upcoming;
      const first = upcoming?.payments[0];
      rows.push({
        id: 'upcoming',
        title: copy.upcomingTitle,
        Icon: CalendarDays,
        tint: 'bg-warning-soft text-warning',
        summary: !upcoming
          ? pending(insights.failed)
          : first
            ? `${first.name} · ${shortDay(first.dueOn)}`
            : copy.upcomingNone,
        value: upcoming && first ? compactMoney(upcoming.total, language) : '',
        failed: !insights.data && insights.failed,
        body: <UpcomingBody insights={insights} today={today} />,
      });
    }
    return rows;
  }

  const customize = {
    open: customizing,
    isShown: layout.isShown,
    onChange: layout.setShown,
    onReset: layout.showAll,
    onOpenChange: setCustomizing,
  };

  function phoneContent() {
    const rows = phoneRows();
    return (
      <>
        <WalletBlock wallets={walletBlock} moves={moves} phone />
        {gettingStarted ? <div className="px-4">{gettingStarted}</div> : null}
        <div className="flex flex-col gap-3 px-4">
          {overviewLoading ? (
            <MonthSkeleton />
          ) : !overview ? (
            readFailed
          ) : (
            <>
              <div className="flex items-center justify-between gap-3 px-1">
                <h2 className="text-h2 text-text">{copy.thisMonthTitle}</h2>
                <span className="text-small font-semibold text-text-muted">
                  {formatMonthTitle(currentMonth, language)}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <MonthCards
                  overview={overview}
                  insights={insights.data}
                  month={currentMonth}
                  today={today}
                />
              </div>
            </>
          )}
          {suggestionBlock}
          {layout.isShown('jars') ? <JarsBlock budget={budget} phone /> : null}
          {layout.isShown('transactions') ? transactionsBlock() : null}
          {rows.length > 0 ? <MoreRows rows={rows} /> : null}
          <CustomizeOverlay
            {...customize}
            phone
            trigger={
              <button
                type="button"
                className="flex min-h-13 cursor-pointer items-center gap-3 rounded-card border border-border bg-surface p-4 text-left shadow-card outline-hidden focus-visible:shadow-halo-button"
              >
                <span
                  aria-hidden="true"
                  className="flex size-9 flex-none items-center justify-center rounded-icon bg-surface-2 text-text-2"
                >
                  <Pencil className="size-[17px]" strokeWidth={2} />
                </span>
                <span className="flex-1 text-body text-text">
                  {copy.customizeRow}
                </span>
                <ChevronRight
                  aria-hidden="true"
                  className="size-4 text-text-muted"
                  strokeWidth={2.4}
                />
              </button>
            }
          />
        </div>
      </>
    );
  }

  function wideContent() {
    const main = [
      layout.isShown('transactions') ? (
        <div key="transactions" data-block="transactions">
          {transactionsBlock()}
        </div>
      ) : null,
      layout.isShown('goals') ? (
        <div key="goals" data-block="goals">
          <GoalsCard goals={goals} />
        </div>
      ) : null,
    ];
    const side = [
      suggestionBlock ? <div key="suggestion">{suggestionBlock}</div> : null,
      layout.isShown('upcoming') ? (
        <div key="upcoming" data-block="upcoming">
          <BlockCard title={copy.upcomingTitle}>
            <UpcomingBody insights={insights} today={today} />
          </BlockCard>
        </div>
      ) : null,
      layout.isShown('jars') ? (
        <div key="jars" data-block="jars">
          <JarsBlock budget={budget} phone={false} />
        </div>
      ) : null,
      layout.isShown('categories') ? (
        <div key="categories" data-block="categories">
          <CategoriesCard insights={insights} categories={categories} />
        </div>
      ) : null,
    ];
    const hasSide = side.some((each) => each !== null);

    return (
      <>
        {gettingStarted}
        <div className="flex flex-col gap-3.5">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="min-w-0 flex-1">
              {overviewLoading ? (
                <div aria-label={copy.loading}>
                  <Skeleton className="h-20 rounded-card" />
                </div>
              ) : overview ? (
                <TotalAssets
                  overview={overview}
                  wallets={counted}
                  change={changes?.total}
                />
              ) : (
                readFailed
              )}
            </div>
            <WalletActions onAdd={() => setAddingWallet(true)} />
          </div>
          <WalletBlock wallets={walletBlock} moves={moves} phone={false} />
        </div>
        {overviewLoading ? (
          <FigureSkeletons />
        ) : (
          <FigureCards
            overview={overview}
            readError={readError}
            insights={insights.data}
            budget={budget}
            debts={blockData(debtsQuery)}
            month={currentMonth}
            today={today}
          />
        )}
        <div
          className={cn(
            'grid items-start gap-4',
            hasSide && 'xl:grid-cols-[minmax(0,1fr)_352px]',
          )}
        >
          <div data-block="main" className="flex min-w-0 flex-col gap-4">
            <CashFlowCard insights={insights} today={today} />
            {main}
          </div>
          {hasSide ? (
            <div data-block="side" className="flex min-w-0 flex-col gap-4">
              {side}
            </div>
          ) : null}
        </div>
      </>
    );
  }

  const hello = greeting(hour, language);
  const title = `${hello}, ${displayName}`;
  const workspaceFailed =
    workspace.error && !workspaceId ? (
      <ReadFailed
        message={
          workspace.error instanceof ApiRequestError
            ? workspace.error.userMessage
            : copy.loadError
        }
        onRetry={() => void workspace.refetch()}
      />
    ) : null;
  const waiting = workspace.isLoading;

  return phone ? (
    <div className="flex flex-col gap-4">
      <PhoneBand
        greeting={hello}
        name={displayName}
        overview={shownOverview}
        loading={waiting || overviewLoading}
        totalLabel={totalLabel(counted, language)}
        change={changes?.total}
      />
      {waiting ? (
        <>
          <WalletBlock wallets={walletBlock} phone />
          <div className="px-4">
            <MonthSkeleton />
          </div>
        </>
      ) : workspaceFailed ? (
        <div className="px-4">{workspaceFailed}</div>
      ) : workspaceId ? (
        phoneContent()
      ) : null}
    </div>
  ) : (
    <div className="flex flex-col gap-6">
      <OverviewHeader
        date={formatFullDateInZone(timezone, new Date(), language)}
        title={title}
        month={formatMonthTitle(currentMonth, language)}
        onCustomize={() => setCustomizing(true)}
      />
      {waiting ? (
        <WideSkeleton wallets={walletBlock} />
      ) : (
        (workspaceFailed ?? (workspaceId ? wideContent() : null))
      )}
      <CustomizeOverlay {...customize} phone={false} />
      {workspaceId ? (
        <WalletForm
          open={addingWallet}
          onOpenChange={setAddingWallet}
          workspaceId={workspaceId}
        />
      ) : null}
    </div>
  );
}
