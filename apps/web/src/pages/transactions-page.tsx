import type { Category, Transaction, Wallet } from '@fintrack/shared';
import {
  AmountText,
  Button,
  Card,
  Chip,
  Skeleton,
  buttonVariants,
  cn,
  useToast,
} from '@fintrack/ui';
import { useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useSearch } from '@tanstack/react-router';
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  Repeat,
  RotateCcw,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ApiRequestError } from '../lib/api.js';
import {
  formatDayGroupLabel,
  formatMonthChipLabel,
  formatMonthTitle,
  formatShortMonth,
  formatTimeInZone,
  getCurrentYearMonth,
  getTodayIsoDate,
  shiftYearMonth,
} from '../lib/date.js';
import {
  getRowEpoch,
  isRowBusy,
  isRowDeleted,
  isRowSnapshotSuperseded,
  resolveAuthoritativeTransaction,
  useActiveWorkspace,
  useCategoriesQuery,
  useHiddenPendingDeleteIds,
  useMonthTransactionsQuery,
  useRowMutationPending,
  useSoftDeleteTransactionMutation,
  useUndoTransactionMutation,
  useWalletsQuery,
} from '../lib/workspace.js';
import { RECURRING_COPY } from '../recurring/copy.js';
import { RECURRING_RULES_PATH } from '../recurring/path.js';
import type { TransactionsSearch } from '../routes.js';
import { useTransactionModal } from '../transactions/add-transaction-context.js';
import {
  getTransactionCategoryLabel,
  getTransactionDisplayTitle,
  getTransactionVisual,
  getTransactionWalletLabel,
} from '../transactions/category-visuals.js';
import { EmptyTransactions } from '../transactions/empty-transactions.js';
import { PendingItems } from '../transactions/pending-items.js';
import {
  DesktopTransactionDetailPanel,
  MobileTransactionDetailDialog,
  useIsMobileViewport,
} from '../transactions/transaction-detail.js';
import {
  filterDaysByKind,
  findTransactionInDays,
  formatDayNetTotal,
  summarizeMonthDays,
  type TransactionKindFilter,
} from '../transactions/transaction-helpers.js';

function TransactionsSkeleton() {
  return (
    <div
      aria-label="Đang tải danh sách giao dịch"
      className="flex flex-col gap-4"
    >
      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-3 lg:gap-5">
        <Skeleton className="h-[74px] rounded-lg lg:h-[104px]" />
        <Skeleton className="h-[74px] rounded-lg lg:h-[104px]" />
        <Skeleton className="hidden h-[104px] rounded-lg lg:block" />
      </div>
      <Card className="flex flex-col gap-3 p-4 lg:p-6">
        <div className="flex gap-2">
          <Skeleton className="h-11 w-24 rounded-full lg:h-10" />
          <Skeleton className="h-11 w-20 rounded-full lg:h-10" />
          <Skeleton className="h-11 w-20 rounded-full lg:h-10" />
        </div>
        <Skeleton className="h-16 w-full rounded-md" />
        <Skeleton className="h-16 w-full rounded-md" />
        <Skeleton className="h-16 w-full rounded-md" />
      </Card>
    </div>
  );
}

function TransactionRowSubtitle({
  tx,
  categoryById,
  walletById,
  includeWallet = false,
}: {
  tx: Transaction;
  categoryById: ReadonlyMap<string, Category>;
  walletById: ReadonlyMap<string, Wallet>;
  includeWallet?: boolean;
}) {
  // S-Tx-Mobile.dc.html and S-Tx-Desktop.dc.html mark quick-add rows "AI" and
  // recurring rows "Định kỳ".
  const mark =
    tx.source === 'quick_add'
      ? { label: 'AI', colors: 'bg-brand-100 text-brand-700' }
      : tx.source === 'recurring'
        ? { label: 'Định kỳ', colors: 'bg-ink-100 text-ink-600' }
        : null;
  const badge = mark ? (
    <span
      className={cn(
        'inline-flex h-5 shrink-0 items-center whitespace-nowrap rounded-full px-[7px] text-[11px] font-semibold',
        mark.colors,
      )}
    >
      {mark.label}
    </span>
  ) : null;
  const line = includeWallet
    ? `${getTransactionCategoryLabel(tx, categoryById)} · ${getTransactionWalletLabel(tx, walletById)}`
    : tx.note;
  if (!badge && !line) return null;
  return (
    <span className="flex min-w-0 items-center gap-1.5">
      {badge}
      {line ? (
        <span
          className={cn(
            'truncate text-ink-600',
            includeWallet ? 'text-small' : 'text-caption',
          )}
        >
          {line}
        </span>
      ) : null}
    </span>
  );
}

/** Not on the artboard: the way to the rule screen (ADR-035). */
function RecurringRulesLink({ phone = false }: { phone?: boolean }) {
  return (
    <Link
      to={RECURRING_RULES_PATH}
      aria-label={phone ? RECURRING_COPY.entryLabel : undefined}
      className={cn(
        buttonVariants({ variant: 'secondary' }),
        'h-11 font-bold',
        phone ? 'gap-2 bg-card px-4' : 'px-5',
      )}
    >
      <Repeat aria-hidden="true" className="size-4.5" strokeWidth={2.4} />
      {RECURRING_COPY.entry}
    </Link>
  );
}

export function TransactionsPage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { openAddTransaction, openEditTransaction, lastQuickSave } =
    useTransactionModal();
  const navigate = useNavigate();
  const search = useSearch({ strict: false }) as TransactionsSearch;
  const isMobile = useIsMobileViewport();

  const workspaceQuery = useActiveWorkspace();
  const workspaceId = workspaceQuery.workspaceId;
  const timezone = workspaceQuery.timezone;

  const [monthOverride, setMonthOverride] = useState<string | null>(null);
  const currentMonthKey = getCurrentYearMonth(timezone);
  const monthKey = monthOverride ?? currentMonthKey;
  const todayIso = getTodayIsoDate(timezone);

  const [kindFilter, setKindFilter] = useState<TransactionKindFilter>('all');

  // After a quick-add save, the list goes to where the new rows are. It is set
  // while rendering, so that no frame shows the old month.
  const [shownSave, setShownSave] = useState(0);
  if (lastQuickSave && lastQuickSave.seq !== shownSave) {
    setShownSave(lastQuickSave.seq);
    setMonthOverride(lastQuickSave.monthKey);
    setKindFilter('all');
  }

  const walletsQuery = useWalletsQuery(workspaceId);
  const categoriesQuery = useCategoriesQuery(workspaceId);
  const transactionsQuery = useMonthTransactionsQuery(
    workspaceId,
    monthKey,
    timezone,
  );
  const deleteMutation = useSoftDeleteTransactionMutation(workspaceId ?? '');
  const undoMutation = useUndoTransactionMutation(workspaceId ?? '', timezone);

  const mountedRef = useRef(true);
  const selectedTxIdRef = useRef<string | undefined>(search.tx);
  selectedTxIdRef.current = search.tx;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const wallets = useMemo(() => walletsQuery.data ?? [], [walletsQuery.data]);
  const categories = useMemo(
    () => categoriesQuery.data ?? [],
    [categoriesQuery.data],
  );
  const hiddenPendingDeleteIds = useHiddenPendingDeleteIds(workspaceId);
  const days = useMemo(() => {
    const rawDays = transactionsQuery.data?.days ?? [];
    if (hiddenPendingDeleteIds.size === 0) return rawDays;
    return rawDays
      .map((day) => {
        const kept = day.transactions.filter(
          (tx) => !hiddenPendingDeleteIds.has(tx.id),
        );
        if (kept.length === day.transactions.length) return day;
        let income = 0n;
        let expense = 0n;
        for (const tx of kept) {
          if (tx.kind === 'income') income += tx.amount;
          else if (tx.kind === 'expense') expense += tx.amount;
        }
        return { ...day, income, expense, transactions: kept };
      })
      .filter((day) => day.transactions.length > 0);
  }, [transactionsQuery.data, hiddenPendingDeleteIds]);

  const walletById = useMemo(
    () => new Map(wallets.map((w) => [w.id, w])),
    [wallets],
  );
  const categoryById = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories],
  );

  const summary = useMemo(() => summarizeMonthDays(days), [days]);
  const filteredDays = useMemo(
    () => filterDaysByKind(days, kindFilter),
    [days, kindFilter],
  );

  const selectedTx = useMemo(
    () => findTransactionInDays(days, search.tx),
    [days, search.tx],
  );
  const selectedRowPending = useRowMutationPending(
    workspaceId,
    selectedTx?.id ?? null,
  );

  function setSelectedTx(transactionId: string | undefined) {
    void navigate({
      to: '/transactions',
      search: transactionId ? { tx: transactionId } : {},
      replace: true,
    });
  }

  function changeMonth(delta: number) {
    setMonthOverride(shiftYearMonth(monthKey, delta));
    setSelectedTx(undefined);
  }

  async function handleUndoTransaction(
    txId: string,
    expectedRowEpoch?: number,
  ) {
    if (!workspaceId) return;
    if (isRowBusy(queryClient, workspaceId, txId)) {
      toast({
        tone: 'compact',
        title: 'Giao dịch đang được cập nhật, vui lòng đợi',
      });
      return;
    }
    const currentRowEpoch = getRowEpoch(queryClient, workspaceId, txId);
    if (expectedRowEpoch !== undefined && currentRowEpoch > expectedRowEpoch) {
      return;
    }
    const attemptRowEpoch = expectedRowEpoch ?? currentRowEpoch;

    try {
      const result = await undoMutation.mutateAsync({
        transactionId: txId,
        expectedRowEpoch: attemptRowEpoch,
      });
      if (result.superseded) return;
      toast({ tone: 'compact', title: 'Đã khôi phục giao dịch' });
    } catch (error) {
      if (error instanceof ApiRequestError && error.code === 'CONFLICT') {
        // It cannot succeed later, so this offers no retry.
        toast({
          tone: 'error',
          title: 'Không thể khôi phục',
          description: 'Khoản này đã bị xóa khi hoàn tác cả lần nhập nhanh.',
          action: {
            label: 'Tải lại',
            onClick: () => {
              void transactionsQuery.refetch();
            },
          },
        });
        return;
      }
      const description =
        error instanceof ApiRequestError
          ? error.userMessage
          : 'Không thể khôi phục giao dịch.';
      toast({
        tone: 'error',
        title: 'Hoàn tác thất bại',
        description,
        action: {
          label: 'Thử lại',
          onClick: () => {
            void handleUndoTransaction(txId, attemptRowEpoch);
          },
        },
      });
    }
  }

  async function handleDeleteTransaction(
    tx: Transaction,
    expectedRowEpoch?: number,
  ) {
    if (!workspaceId) return;
    if (isRowBusy(queryClient, workspaceId, tx.id)) {
      toast({
        tone: 'compact',
        title: 'Giao dịch đang được cập nhật, vui lòng đợi',
      });
      return;
    }
    const currentRowEpoch = getRowEpoch(queryClient, workspaceId, tx.id);
    if (expectedRowEpoch !== undefined && currentRowEpoch > expectedRowEpoch) {
      return;
    }
    if (isRowDeleted(queryClient, workspaceId, tx.id)) {
      return;
    }
    if (isRowSnapshotSuperseded(queryClient, workspaceId, tx)) {
      toast({
        tone: 'compact',
        title: 'Giao dịch đã thay đổi, vui lòng đợi tải lại danh sách',
      });
      return;
    }
    const attemptRowEpoch = expectedRowEpoch ?? currentRowEpoch;
    const authoritativeTx = resolveAuthoritativeTransaction(
      queryClient,
      workspaceId,
      tx,
    );
    const displayTitle = getTransactionDisplayTitle(
      authoritativeTx,
      categoryById,
    );
    try {
      const result = await deleteMutation.mutateAsync({
        transactionId: tx.id,
        expectedRowEpoch: attemptRowEpoch,
        expectedSnapshot: tx,
      });
      if (result.superseded && !result.undoAllowed) return;
      if (mountedRef.current && selectedTxIdRef.current === tx.id) {
        setSelectedTx(undefined);
      }
      toast({
        title: `Đã xóa “${displayTitle}”`,
        description: 'Bạn có 8 giây để hoàn tác.',
        undo: () => {
          void handleUndoTransaction(tx.id, result.rowEpoch);
        },
      });
    } catch (error) {
      const description =
        error instanceof ApiRequestError
          ? error.userMessage
          : 'Không thể xóa giao dịch lúc này.';
      toast({
        tone: 'error',
        title: 'Không thể xóa giao dịch',
        description,
        action: {
          label: 'Thử lại',
          onClick: () => {
            void handleDeleteTransaction(tx, attemptRowEpoch);
          },
        },
      });
    }
  }

  const isLoading =
    workspaceQuery.isLoading ||
    (workspaceId !== null &&
      (transactionsQuery.isLoading ||
        walletsQuery.isLoading ||
        categoriesQuery.isLoading));

  const queryError =
    workspaceQuery.error ??
    transactionsQuery.error ??
    walletsQuery.error ??
    categoriesQuery.error;

  const errorMessage =
    queryError instanceof ApiRequestError
      ? queryError.userMessage
      : queryError
        ? 'Không thể tải danh sách giao dịch lúc này.'
        : null;

  const monthTitle = formatMonthTitle(monthKey);
  const shortMonth = formatShortMonth(monthKey);
  const monthChip = formatMonthChipLabel(monthKey);

  return (
    <section className="flex flex-col gap-4 lg:gap-5">
      {/* Header: S-Tx-Desktop:16, S-Tx-Mobile:18 */}
      <div className="flex items-end justify-between gap-4 px-1">
        <div className="flex flex-col gap-1">
          <h1 className="text-[28px] leading-9 font-bold tracking-[-0.03em] lg:text-legacy-h1">
            Giao dịch
          </h1>
          <p className="hidden text-legacy-body text-ink-600 lg:block">
            {monthTitle} · {summary.totalCount} giao dịch trên {wallets.length}{' '}
            ví
          </p>
        </div>

        <div className="flex items-center gap-2">
          {isMobile ? null : <RecurringRulesLink />}
          {isMobile ? (
            <div className="inline-flex items-center gap-1 rounded-full bg-card p-1">
              <button
                type="button"
                aria-label="Tháng trước"
                onClick={() => changeMonth(-1)}
                className="flex size-11 cursor-pointer items-center justify-center rounded-full text-ink-700 outline-hidden hover:bg-ink-100 focus-visible:shadow-button-ring"
              >
                <ChevronLeft
                  aria-hidden="true"
                  className="size-4.5"
                  strokeWidth={2.4}
                />
              </button>
              <span className="px-2 text-body-sm font-bold text-ink-900">
                {monthChip}
              </span>
              <button
                type="button"
                aria-label="Tháng sau"
                onClick={() => changeMonth(1)}
                className="flex size-11 cursor-pointer items-center justify-center rounded-full text-ink-700 outline-hidden hover:bg-ink-100 focus-visible:shadow-button-ring"
              >
                <ChevronRight
                  aria-hidden="true"
                  className="size-4.5"
                  strokeWidth={2.4}
                />
              </button>
            </div>
          ) : null}

          <Button
            variant="primary"
            size="md"
            onClick={() => openAddTransaction()}
            className="hidden h-11 px-5 font-bold lg:inline-flex"
          >
            <Plus aria-hidden="true" className="size-4.5" strokeWidth={2.6} />
            Thêm giao dịch
          </Button>
        </div>
      </div>

      {/* A row of its own: beside the month control it would wrap the title. */}
      {isMobile ? (
        <div className="px-1">
          <RecurringRulesLink phone />
        </div>
      ) : null}

      {/* Not tied to the month, and shown with the list or without it. */}
      {workspaceId && walletsQuery.data && categoriesQuery.data ? (
        <PendingItems
          workspaceId={workspaceId}
          timezone={timezone}
          wallets={walletsQuery.data}
          categories={categoriesQuery.data}
        />
      ) : null}

      {isLoading ? (
        <TransactionsSkeleton />
      ) : errorMessage ? (
        <Card className="flex flex-col items-center gap-3 p-6 text-center">
          <p className="text-legacy-body font-semibold text-ink-900">
            {errorMessage}
          </p>
          <Button
            variant="secondary"
            size="md"
            onClick={() => {
              void workspaceQuery.refetch();
              void transactionsQuery.refetch();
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
      ) : summary.totalCount === 0 ? (
        <>
          <div className="hidden items-center justify-end lg:flex">
            <div className="inline-flex items-center gap-1 rounded-full bg-card p-1">
              <button
                type="button"
                aria-label="Tháng trước"
                onClick={() => changeMonth(-1)}
                className="flex size-9 cursor-pointer items-center justify-center rounded-full text-ink-700 outline-hidden hover:bg-ink-100 focus-visible:shadow-button-ring"
              >
                <ChevronLeft
                  aria-hidden="true"
                  className="size-4"
                  strokeWidth={2.4}
                />
              </button>
              <span className="px-3 text-body-sm font-bold text-ink-900">
                {monthTitle}
              </span>
              <button
                type="button"
                aria-label="Tháng sau"
                onClick={() => changeMonth(1)}
                className="flex size-9 cursor-pointer items-center justify-center rounded-full text-ink-700 outline-hidden hover:bg-ink-100 focus-visible:shadow-button-ring"
              >
                <ChevronRight
                  aria-hidden="true"
                  className="size-4"
                  strokeWidth={2.4}
                />
              </button>
            </div>
          </div>
          <EmptyTransactions />
        </>
      ) : (
        <>
          {/* Summary cards: mobile 2-col, desktop 3-col */}
          <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-3 lg:gap-5">
            <section className="flex flex-col gap-1 rounded-lg bg-tint-green-bg px-4 py-3 lg:px-[22px] lg:py-5">
              <span className="text-small font-semibold text-tint-green-fg lg:text-body-sm">
                <span className="lg:hidden">Thu {shortMonth}</span>
                <span className="hidden lg:inline">
                  Thu {monthChip.toLowerCase()}
                </span>
              </span>
              <AmountText
                amount={summary.totalIncome}
                kind="income"
                currencyTone="income"
                size={18}
                className="lg:hidden"
              />
              <AmountText
                amount={summary.totalIncome}
                kind="income"
                currencyTone="income"
                size={24}
                className="hidden lg:inline"
              />
              <span className="hidden text-small font-semibold text-tint-green-fg lg:inline">
                {summary.incomeCount} khoản
              </span>
            </section>

            <section className="flex flex-col gap-1 rounded-lg bg-card px-4 py-3 lg:px-[22px] lg:py-5">
              <span className="text-small font-semibold text-ink-600 lg:text-body-sm lg:text-ink-500">
                <span className="lg:hidden">Chi {shortMonth}</span>
                <span className="hidden lg:inline">
                  Chi {monthChip.toLowerCase()}
                </span>
              </span>
              <AmountText
                amount={summary.totalExpense}
                kind="expense"
                size={18}
                className="lg:hidden"
              />
              <AmountText
                amount={summary.totalExpense}
                kind="expense"
                size={24}
                className="hidden lg:inline"
              />
              <span className="hidden text-small font-semibold text-ink-500 lg:inline">
                {summary.expenseCount} khoản
              </span>
            </section>

            <section className="hidden flex-col gap-1 rounded-lg bg-card px-[22px] py-5 lg:flex">
              <span className="text-body-sm font-semibold text-ink-500">
                Còn lại
              </span>
              <AmountText
                amount={summary.netBalance}
                kind="balance"
                size={24}
              />
              <span className="text-small font-semibold text-ink-500">
                {summary.transferCount > 0
                  ? `${summary.transferCount} lượt chuyển ví`
                  : 'Thu trừ chi trong tháng'}
              </span>
            </section>
          </div>

          {/* Main grid: list/table + desktop detail panel */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <div
              className={cn(
                'flex flex-col gap-3',
                selectedTx && !isMobile ? 'lg:col-span-8' : 'lg:col-span-12',
              )}
            >
              {isMobile ? (
                <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
                  <Chip
                    selected={kindFilter === 'all'}
                    count={summary.totalCount}
                    className={kindFilter === 'all' ? undefined : 'bg-card'}
                    onClick={() => setKindFilter('all')}
                  >
                    Tất cả
                  </Chip>
                  <Chip
                    selected={kindFilter === 'expense'}
                    count={summary.expenseCount}
                    className={kindFilter === 'expense' ? undefined : 'bg-card'}
                    onClick={() => setKindFilter('expense')}
                  >
                    Chi
                  </Chip>
                  <Chip
                    selected={kindFilter === 'income'}
                    count={summary.incomeCount}
                    className={kindFilter === 'income' ? undefined : 'bg-card'}
                    onClick={() => setKindFilter('income')}
                  >
                    Thu
                  </Chip>
                  <Chip
                    selected={kindFilter === 'transfer'}
                    count={summary.transferCount}
                    className={
                      kindFilter === 'transfer' ? undefined : 'bg-card'
                    }
                    onClick={() => setKindFilter('transfer')}
                  >
                    Chuyển ví
                  </Chip>
                </div>
              ) : null}

              <Card className="flex flex-col gap-3.5 px-4 pt-1 pb-3 lg:p-6">
                {!isMobile ? (
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Chip
                        selected={kindFilter === 'all'}
                        count={summary.totalCount}
                        onClick={() => setKindFilter('all')}
                      >
                        Tất cả
                      </Chip>
                      <Chip
                        selected={kindFilter === 'expense'}
                        count={summary.expenseCount}
                        onClick={() => setKindFilter('expense')}
                      >
                        Chi
                      </Chip>
                      <Chip
                        selected={kindFilter === 'income'}
                        count={summary.incomeCount}
                        onClick={() => setKindFilter('income')}
                      >
                        Thu
                      </Chip>
                      <Chip
                        selected={kindFilter === 'transfer'}
                        count={summary.transferCount}
                        onClick={() => setKindFilter('transfer')}
                      >
                        Chuyển ví
                      </Chip>
                    </div>

                    <div className="inline-flex shrink-0 items-center gap-1 rounded-full bg-ink-100 p-1">
                      <button
                        type="button"
                        aria-label="Tháng trước"
                        onClick={() => changeMonth(-1)}
                        className="flex size-8 cursor-pointer items-center justify-center rounded-full text-ink-700 outline-hidden hover:bg-card focus-visible:shadow-button-ring"
                      >
                        <ChevronLeft
                          aria-hidden="true"
                          className="size-4"
                          strokeWidth={2.4}
                        />
                      </button>
                      <span className="px-2.5 text-body-sm font-bold text-ink-900">
                        {monthChip}
                      </span>
                      <button
                        type="button"
                        aria-label="Tháng sau"
                        onClick={() => changeMonth(1)}
                        className="flex size-8 cursor-pointer items-center justify-center rounded-full text-ink-700 outline-hidden hover:bg-card focus-visible:shadow-button-ring"
                      >
                        <ChevronRight
                          aria-hidden="true"
                          className="size-4"
                          strokeWidth={2.4}
                        />
                      </button>
                    </div>
                  </div>
                ) : null}

                {filteredDays.length === 0 ? (
                  <div className="flex flex-col items-center gap-2 py-10 text-center">
                    <p className="text-legacy-body font-semibold text-ink-900">
                      Không có giao dịch thuộc nhóm này
                    </p>
                    <p className="text-body-sm text-ink-500">
                      Chọn “Tất cả” để xem toàn bộ giao dịch trong{' '}
                      {monthChip.toLowerCase()}.
                    </p>
                    <Button
                      variant="secondary"
                      size="md"
                      onClick={() => setKindFilter('all')}
                      className="mt-1 h-11 lg:h-10"
                    >
                      Xem tất cả
                    </Button>
                  </div>
                ) : (
                  <div className="flex flex-col">
                    {/* Desktop table header: ink-600 on bg-ink-50 */}
                    <div className="hidden h-10 grid-cols-[minmax(0,1fr)_140px_140px_56px_124px] items-center gap-3 rounded-md bg-ink-50 px-3 text-caption font-semibold text-ink-600 lg:grid">
                      <span>Giao dịch</span>
                      <span>Danh mục</span>
                      <span>Ví</span>
                      <span>Giờ</span>
                      <span className="text-right">Số tiền</span>
                    </div>

                    {filteredDays.map((day) => {
                      const dayLabel = formatDayGroupLabel(day.date, todayIso);
                      const dayTotal = formatDayNetTotal(day);

                      return (
                        <div key={day.date} className="flex flex-col">
                          <div className="flex items-baseline justify-between pt-4 pb-1.5 lg:px-3 lg:pt-[18px]">
                            <span className="text-legacy-body font-semibold text-ink-900 lg:text-body-sm">
                              {dayLabel}
                            </span>
                            <AmountText
                              amount={dayTotal.absAmount}
                              kind={dayTotal.kind}
                              currencyTone="muted"
                              size={15}
                              className="text-small font-semibold text-ink-500"
                            />
                          </div>

                          {day.transactions.map((tx) => {
                            const { Icon, tint } = getTransactionVisual(
                              tx,
                              categoryById,
                            );
                            const title = getTransactionDisplayTitle(
                              tx,
                              categoryById,
                            );
                            const categoryLabel = getTransactionCategoryLabel(
                              tx,
                              categoryById,
                            );
                            const walletLabel = getTransactionWalletLabel(
                              tx,
                              walletById,
                            );
                            const timeLabel = formatTimeInZone(
                              tx.occurredAt,
                              timezone,
                            );
                            const isSelected = selectedTx?.id === tx.id;
                            const isNew =
                              lastQuickSave?.ids.has(tx.id) ?? false;

                            return (
                              <button
                                key={tx.id}
                                type="button"
                                aria-current={isSelected ? 'true' : undefined}
                                data-new={isNew || undefined}
                                onClick={() => setSelectedTx(tx.id)}
                                className={cn(
                                  'flex min-h-[64px] w-full cursor-pointer items-center gap-3.5 rounded-md py-1.5 text-left outline-hidden focus-visible:shadow-button-ring lg:grid lg:h-[60px] lg:min-h-[60px] lg:grid-cols-[minmax(0,1fr)_140px_140px_56px_124px] lg:gap-3 lg:px-3 lg:py-0',
                                  isSelected || isNew
                                    ? 'bg-brand-50 px-2 lg:px-3'
                                    : 'lg:hover:bg-ink-50',
                                )}
                              >
                                <span className="flex min-w-0 flex-1 items-center gap-3.5 lg:gap-3">
                                  <span
                                    className={cn(
                                      'flex size-11 shrink-0 items-center justify-center rounded-full lg:size-9',
                                      tint.bg,
                                      tint.fg,
                                    )}
                                  >
                                    <Icon
                                      aria-hidden="true"
                                      className="size-5 lg:size-[17px]"
                                      strokeWidth={2}
                                    />
                                  </span>
                                  <span className="flex min-w-0 flex-1 flex-col gap-0.5 lg:gap-0">
                                    <span className="truncate text-legacy-body font-semibold text-ink-900 lg:text-body-sm">
                                      {title}
                                    </span>
                                    <span className="lg:hidden">
                                      <TransactionRowSubtitle
                                        tx={tx}
                                        categoryById={categoryById}
                                        walletById={walletById}
                                        includeWallet
                                      />
                                    </span>
                                    <span className="hidden lg:block">
                                      <TransactionRowSubtitle
                                        tx={tx}
                                        categoryById={categoryById}
                                        walletById={walletById}
                                      />
                                    </span>
                                  </span>
                                </span>

                                <span className="hidden min-w-0 items-center gap-2 text-small font-semibold text-ink-900 lg:flex">
                                  <span
                                    aria-hidden="true"
                                    className={cn(
                                      'size-2 shrink-0 rounded-full',
                                      tint.dot,
                                    )}
                                  />
                                  <span className="truncate">
                                    {categoryLabel}
                                  </span>
                                </span>

                                <span className="hidden truncate text-small font-semibold text-ink-700 lg:block">
                                  {walletLabel}
                                </span>

                                <span className="hidden text-small text-ink-600 tabular-nums lg:block">
                                  {timeLabel}
                                </span>

                                <span className="shrink-0 lg:text-right">
                                  <AmountText
                                    amount={tx.amount}
                                    kind={tx.kind}
                                    currencyTone={
                                      tx.kind === 'income'
                                        ? 'income'
                                        : 'muted-on-tint'
                                    }
                                    className={
                                      tx.kind === 'transfer'
                                        ? 'text-ink-600'
                                        : undefined
                                    }
                                    size={15}
                                  />
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      );
                    })}
                  </div>
                )}
              </Card>
            </div>

            {selectedTx && !isMobile ? (
              <DesktopTransactionDetailPanel
                transaction={selectedTx}
                categoryById={categoryById}
                walletById={walletById}
                timezone={timezone}
                onClose={() => setSelectedTx(undefined)}
                onEdit={(tx) => openEditTransaction(tx)}
                onDelete={(tx) => {
                  void handleDeleteTransaction(tx);
                }}
                isDeleting={selectedRowPending.isDeletePending}
                isEditingPending={selectedRowPending.isEditPending}
                isUndoing={selectedRowPending.isUndoPending}
              />
            ) : null}
          </div>

          {selectedTx && isMobile ? (
            <MobileTransactionDetailDialog
              open
              transaction={selectedTx}
              categoryById={categoryById}
              walletById={walletById}
              timezone={timezone}
              onClose={() => setSelectedTx(undefined)}
              onEdit={(tx) => openEditTransaction(tx)}
              onDelete={(tx) => {
                void handleDeleteTransaction(tx);
              }}
              isDeleting={selectedRowPending.isDeletePending}
              isEditingPending={selectedRowPending.isEditPending}
              isUndoing={selectedRowPending.isUndoPending}
            />
          ) : null}
        </>
      )}
    </section>
  );
}
