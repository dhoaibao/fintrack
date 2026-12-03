import {
  AmountText,
  Button,
  Card,
  Chip,
  MonthPicker,
  Skeleton,
  buttonVariants,
  cn,
  useToast,
} from '@fintrack/ui';
import {
  isAdjustment,
  type Category,
  type Transaction,
  type TransactionDay,
  type Wallet,
} from '@fintrack/shared';
import { useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useSearch } from '@tanstack/react-router';
import { Plus, Repeat, Search } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ApiRequestError } from '../lib/api.js';
import {
  formatDayGroupLabel,
  formatMonthChipLabel,
  formatTimeInZone,
  getCurrentYearMonth,
  getTodayIsoDate,
} from '../lib/date.js';
import {
  NARROW_QUERY,
  PHONE_QUERY,
  useMediaQuery,
} from '../lib/use-media-query.js';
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
import { pickableWallets } from '../lib/wallets.js';
import { BellButton } from '../notifications/bell.js';
import { walletLook } from '../overview/visuals.js';
import { RECURRING_COPY } from '../recurring/copy.js';
import { RECURRING_RULES_PATH } from '../recurring/path.js';
import { RuleFormSheet } from '../recurring/rule-form-sheet.js';
import type { TransactionsSearch } from '../routes.js';
import { AddTransactionButton } from '../shell/add-transaction-button.js';
import { SearchField } from '../shell/search-field.js';
import { useShell } from '../shell/shell-context.js';
import { useTransactionModal } from '../transactions/add-transaction-context.js';
import {
  amountKindOf,
  getTransactionCategoryLabel,
  getTransactionDisplayTitle,
  getTransactionVisual,
  getTransactionWalletLabel,
  isPlainAmount,
} from '../transactions/category-visuals.js';
import { ruleDraftOf, type RuleDraft } from '../transactions/drafts.js';
import { EmptyTransactions } from '../transactions/empty-transactions.js';
import { PendingItems } from '../transactions/pending-items.js';
import { RowFilterButton, RowFilterChips } from '../transactions/row-filter.js';
import {
  DesktopTransactionDetailPanel,
  MobileTransactionDetailDialog,
} from '../transactions/transaction-detail.js';
import {
  RowMenu,
  type TransactionActions,
} from '../transactions/transaction-menu.js';
import {
  NO_FILTER,
  filterDays,
  filterDaysByKind,
  findTransactionInDays,
  formatDayNetTotal,
  summarizeMonthDays,
  type MonthSummary,
  type RowFilter,
  type TransactionKindFilter,
} from '../transactions/transaction-helpers.js';

const FOCUS = 'outline-hidden focus-visible:shadow-halo-button';

/** The columns of the table from 768px: name, wallet, time, amount. */
const COLUMNS = 'grid grid-cols-[minmax(0,1fr)_116px_48px_110px] gap-3';

const KIND_FILTERS: readonly {
  kind: TransactionKindFilter;
  label: string;
  count: (summary: MonthSummary) => number;
}[] = [
  { kind: 'all', label: 'Tất cả', count: (s) => s.totalCount },
  { kind: 'expense', label: 'Chi', count: (s) => s.expenseCount },
  { kind: 'income', label: 'Thu', count: (s) => s.incomeCount },
  { kind: 'transfer', label: 'Chuyển ví', count: (s) => s.transferCount },
];

/** "Tháng 11/2026", as the month stepper writes a month. */
function monthWithYear(monthKey: string): string {
  const [year, month] = monthKey.split('-');
  return `Tháng ${Number(month)}/${year}`;
}

/** Not on the artboard: the way to the rule screen (ADR-035). */
function RecurringRulesLink({ phone }: { phone: boolean }) {
  return (
    <Link
      to={RECURRING_RULES_PATH}
      aria-label={phone ? RECURRING_COPY.entryLabel : undefined}
      className={cn(buttonVariants({ variant: 'secondary' }), 'max-md:h-11')}
    >
      <Repeat aria-hidden="true" className="size-4" strokeWidth={2.2} />
      {RECURRING_COPY.entry}
    </Link>
  );
}

/** The month with its counts, once the month is read. */
function PageHeader({
  phone,
  monthKey,
  today,
  counts,
  listed,
  onMonth,
}: {
  phone: boolean;
  monthKey: string;
  today: string;
  /** Left out until the rows are read, and in a month without any. */
  counts: string | null;
  /** The list card or its placeholder holds the search field from 768px. */
  listed: boolean;
  onMonth: (month: string) => void;
}) {
  const shell = useShell();
  const narrow = useMediaQuery(NARROW_QUERY);
  const { openAddTransaction } = useTransactionModal();
  const month = monthWithYear(monthKey);
  const picker = (
    <MonthPicker
      label="Chọn tháng"
      today={today}
      value={monthKey}
      onValueChange={onMonth}
      className="max-md:h-11"
    />
  );

  if (phone) {
    return (
      <>
        <header className="flex items-end justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-0.5">
            <span className="text-small text-text-muted">{month}</span>
            <h1 className="text-[24px] leading-[30px] font-bold tracking-[-0.025em] text-text">
              Giao dịch
            </h1>
          </div>
          <div className="flex flex-none gap-2">
            <Button
              variant="secondary"
              size="icon-lg"
              aria-label="Tìm kiếm"
              onClick={shell.openSearch}
              className="[&_svg]:size-[17px]"
            >
              <Search aria-hidden="true" strokeWidth={2} />
            </Button>
            <BellButton
              unread={shell.unread}
              onClick={shell.openNotifications}
            />
          </div>
        </header>
        <div className="flex flex-wrap items-center justify-between gap-3">
          {picker}
          <RecurringRulesLink phone />
        </div>
      </>
    );
  }

  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="flex min-w-0 flex-col gap-1">
        <h1 className="text-h1 text-text">Giao dịch</h1>
        <p className="text-body text-text-muted">
          {counts ? `${month} · ${counts}` : month}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {listed ? null : <SearchField />}
        <RecurringRulesLink phone={false} />
        {picker}
        {/* Without a bottom bar to hold, this button takes the hold. */}
        {narrow ? (
          <AddTransactionButton />
        ) : (
          <Button onClick={() => openAddTransaction()}>
            <Plus aria-hidden="true" className="size-4" strokeWidth={2.2} />
            Thêm giao dịch
          </Button>
        )}
      </div>
    </header>
  );
}

function SummaryCard({
  label,
  note,
  className,
  children,
}: {
  label: string;
  note: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Card
      padding="none"
      className={cn('flex min-w-0 flex-col p-3.5 md:p-4.5', className)}
    >
      <span className="text-small text-text-muted">{label}</span>
      <div className="mt-1.5">{children}</div>
      <span className="mt-1.5 text-caption font-medium text-text-muted">
        {note}
      </span>
    </Card>
  );
}

const FIGURE = 'text-amount leading-7 max-md:text-[18px] max-md:leading-[26px]';

/** What the whole month adds up to; a phone leaves out the difference. */
function SummaryCards({
  summary,
  monthKey,
  phone,
}: {
  summary: MonthSummary;
  monthKey: string;
  phone: boolean;
}) {
  const month = formatMonthChipLabel(monthKey).toLowerCase();
  const net = formatDayNetTotal({
    income: summary.totalIncome,
    expense: summary.totalExpense,
  });
  return (
    <div className="grid grid-cols-2 gap-2.5 md:grid-cols-3 md:gap-4">
      <SummaryCard label={`Thu ${month}`} note={`${summary.incomeCount} khoản`}>
        <AmountText
          amount={summary.totalIncome}
          kind="income"
          className={FIGURE}
        />
      </SummaryCard>
      <SummaryCard
        label={`Chi ${month}`}
        note={`${summary.expenseCount} khoản`}
      >
        <AmountText
          amount={summary.totalExpense}
          kind="expense"
          className={FIGURE}
        />
      </SummaryCard>
      {phone ? null : (
        <SummaryCard
          label="Chênh lệch"
          note={
            summary.transferCount > 0
              ? `Chưa tính ${summary.transferCount} lượt chuyển ví`
              : 'Thu trừ chi trong tháng'
          }
        >
          <AmountText
            amount={net.absAmount}
            kind={net.kind}
            className={cn(FIGURE, 'text-text')}
          />
        </SummaryCard>
      )}
    </div>
  );
}

function SummarySkeleton({ phone }: { phone: boolean }) {
  return (
    <div className="grid grid-cols-2 gap-2.5 md:grid-cols-3 md:gap-4">
      {Array.from({ length: phone ? 2 : 3 }, (_, index) => (
        <Skeleton key={index} className="h-24 rounded-card md:h-28" />
      ))}
    </div>
  );
}

function ChipSkeletons() {
  return (
    <div className="flex gap-1.5">
      <Skeleton className="h-7.5 w-20 rounded-full" />
      <Skeleton className="h-7.5 w-16 rounded-full" />
      <Skeleton className="h-7.5 w-16 rounded-full" />
    </div>
  );
}

function RowSkeletons() {
  return (
    <div
      aria-label="Đang tải danh sách giao dịch"
      role="status"
      className="flex flex-col gap-3"
    >
      <Skeleton className="h-9 w-full rounded-icon-sm" />
      <Skeleton className="h-14 w-full rounded-icon" />
      <Skeleton className="h-14 w-full rounded-icon" />
      <Skeleton className="h-14 w-full rounded-icon" />
      <span className="text-caption font-medium text-text-muted">
        Đang tải…
      </span>
    </div>
  );
}

function ReadFailed({
  message,
  onRetry,
}: {
  message: string | null;
  onRetry: () => void;
}) {
  return (
    <Card
      padding="none"
      className="flex flex-col items-center gap-2 px-4 py-10 text-center"
    >
      <p role="alert" className="text-h2 text-text">
        Không tải được giao dịch
      </p>
      {message ? <p className="text-small text-text-muted">{message}</p> : null}
      <Button
        variant="secondary"
        onClick={onRetry}
        className="mt-1 max-md:h-11"
      >
        Thử lại
      </Button>
    </Card>
  );
}

function SourceBadge({ source }: { source: Transaction['source'] }) {
  // Quick-add rows are marked "AI" and recurring rows "Định kỳ".
  const label =
    source === 'quick_add' ? 'AI' : source === 'recurring' ? 'Định kỳ' : null;
  return label ? (
    <span className="inline-flex h-4.5 shrink-0 items-center rounded-badge bg-primary-soft px-2 text-caption font-semibold whitespace-nowrap text-primary">
      {label}
    </span>
  ) : null;
}

interface RowNames {
  categoryById: ReadonlyMap<string, Category>;
  walletById: ReadonlyMap<string, Wallet>;
  timezone: string;
}

function TransactionRow({
  tx,
  names,
  phone,
  selected,
  isNew,
  onSelect,
  menu,
}: {
  tx: Transaction;
  names: RowNames;
  phone: boolean;
  selected: boolean;
  isNew: boolean;
  onSelect: () => void;
  /** The ⋯ of the row from 768px, over the end that the row leaves free. */
  menu: ReactNode;
}) {
  const { categoryById, walletById, timezone } = names;
  const { Icon, tint } = getTransactionVisual(tx, categoryById);
  const category = getTransactionCategoryLabel(tx, categoryById);
  const wallet = getTransactionWalletLabel(tx, walletById);
  const from = walletById.get(tx.walletId);
  const time = formatTimeInZone(tx.occurredAt, timezone);
  const line = phone
    ? `${category} · ${wallet}`
    : [category, tx.note].filter(Boolean).join(' · ');
  const amount = (
    <AmountText
      amount={tx.amount}
      kind={amountKindOf(tx.kind)}
      className={cn(
        'text-body leading-5 font-bold',
        isPlainAmount(tx.kind) && 'text-text',
      )}
    />
  );

  return (
    <li className="relative border-t border-border first:border-t-0">
      <button
        type="button"
        aria-current={selected ? 'true' : undefined}
        data-new={isNew || undefined}
        onClick={onSelect}
        className={cn(
          'w-full cursor-pointer items-center rounded-icon text-left',
          FOCUS,
          phone
            ? 'flex min-h-14 gap-3 py-1'
            : cn(COLUMNS, 'min-h-14.5 pr-13 pl-3'),
          selected || isNew
            ? cn('bg-primary-soft', phone && 'px-2')
            : 'hover:bg-surface-2',
        )}
      >
        <span className="flex min-w-0 flex-1 items-center gap-3">
          <span
            className={cn(
              'flex size-9 shrink-0 items-center justify-center rounded-icon',
              tint.bg,
              tint.fg,
            )}
          >
            <Icon aria-hidden="true" className="size-[17px]" strokeWidth={2} />
          </span>
          <span className="flex min-w-0 flex-1 flex-col gap-px">
            <span className="flex min-w-0 items-center gap-1.5">
              <span className="truncate text-body font-semibold text-text">
                {getTransactionDisplayTitle(tx, categoryById)}
              </span>
              <SourceBadge source={tx.source} />
            </span>
            <span className="truncate text-caption font-medium text-text-muted">
              {line}
            </span>
          </span>
        </span>
        {phone ? (
          <span className="flex shrink-0 flex-col items-end">
            {amount}
            <span className="text-overline font-medium tracking-normal text-text-muted tabular-nums">
              {time}
            </span>
          </span>
        ) : (
          <>
            <span className="flex min-w-0 items-center gap-2 text-small text-text-2">
              {from ? (
                <span
                  aria-hidden="true"
                  className={cn(
                    'size-2 flex-none rounded-[3px]',
                    walletLook(from).fill,
                  )}
                />
              ) : null}
              <span className="truncate" title={wallet}>
                {wallet}
              </span>
            </span>
            <span className="text-small text-text-muted tabular-nums">
              {time}
            </span>
            <span className="text-right">{amount}</span>
          </>
        )}
      </button>
      {menu}
    </li>
  );
}

/** Off while a write of its row is on its way. */
function TransactionRowMenu({
  workspaceId,
  transactionId,
  ...actions
}: TransactionActions & { workspaceId: string; transactionId: string }) {
  const pending = useRowMutationPending(workspaceId, transactionId);
  return (
    <RowMenu
      {...actions}
      disabled={
        pending.isDeletePending ||
        pending.isEditPending ||
        pending.isUndoPending
      }
      className="absolute top-1/2 right-2.5 size-7 -translate-y-1/2 after:absolute after:-inset-2"
    />
  );
}

/** One day: its date, from 768px its count, and what it added up to. */
function DayGroup({
  day,
  todayIso,
  phone,
  children,
}: {
  day: TransactionDay;
  todayIso: string;
  phone: boolean;
  children: ReactNode;
}) {
  const [name, date] = formatDayGroupLabel(day.date, todayIso).split(' · ');
  const detail = [
    date,
    phone ? undefined : `${day.transactions.length} giao dịch`,
  ].filter(Boolean);
  const net = formatDayNetTotal(day);
  return (
    <li className="flex flex-col">
      <div
        className={cn(
          'flex justify-between gap-2',
          phone
            ? 'items-baseline pt-3.5 pb-0.5'
            : 'mt-1.5 h-9 items-center rounded-icon-sm bg-surface-2 px-3',
        )}
      >
        <h3
          className={cn(
            'font-semibold text-text-2',
            phone ? 'text-small' : 'text-caption',
          )}
        >
          {name}{' '}
          {detail.length > 0 ? (
            <span className="font-medium text-text-muted">
              · {detail.join(' · ')}
            </span>
          ) : null}
        </h3>
        <AmountText
          amount={net.absAmount}
          kind={net.kind}
          className="text-caption leading-4 font-semibold text-text-muted"
        />
      </div>
      <ul className="flex flex-col">{children}</ul>
    </li>
  );
}

export function TransactionsPage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { openEditTransaction, openDuplicateTransaction, lastQuickSave } =
    useTransactionModal();
  const navigate = useNavigate();
  const search = useSearch({ strict: false }) as TransactionsSearch;
  const isMobile = useMediaQuery(NARROW_QUERY);
  const phone = useMediaQuery(PHONE_QUERY);

  const workspaceQuery = useActiveWorkspace();
  const workspaceId = workspaceQuery.workspaceId;
  const timezone = workspaceQuery.timezone;

  const [monthOverride, setMonthOverride] = useState<string | null>(null);
  const currentMonthKey = getCurrentYearMonth(timezone);
  const monthKey = monthOverride ?? currentMonthKey;
  const todayIso = getTodayIsoDate(timezone);

  const [kindFilter, setKindFilter] = useState<TransactionKindFilter>('all');
  // Kept while the month changes, as the kind is.
  const [filter, setFilter] = useState<RowFilter>(NO_FILTER);

  // After a quick-add save, the list goes to where the new rows are. It is set
  // while rendering, so that no frame shows the old month.
  const [shownSave, setShownSave] = useState(0);
  if (lastQuickSave && lastQuickSave.seq !== shownSave) {
    setShownSave(lastQuickSave.seq);
    setMonthOverride(lastQuickSave.monthKey);
    setKindFilter('all');
    setFilter(NO_FILTER);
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

  // Only the owner writes recurring rules (ADR-034).
  const isOwner = workspaceQuery.workspace?.role === 'owner';
  const [ruleOpen, setRuleOpen] = useState(false);
  const [ruleOpening, setRuleOpening] = useState<{
    id: number;
    draft: RuleDraft | null;
  }>({ id: 0, draft: null });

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
  const narrowedDays = useMemo(() => filterDays(days, filter), [days, filter]);
  // The chips count what "Lọc" leaves.
  const chipSummary = useMemo(
    () => summarizeMonthDays(narrowedDays),
    [narrowedDays],
  );
  const filteredDays = useMemo(
    () => filterDaysByKind(narrowedDays, kindFilter),
    [narrowedDays, kindFilter],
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

  function changeMonth(month: string) {
    setMonthOverride(month);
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

  function openRuleFrom(tx: Transaction) {
    const source = resolveAuthoritativeTransaction(
      queryClient,
      workspaceId,
      tx,
    );
    const draft = ruleDraftOf(source, timezone);
    if (!draft) return;
    setRuleOpening((previous) => ({ id: previous.id + 1, draft }));
    setRuleOpen(true);
  }

  /** No rule holds a transfer or an adjustment. */
  const ruleActionFor = (tx: Transaction) =>
    isOwner && !isPlainAmount(tx.kind) ? openRuleFrom : undefined;

  function rowMenu(tx: Transaction) {
    if (phone || !workspaceId) return null;
    const makeRule = ruleActionFor(tx);
    // An adjustment is only ever deleted (ADR-067).
    const editable = !isAdjustment(tx.kind);
    return (
      <TransactionRowMenu
        workspaceId={workspaceId}
        transactionId={tx.id}
        onEdit={editable ? () => openEditTransaction(tx) : undefined}
        onDuplicate={editable ? () => openDuplicateTransaction(tx) : undefined}
        onMakeRule={makeRule && (() => makeRule(tx))}
        onDelete={() => {
          void handleDeleteTransaction(tx);
        }}
      />
    );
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

  const readNothing = !isLoading && !queryError && summary.totalCount === 0;
  const ready = !isLoading && !queryError && !readNothing;
  const names = { categoryById, walletById, timezone };

  function retry() {
    void workspaceQuery.refetch();
    void transactionsQuery.refetch();
    void walletsQuery.refetch();
    void categoriesQuery.refetch();
  }

  function showAll() {
    setKindFilter('all');
    setFilter(NO_FILTER);
  }

  const chips = KIND_FILTERS.map((each) => (
    <Chip
      key={each.kind}
      selected={kindFilter === each.kind}
      count={each.count(chipSummary)}
      onClick={() => setKindFilter(each.kind)}
    >
      {each.label}
    </Chip>
  ));
  const filterButton = (
    <RowFilterButton
      days={days}
      value={filter}
      onChange={setFilter}
      categoryById={categoryById}
      wallets={wallets}
    />
  );
  const applied = (
    <RowFilterChips
      value={filter}
      onChange={setFilter}
      categoryById={categoryById}
      wallets={wallets}
    />
  );

  const rows =
    filteredDays.length === 0 ? (
      <div className="flex flex-col items-center gap-2 py-10 text-center">
        <p className="text-card-title text-text">
          Không có giao dịch thuộc nhóm này
        </p>
        <p className="text-small text-text-muted">
          Chọn “Tất cả” để xem toàn bộ giao dịch trong{' '}
          {formatMonthChipLabel(monthKey).toLowerCase()}.
        </p>
        <Button
          variant="secondary"
          onClick={showAll}
          className="mt-1 max-md:h-11"
        >
          Xem tất cả
        </Button>
      </div>
    ) : (
      <ul aria-label="Danh sách giao dịch" className="flex flex-col">
        {filteredDays.map((day) => (
          <DayGroup key={day.date} day={day} todayIso={todayIso} phone={phone}>
            {day.transactions.map((tx) => (
              <TransactionRow
                key={tx.id}
                tx={tx}
                names={names}
                phone={phone}
                selected={selectedTx?.id === tx.id}
                isNew={lastQuickSave?.ids.has(tx.id) ?? false}
                onSelect={() => setSelectedTx(tx.id)}
                menu={rowMenu(tx)}
              />
            ))}
          </DayGroup>
        ))}
      </ul>
    );

  return (
    <section className="flex flex-col gap-3 max-md:px-4 max-md:pt-5 md:gap-6">
      <PageHeader
        phone={phone}
        monthKey={monthKey}
        today={todayIso}
        counts={
          ready
            ? `${summary.totalCount} giao dịch trên ${pickableWallets(wallets).length} ví`
            : null
        }
        listed={isLoading || ready}
        onMonth={changeMonth}
      />
      {isLoading ? (
        <SummarySkeleton phone={phone} />
      ) : ready ? (
        <SummaryCards summary={summary} monthKey={monthKey} phone={phone} />
      ) : null}

      {/* Not tied to the month, and shown with the list or without it. */}
      {workspaceId && walletsQuery.data && categoriesQuery.data ? (
        <PendingItems
          workspaceId={workspaceId}
          timezone={timezone}
          wallets={pickableWallets(walletsQuery.data)}
          categories={categoriesQuery.data}
        />
      ) : null}

      {!isLoading && queryError ? (
        <ReadFailed
          message={
            queryError instanceof ApiRequestError
              ? queryError.userMessage
              : null
          }
          onRetry={retry}
        />
      ) : readNothing ? (
        <EmptyTransactions />
      ) : (
        <div
          className={cn(
            'grid grid-cols-1 items-start gap-4',
            selectedTx && !isMobile && 'lg:grid-cols-[minmax(0,1fr)_340px]',
          )}
        >
          <div className="flex min-w-0 flex-col gap-3">
            {phone && isLoading ? (
              <Card padding="none" className="flex flex-col gap-3 p-4">
                <ChipSkeletons />
                <RowSkeletons />
              </Card>
            ) : phone ? (
              <>
                <div
                  role="group"
                  aria-label="Lọc theo loại"
                  className="flex flex-wrap items-center gap-1.5"
                >
                  {chips}
                  {filterButton}
                </div>
                {applied}
                <Card padding="none" className="px-4 pt-1 pb-3">
                  {rows}
                </Card>
              </>
            ) : (
              // The search field keeps its place from loading to loaded, so
              // that a press on it is not lost.
              <Card className="flex min-w-0 flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  {isLoading ? (
                    <ChipSkeletons />
                  ) : (
                    <div
                      role="group"
                      aria-label="Lọc theo loại"
                      className="flex flex-wrap items-center gap-1.5"
                    >
                      {chips}
                    </div>
                  )}
                  <div className="flex items-center gap-3">
                    <SearchField />
                    {isLoading ? null : filterButton}
                  </div>
                </div>
                {isLoading ? (
                  <RowSkeletons />
                ) : (
                  <>
                    {applied}
                    <div className="flex flex-col">
                      {filteredDays.length > 0 ? (
                        <div
                          aria-hidden="true"
                          className={cn(
                            COLUMNS,
                            'pr-13 pl-3 pt-1 text-overline tracking-[0.04em] text-text-muted uppercase',
                          )}
                        >
                          <span>Giao dịch</span>
                          <span>Ví</span>
                          <span>Giờ</span>
                          <span className="text-right">Số tiền</span>
                        </div>
                      ) : null}
                      {rows}
                    </div>
                  </>
                )}
              </Card>
            )}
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
              onDuplicate={openDuplicateTransaction}
              onMakeRule={ruleActionFor(selectedTx)}
              isDeleting={selectedRowPending.isDeletePending}
              isEditingPending={selectedRowPending.isEditPending}
              isUndoing={selectedRowPending.isUndoPending}
            />
          ) : null}
        </div>
      )}
      {ready && selectedTx && isMobile ? (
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
          onDuplicate={openDuplicateTransaction}
          onMakeRule={ruleActionFor(selectedTx)}
          isDeleting={selectedRowPending.isDeletePending}
          isEditingPending={selectedRowPending.isEditPending}
          isUndoing={selectedRowPending.isUndoPending}
        />
      ) : null}
      {isOwner && workspaceQuery.userId && workspaceId ? (
        <RuleFormSheet
          open={ruleOpen}
          openingId={ruleOpening.id}
          onOpenChange={setRuleOpen}
          userId={workspaceQuery.userId}
          workspaceId={workspaceId}
          timezone={timezone}
          wallets={wallets}
          categories={categories}
          rule={null}
          draft={ruleOpening.draft}
          ruleName=""
          onSaved={(title) => toast({ tone: 'compact', title })}
        />
      ) : null}
    </section>
  );
}
