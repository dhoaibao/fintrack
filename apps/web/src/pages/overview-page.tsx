import { AmountText, Button, Card, Skeleton, cn } from '@fintrack/ui';
import { Link } from '@tanstack/react-router';
import {
  ArrowDownLeft,
  ArrowDownRight,
  ArrowLeftRight,
  ArrowUpRight,
  ChevronRight,
  Plus,
  RotateCcw,
  Sparkle,
} from 'lucide-react';
import { useMemo } from 'react';
import { ApiRequestError } from '../lib/api.js';
import {
  formatFullDateInZone,
  formatMonthChipLabel,
  formatMonthTitle,
  formatShortMonth,
  formatTimeInZone,
  getCurrentYearMonth,
} from '../lib/date.js';
import { authClient } from '../lib/auth-client.js';
import {
  useActiveWorkspace,
  useCategoriesQuery,
  useOverviewQuery,
  useWalletsQuery,
} from '../lib/workspace.js';
import { useTransactionModal } from '../transactions/add-transaction-context.js';
import {
  getTransactionCategoryLabel,
  getTransactionDisplayTitle,
  getTransactionVisual,
  getTransactionWalletLabel,
} from '../transactions/category-visuals.js';
import { EmptyTransactions } from '../transactions/empty-transactions.js';

function OverviewSkeleton() {
  return (
    <div
      aria-label="Đang tải tổng quan"
      className="flex flex-col gap-4 lg:gap-5"
    >
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:gap-5">
        <Skeleton className="h-[220px] rounded-2xl lg:col-span-8 lg:h-[260px]" />
        <div className="grid grid-cols-2 gap-2.5 lg:col-span-4 lg:grid-cols-1 lg:gap-5">
          <Skeleton className="h-[90px] rounded-xl lg:h-[120px]" />
          <Skeleton className="h-[90px] rounded-xl lg:h-[120px]" />
        </div>
      </div>
      <Skeleton className="h-[220px] rounded-xl" />
    </div>
  );
}

export function OverviewPage() {
  const { data: session } = authClient.useSession();
  const { openAddTransaction, openQuickAdd } = useTransactionModal();
  const displayName = session?.user?.name?.trim() || 'bạn';

  const workspaceQuery = useActiveWorkspace();
  const workspaceId = workspaceQuery.workspaceId;
  const timezone = workspaceQuery.timezone;

  const overviewQuery = useOverviewQuery(workspaceId, timezone);
  const walletsQuery = useWalletsQuery(workspaceId);
  const categoriesQuery = useCategoriesQuery(workspaceId);

  const walletById = useMemo(
    () => new Map((walletsQuery.data ?? []).map((w) => [w.id, w])),
    [walletsQuery.data],
  );
  const categoryById = useMemo(
    () => new Map((categoriesQuery.data ?? []).map((c) => [c.id, c])),
    [categoriesQuery.data],
  );

  const currentMonthKey = getCurrentYearMonth(timezone);
  const monthTitle = formatMonthTitle(currentMonthKey);
  const monthChip = formatMonthChipLabel(currentMonthKey).toLowerCase();
  const shortMonth = formatShortMonth(currentMonthKey);
  const todayLabel = formatFullDateInZone(timezone);

  const isLoading =
    workspaceQuery.isLoading ||
    (workspaceId !== null &&
      (overviewQuery.isLoading ||
        (overviewQuery.isStale && overviewQuery.isFetching) ||
        walletsQuery.isLoading ||
        categoriesQuery.isLoading));

  const queryError =
    workspaceQuery.error ??
    overviewQuery.error ??
    walletsQuery.error ??
    categoriesQuery.error;

  const errorMessage =
    queryError instanceof ApiRequestError
      ? queryError.userMessage
      : queryError
        ? 'Không thể tải dữ liệu tổng quan lúc này.'
        : null;

  const overview = overviewQuery.data;

  const monthNet = overview ? overview.monthIncome - overview.monthExpense : 0n;
  const expenseRatioPct =
    overview && overview.monthIncome > 0n
      ? ((overview.monthExpense * 100n) / overview.monthIncome).toString()
      : null;

  const todaySummary = useMemo(() => {
    if (!overview) {
      return { absAmount: 0n, kind: 'balance' as const };
    }
    let income = 0n;
    let expense = 0n;
    for (const tx of overview.todayTransactions) {
      if (tx.kind === 'income') income += tx.amount;
      else if (tx.kind === 'expense') expense += tx.amount;
    }
    const net = income - expense;
    if (net > 0n) {
      return { absAmount: net, kind: 'income' as const };
    }
    if (net < 0n) {
      return { absAmount: -net, kind: 'expense' as const };
    }
    return { absAmount: 0n, kind: 'balance' as const };
  }, [overview]);

  const isMonthEmpty =
    overview !== undefined &&
    overview.monthIncome === 0n &&
    overview.monthExpense === 0n &&
    overview.todayTransactions.length === 0;

  return (
    <section className="flex flex-col gap-4 lg:gap-5">
      {/* Header: S-Overview-Desktop:22 */}
      <div className="flex flex-wrap items-end justify-between gap-4 px-1">
        <div className="flex flex-col gap-0.5">
          <span className="text-body-sm font-semibold text-ink-600">
            {todayLabel}
          </span>
          <h1 className="text-[28px] leading-9 font-bold tracking-[-0.03em] lg:text-h1">
            Xin chào, {displayName}
          </h1>
        </div>

        <div className="hidden items-center gap-2 lg:flex">
          <span className="inline-flex h-11 items-center rounded-full bg-card px-[18px] text-body-sm font-bold text-ink-900">
            {monthTitle}
          </span>
          <Button
            variant="primary"
            size="md"
            onClick={() => openAddTransaction('expense')}
            className="h-11 px-5 font-bold"
          >
            <Plus aria-hidden="true" className="size-4.5" strokeWidth={2.6} />
            Thêm giao dịch
          </Button>
        </div>
      </div>

      {isLoading ? (
        <OverviewSkeleton />
      ) : errorMessage ? (
        <Card className="flex flex-col items-center gap-3 p-6 text-center">
          <p className="text-body font-semibold text-ink-900">{errorMessage}</p>
          <Button
            variant="secondary"
            size="md"
            onClick={() => {
              void workspaceQuery.refetch();
              void overviewQuery.refetch();
              void walletsQuery.refetch();
              void categoriesQuery.refetch();
            }}
            className="h-11"
          >
            <RotateCcw
              aria-hidden="true"
              className="size-4"
              strokeWidth={2.2}
            />
            Thử lại
          </Button>
        </Card>
      ) : overview ? (
        <>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:gap-5">
            {/* Hero Tổng tài sản: S-Overview-Desktop:27, S-Overview-Mobile:23 */}
            <Card
              tone="hero"
              padding="none"
              className="flex flex-col justify-between gap-5 rounded-xl px-5 py-[22px] lg:col-span-8 lg:rounded-2xl lg:px-9 lg:py-8"
            >
              <div className="flex flex-col gap-2">
                <span className="text-body font-semibold text-hero-label">
                  Tổng tài sản
                </span>
                <AmountText
                  amount={overview.totalAssets}
                  kind="balance"
                  currencyTone="hero"
                  size={36}
                  className="lg:hidden"
                />
                <AmountText
                  amount={overview.totalAssets}
                  kind="balance"
                  currencyTone="hero"
                  size={52}
                  className="hidden lg:inline"
                />
                <span className="inline-flex h-8 items-center gap-1.5 self-start rounded-full bg-card px-3.5 text-small font-bold text-brand-700 tabular-nums">
                  {monthNet >= 0n ? (
                    <ArrowUpRight
                      aria-hidden="true"
                      className="size-3.5"
                      strokeWidth={2.6}
                    />
                  ) : (
                    <ArrowDownRight
                      aria-hidden="true"
                      className="size-3.5"
                      strokeWidth={2.6}
                    />
                  )}
                  <AmountText
                    amount={monthNet < 0n ? -monthNet : monthNet}
                    kind={
                      monthNet > 0n
                        ? 'income'
                        : monthNet < 0n
                          ? 'expense'
                          : 'balance'
                    }
                    currencyTone="muted"
                    size={15}
                    className="text-small font-bold text-brand-700"
                  />
                  <span>tháng này</span>
                </span>
              </div>

              <div className="flex items-center gap-6">
                <button
                  type="button"
                  onClick={() => openAddTransaction('expense')}
                  className="flex cursor-pointer flex-col items-center gap-2 outline-hidden focus-visible:shadow-button-ring"
                >
                  <span className="flex size-13 items-center justify-center rounded-full bg-card text-primary lg:size-14">
                    <Plus
                      aria-hidden="true"
                      className="size-[22px]"
                      strokeWidth={2.2}
                    />
                  </span>
                  <span className="text-small font-semibold text-hero-foreground">
                    Thêm
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => openAddTransaction('transfer')}
                  className="flex cursor-pointer flex-col items-center gap-2 outline-hidden focus-visible:shadow-button-ring"
                >
                  <span className="flex size-13 items-center justify-center rounded-full bg-brand-700 text-hero-foreground lg:size-14">
                    <ArrowLeftRight
                      aria-hidden="true"
                      className="size-[22px]"
                      strokeWidth={2.2}
                    />
                  </span>
                  <span className="text-small font-semibold text-hero-foreground">
                    Chuyển
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => openQuickAdd()}
                  className="flex cursor-pointer flex-col items-center gap-2 outline-hidden focus-visible:shadow-button-ring"
                >
                  <span className="flex size-13 items-center justify-center rounded-full bg-brand-700 text-hero-foreground lg:size-14">
                    <Sparkle
                      aria-hidden="true"
                      className="size-[22px]"
                      strokeWidth={2.2}
                    />
                  </span>
                  <span className="text-small font-semibold text-hero-foreground">
                    Nhập AI
                  </span>
                </button>
              </div>
            </Card>

            {/* Thu / Chi tháng: S-Overview-Desktop:42-50, S-Overview-Mobile:29-33 */}
            <div className="grid grid-cols-2 gap-2.5 lg:col-span-4 lg:grid-cols-1 lg:gap-5">
              <Card
                tone="income"
                padding="none"
                className="flex flex-col justify-between gap-1 rounded-lg px-4 py-3.5 lg:rounded-xl lg:p-6"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-small font-bold text-tint-green-fg lg:text-body-sm">
                    <span className="lg:hidden">Thu {shortMonth}</span>
                    <span className="hidden lg:inline">Thu {monthChip}</span>
                  </span>
                  <span className="hidden size-10 items-center justify-center rounded-full bg-card text-success-fg lg:flex">
                    <ArrowUpRight
                      aria-hidden="true"
                      className="size-[18px]"
                      strokeWidth={2.4}
                    />
                  </span>
                </div>
                <AmountText
                  amount={overview.monthIncome}
                  kind="balance"
                  currencyTone="income"
                  size={20}
                  className="lg:hidden"
                />
                <AmountText
                  amount={overview.monthIncome}
                  kind="balance"
                  currencyTone="income"
                  size={30}
                  className="hidden lg:inline"
                />
              </Card>

              <Card
                padding="none"
                className="flex flex-col justify-between gap-1.5 rounded-lg px-4 py-3.5 lg:rounded-xl lg:p-6"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-small font-bold text-ink-600 lg:text-body-sm">
                    <span className="lg:hidden">Chi {shortMonth}</span>
                    <span className="hidden lg:inline">Chi {monthChip}</span>
                  </span>
                  <span className="hidden size-10 items-center justify-center rounded-full bg-ink-100 text-ink-900 lg:flex">
                    <ArrowDownLeft
                      aria-hidden="true"
                      className="size-[18px]"
                      strokeWidth={2.4}
                    />
                  </span>
                </div>
                <AmountText
                  amount={overview.monthExpense}
                  kind="balance"
                  currencyTone="muted"
                  size={20}
                  className="lg:hidden"
                />
                <AmountText
                  amount={overview.monthExpense}
                  kind="balance"
                  currencyTone="muted"
                  size={30}
                  className="hidden lg:inline"
                />
                {expenseRatioPct !== null ? (
                  <span className="hidden text-small font-semibold text-ink-500 lg:inline">
                    {expenseRatioPct}% thu nhập
                  </span>
                ) : null}
              </Card>
            </div>
          </div>

          {isMonthEmpty ? (
            <EmptyTransactions />
          ) : (
            <Card className="flex flex-col gap-1 px-4 pt-4 pb-2 lg:p-7">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-h3 font-bold tracking-[-0.02em] text-ink-900">
                  Giao dịch hôm nay
                </h2>
                <Link
                  to="/transactions"
                  search={{}}
                  className="inline-flex min-h-[44px] items-center gap-0.5 rounded-full px-2 text-body-sm font-semibold text-primary outline-hidden hover:underline focus-visible:shadow-button-ring"
                >
                  <span>Tất cả</span>
                  <ChevronRight
                    aria-hidden="true"
                    className="size-4"
                    strokeWidth={2.4}
                  />
                </Link>
              </div>

              {overview.todayTransactions.length === 0 ? (
                <div className="flex flex-col items-center gap-3 py-8 text-center">
                  <p className="text-body-sm text-ink-500">
                    Hôm nay chưa có giao dịch nào.
                  </p>
                  <Button
                    variant="secondary"
                    size="md"
                    onClick={() => openAddTransaction('expense')}
                    className="h-11"
                  >
                    <Plus
                      aria-hidden="true"
                      className="size-4"
                      strokeWidth={2.4}
                    />
                    Thêm giao dịch
                  </Button>
                </div>
              ) : (
                <div className="flex flex-col">
                  <div className="flex items-baseline justify-between pt-3 pb-1.5">
                    <span className="text-body font-bold text-ink-900">
                      Hôm nay
                    </span>
                    <AmountText
                      amount={todaySummary.absAmount}
                      kind={todaySummary.kind}
                      currencyTone="muted"
                      size={15}
                      className="text-small font-semibold text-ink-500"
                    />
                  </div>

                  {overview.todayTransactions.map((tx) => {
                    const { Icon, tint } = getTransactionVisual(
                      tx,
                      categoryById,
                    );
                    const title = getTransactionDisplayTitle(tx, categoryById);
                    const categoryLabel = getTransactionCategoryLabel(
                      tx,
                      categoryById,
                    );
                    const walletLabel = getTransactionWalletLabel(
                      tx,
                      walletById,
                    );
                    const timeLabel = formatTimeInZone(tx.occurredAt, timezone);

                    return (
                      <Link
                        key={tx.id}
                        to="/transactions"
                        search={{ tx: tx.id }}
                        className="flex min-h-[64px] items-center gap-3.5 rounded-md py-1.5 outline-hidden hover:bg-ink-50 focus-visible:shadow-button-ring"
                      >
                        <span
                          className={cn(
                            'flex size-11 shrink-0 items-center justify-center rounded-full',
                            tint.bg,
                            tint.fg,
                          )}
                        >
                          <Icon
                            aria-hidden="true"
                            className="size-5"
                            strokeWidth={2}
                          />
                        </span>
                        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                          <span className="truncate text-body font-semibold text-ink-900">
                            {title}
                          </span>
                          <span className="truncate text-small text-ink-600">
                            {categoryLabel} · {walletLabel} · {timeLabel}
                          </span>
                        </span>
                        <span className="shrink-0">
                          <AmountText
                            amount={tx.amount}
                            kind={tx.kind}
                            currencyTone={
                              tx.kind === 'income' ? 'income' : 'muted-on-tint'
                            }
                            className={
                              tx.kind === 'transfer'
                                ? 'text-ink-600'
                                : undefined
                            }
                            size={15}
                          />
                        </span>
                      </Link>
                    );
                  })}
                </div>
              )}
            </Card>
          )}
        </>
      ) : null}
    </section>
  );
}
