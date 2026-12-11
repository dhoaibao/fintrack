import type {
  Category,
  ConfirmPendingItemInput,
  CreateCategoryInput,
  CreateTransactionInput,
  CreateWalletInput,
  CreateWorkspaceInput,
  SaveQuickAddInput,
  Transaction,
  TransactionList,
  UpdateTransactionInput,
  UpdateWalletInput,
  Wallet,
  WalletArchiveInput,
} from '@fintrack/shared';
import { defineCopy } from '@fintrack/ui';
import {
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query';
import { useCallback, useSyncExternalStore } from 'react';
import { useRefreshAiFigures } from '../ai-providers/queries.js';
import { languageInEffect } from './language-in-effect.js';
import {
  archiveWallet,
  confirmPendingItem,
  createCategory,
  createTransaction,
  createWallet,
  createWorkspace,
  discardPendingItem,
  fetchCategories,
  fetchGettingStarted,
  fetchMerchantRules,
  fetchOverview,
  fetchOverviewInsights,
  fetchPendingItems,
  fetchTransactions,
  fetchWalletArchivePreview,
  fetchWallets,
  fetchWorkspaces,
  reorderWallets,
  replaceTransaction,
  restoreWallet,
  saveQuickAdd,
  softDeleteTransaction,
  undoQuickAdd,
  undoTransaction,
  updateWallet,
  type WorkspaceSummary,
} from './api.js';
import { authClient } from './auth-client.js';
import {
  getMonthBounds,
  getTodayIsoDate,
  toFormDateTimeParts,
} from './date.js';
import {
  chooseWorkspace,
  getWorkspaceSwitchCount,
  pickWorkspace,
  readWorkspaceChoice,
  subscribeWorkspaceChoice,
} from './workspace-choice.js';
import { budgetQueryKey } from '../budget/queries.js';
import { goalsQueryKey } from '../goals/queries.js';

export const DEFAULT_TIMEZONE = 'Asia/Ho_Chi_Minh';

const WRITE_ERRORS = defineCopy(
  {
    processing: 'Giao dịch đang được xử lý, vui lòng đợi.',
    deleted: 'Giao dịch này đã bị xóa.',
    changed:
      'Giao dịch đã thay đổi từ một phiên khác. Vui lòng đóng biểu mẫu và mở lại để sửa.',
    updating: 'Giao dịch đang được cập nhật, vui lòng đợi.',
  },
  {
    processing: 'This transaction is being processed. Please wait.',
    deleted: 'This transaction has been deleted.',
    changed:
      'This transaction was changed in another session. Close the form and open it again to edit.',
    updating: 'This transaction is being updated. Please wait.',
  },
);

export const queryKeys = {
  workspaces: (userId: string) => ['user', userId, 'workspaces'] as const,
  wallets: (userId: string, workspaceId: string) =>
    ['user', userId, 'workspaces', workspaceId, 'wallets'] as const,
  categories: (userId: string, workspaceId: string) =>
    ['user', userId, 'workspaces', workspaceId, 'categories'] as const,
  transactionsRoot: (userId: string, workspaceId: string) =>
    ['user', userId, 'workspaces', workspaceId, 'transactions'] as const,
  transactionsMonth: (userId: string, workspaceId: string, monthKey: string) =>
    [
      'user',
      userId,
      'workspaces',
      workspaceId,
      'transactions',
      monthKey,
    ] as const,
  overview: (userId: string, workspaceId: string) =>
    ['user', userId, 'workspaces', workspaceId, 'overview'] as const,
  // Under the overview, so that what refreshes it after a write refreshes this.
  overviewInsights: (userId: string, workspaceId: string) =>
    [
      'user',
      userId,
      'workspaces',
      workspaceId,
      'overview',
      'insights',
    ] as const,
  overviewRecent: (userId: string, workspaceId: string) =>
    ['user', userId, 'workspaces', workspaceId, 'overview', 'recent'] as const,
  gettingStarted: (userId: string, workspaceId: string) =>
    [
      'user',
      userId,
      'workspaces',
      workspaceId,
      'overview',
      'getting-started',
    ] as const,
  merchantRules: (userId: string, workspaceId: string) =>
    ['user', userId, 'workspaces', workspaceId, 'merchant-rules'] as const,
  pendingItems: (userId: string, workspaceId: string) =>
    ['user', userId, 'workspaces', workspaceId, 'pending-items'] as const,
};

interface WorkspaceWriteLedger {
  seq: number;
  readSeq: number;
  changedReadSeq: number;
  epochSeq: number;
  lastWriteSeqById: Map<string, number>;
  rowEpochById: Map<string, number>;
  lastAcceptedChangedReadSeqById: Map<string, number>;
  lastAcceptedPresentChangeSeqById: Map<string, number>;
  deletedAtSeq: Map<string, number>;
  updatedAtSeq: Map<string, { tx: Transaction; seq: number }>;
  latestObservedById: Map<
    string,
    { tx: Transaction; writeSeq: number; readSeq: number }
  >;
  supersededByAbsenceSeq: Map<string, number>;
  pendingDeleteReconcileById: Map<string, number>;
  hiddenPendingDeleteIds: ReadonlySet<string>;
  inFlightEditIds: Set<string>;
  inFlightDeleteIds: Set<string>;
  inFlightUndoIds: Set<string>;
  listeners: Set<() => void>;
}

const ledgersByClient = new WeakMap<
  QueryClient,
  Map<string, WorkspaceWriteLedger>
>();

function getWriteLedger(
  queryClient: QueryClient,
  workspaceId: string,
): WorkspaceWriteLedger {
  let byWorkspace = ledgersByClient.get(queryClient);
  if (!byWorkspace) {
    byWorkspace = new Map();
    ledgersByClient.set(queryClient, byWorkspace);
  }
  let ledger = byWorkspace.get(workspaceId);
  if (!ledger) {
    ledger = {
      seq: 0,
      readSeq: 0,
      changedReadSeq: 0,
      epochSeq: 0,
      lastWriteSeqById: new Map(),
      rowEpochById: new Map(),
      lastAcceptedChangedReadSeqById: new Map(),
      lastAcceptedPresentChangeSeqById: new Map(),
      deletedAtSeq: new Map(),
      updatedAtSeq: new Map(),
      latestObservedById: new Map(),
      supersededByAbsenceSeq: new Map(),
      pendingDeleteReconcileById: new Map(),
      hiddenPendingDeleteIds: new Set(),
      inFlightEditIds: new Set(),
      inFlightDeleteIds: new Set(),
      inFlightUndoIds: new Set(),
      listeners: new Set(),
    };
    byWorkspace.set(workspaceId, ledger);
  }
  return ledger;
}

function bumpRowEpoch(ledger: WorkspaceWriteLedger, txId: string): number {
  ledger.epochSeq += 1;
  ledger.rowEpochById.set(txId, ledger.epochSeq);
  return ledger.epochSeq;
}

function setPendingDeleteReconcile(
  ledger: WorkspaceWriteLedger,
  txId: string,
  conflictReadSeq: number,
) {
  ledger.pendingDeleteReconcileById.set(txId, conflictReadSeq);
  ledger.hiddenPendingDeleteIds = new Set(
    ledger.pendingDeleteReconcileById.keys(),
  );
}

function clearPendingDeleteReconcile(
  ledger: WorkspaceWriteLedger,
  txId: string,
): boolean {
  if (!ledger.pendingDeleteReconcileById.delete(txId)) return false;
  ledger.hiddenPendingDeleteIds = new Set(
    ledger.pendingDeleteReconcileById.keys(),
  );
  return true;
}

const EMPTY_STRING_SET: ReadonlySet<string> = new Set();

export function useHiddenPendingDeleteIds(
  workspaceId: string | null,
): ReadonlySet<string> {
  const queryClient = useQueryClient();
  const ledger = workspaceId ? getWriteLedger(queryClient, workspaceId) : null;

  return useSyncExternalStore(
    (onStoreChange) => {
      if (!ledger) return () => {};
      ledger.listeners.add(onStoreChange);
      return () => {
        ledger.listeners.delete(onStoreChange);
      };
    },
    () => (ledger ? ledger.hiddenPendingDeleteIds : EMPTY_STRING_SET),
  );
}

function notifyLedger(ledger: WorkspaceWriteLedger) {
  for (const listener of ledger.listeners) {
    listener();
  }
}

export function areTransactionsEqual(a: Transaction, b: Transaction): boolean {
  if (a === b) return true;
  if (
    a.id !== b.id ||
    a.kind !== b.kind ||
    a.amount !== b.amount ||
    a.walletId !== b.walletId ||
    a.toWalletId !== b.toWalletId ||
    a.categoryId !== b.categoryId ||
    a.occurredAt !== b.occurredAt ||
    a.title !== b.title ||
    a.note !== b.note
  ) {
    return false;
  }
  if (!a.split && !b.split) return true;
  if (!a.split || !b.split) return false;
  return (
    a.split.totalAmount === b.split.totalAmount &&
    a.split.peopleCount === b.split.peopleCount &&
    a.split.myShare === b.split.myShare
  );
}

export function isRowEditPending(
  queryClient: QueryClient,
  workspaceId: string | null,
  transactionId: string,
): boolean {
  if (!workspaceId) return false;
  return getWriteLedger(queryClient, workspaceId).inFlightEditIds.has(
    transactionId,
  );
}

export function isRowDeletePending(
  queryClient: QueryClient,
  workspaceId: string | null,
  transactionId: string,
): boolean {
  if (!workspaceId) return false;
  return getWriteLedger(queryClient, workspaceId).inFlightDeleteIds.has(
    transactionId,
  );
}

export function isRowUndoPending(
  queryClient: QueryClient,
  workspaceId: string | null,
  transactionId: string,
): boolean {
  if (!workspaceId) return false;
  return getWriteLedger(queryClient, workspaceId).inFlightUndoIds.has(
    transactionId,
  );
}

export function isRowBusy(
  queryClient: QueryClient,
  workspaceId: string | null,
  transactionId: string,
): boolean {
  if (!workspaceId) return false;
  const ledger = getWriteLedger(queryClient, workspaceId);
  return (
    ledger.inFlightEditIds.has(transactionId) ||
    ledger.inFlightDeleteIds.has(transactionId) ||
    ledger.inFlightUndoIds.has(transactionId)
  );
}

export function isRowDeleted(
  queryClient: QueryClient,
  workspaceId: string | null,
  transactionId: string,
): boolean {
  if (!workspaceId) return false;
  return getWriteLedger(queryClient, workspaceId).deletedAtSeq.has(
    transactionId,
  );
}

export function getRowWriteSeq(
  queryClient: QueryClient,
  workspaceId: string | null,
  transactionId: string,
): number {
  if (!workspaceId) return 0;
  return (
    getWriteLedger(queryClient, workspaceId).lastWriteSeqById.get(
      transactionId,
    ) ?? 0
  );
}

export function getRowEpoch(
  queryClient: QueryClient,
  workspaceId: string | null,
  transactionId: string,
): number {
  if (!workspaceId) return 0;
  return (
    getWriteLedger(queryClient, workspaceId).rowEpochById.get(transactionId) ??
    0
  );
}

export function resolveAuthoritativeTransaction(
  queryClient: QueryClient,
  workspaceId: string | null,
  fallbackTx: Transaction,
): Transaction {
  if (!workspaceId) return fallbackTx;
  const ledger = getWriteLedger(queryClient, workspaceId);
  return (
    ledger.updatedAtSeq.get(fallbackTx.id)?.tx ??
    ledger.latestObservedById.get(fallbackTx.id)?.tx ??
    fallbackTx
  );
}

export function isRowSnapshotSuperseded(
  queryClient: QueryClient,
  workspaceId: string | null,
  snapshot: Transaction,
): boolean {
  if (!workspaceId) return false;
  const ledger = getWriteLedger(queryClient, workspaceId);
  if (ledger.supersededByAbsenceSeq.has(snapshot.id)) {
    return true;
  }
  const latest =
    ledger.updatedAtSeq.get(snapshot.id)?.tx ??
    ledger.latestObservedById.get(snapshot.id)?.tx;
  if (!latest) return false;
  return !areTransactionsEqual(latest, snapshot);
}

export function useRowMutationPending(
  workspaceId: string | null,
  transactionId: string | null,
): {
  isEditPending: boolean;
  isDeletePending: boolean;
  isUndoPending: boolean;
} {
  const queryClient = useQueryClient();
  const ledger = workspaceId ? getWriteLedger(queryClient, workspaceId) : null;

  const isEditPending = useSyncExternalStore(
    (onStoreChange) => {
      if (!ledger) return () => {};
      ledger.listeners.add(onStoreChange);
      return () => {
        ledger.listeners.delete(onStoreChange);
      };
    },
    () =>
      Boolean(
        ledger && transactionId && ledger.inFlightEditIds.has(transactionId),
      ),
  );

  const isDeletePending = useSyncExternalStore(
    (onStoreChange) => {
      if (!ledger) return () => {};
      ledger.listeners.add(onStoreChange);
      return () => {
        ledger.listeners.delete(onStoreChange);
      };
    },
    () =>
      Boolean(
        ledger && transactionId && ledger.inFlightDeleteIds.has(transactionId),
      ),
  );

  const isUndoPending = useSyncExternalStore(
    (onStoreChange) => {
      if (!ledger) return () => {};
      ledger.listeners.add(onStoreChange);
      return () => {
        ledger.listeners.delete(onStoreChange);
      };
    },
    () =>
      Boolean(
        ledger && transactionId && ledger.inFlightUndoIds.has(transactionId),
      ),
  );

  return { isEditPending, isDeletePending, isUndoPending };
}

export function useRowDraftStatus(
  workspaceId: string | null,
  snapshot: Transaction | null,
  ignoreActiveEdit: boolean = false,
): {
  isExternalBusy: boolean;
  isDeleted: boolean;
  isSuperseded: boolean;
} {
  const queryClient = useQueryClient();
  const ledger = workspaceId ? getWriteLedger(queryClient, workspaceId) : null;
  const txId = snapshot?.id ?? null;

  const isExternalBusy = useSyncExternalStore(
    (onStoreChange) => {
      if (!ledger) return () => {};
      ledger.listeners.add(onStoreChange);
      return () => {
        ledger.listeners.delete(onStoreChange);
      };
    },
    () =>
      Boolean(
        ledger &&
        txId &&
        (ledger.inFlightDeleteIds.has(txId) ||
          ledger.inFlightUndoIds.has(txId) ||
          (!ignoreActiveEdit && ledger.inFlightEditIds.has(txId))),
      ),
  );

  const isDeleted = useSyncExternalStore(
    (onStoreChange) => {
      if (!ledger) return () => {};
      ledger.listeners.add(onStoreChange);
      return () => {
        ledger.listeners.delete(onStoreChange);
      };
    },
    () => Boolean(ledger && txId && ledger.deletedAtSeq.has(txId)),
  );

  const isSuperseded = useSyncExternalStore(
    (onStoreChange) => {
      if (!ledger) return () => {};
      ledger.listeners.add(onStoreChange);
      return () => {
        ledger.listeners.delete(onStoreChange);
      };
    },
    () => {
      if (!snapshot || !workspaceId || ignoreActiveEdit) return false;
      return isRowSnapshotSuperseded(queryClient, workspaceId, snapshot);
    },
  );

  return { isExternalBusy, isDeleted, isSuperseded };
}

function useSessionUserId(): string | null {
  const { data: session } = authClient.useSession();
  return session?.user?.id ?? null;
}

export function useActiveWorkspace() {
  const userId = useSessionUserId();
  const query = useQuery({
    queryKey: userId
      ? queryKeys.workspaces(userId)
      : ['workspaces', 'unauthenticated'],
    queryFn: ({ signal }) => fetchWorkspaces({ signal }),
    enabled: userId !== null,
    staleTime: 5 * 60_000,
  });

  // Read again on every switch of this tab.
  useSyncExternalStore(
    subscribeWorkspaceChoice,
    getWorkspaceSwitchCount,
    getWorkspaceSwitchCount,
  );
  const workspaces = query.data ?? EMPTY_WORKSPACES;
  const workspace = userId
    ? pickWorkspace(workspaces, readWorkspaceChoice(userId))
    : null;

  const switchTo = useCallback(
    (workspaceId: string) => {
      if (!userId || workspaceId === workspace?.id) return;
      chooseWorkspace(userId, workspaceId);
    },
    [userId, workspace?.id],
  );

  return {
    ...query,
    userId,
    workspaces,
    workspace,
    workspaceId: workspace?.id ?? null,
    timezone: workspace?.timezone ?? DEFAULT_TIMEZONE,
    ownedCount: workspaces.filter((each) => each.role === 'owner').length,
    switchTo,
  };
}

const EMPTY_WORKSPACES: WorkspaceSummary[] = [];

/** The switch count of this tab, which keys what a switch must remount. */
export function useWorkspaceSwitchCount(): number {
  return useSyncExternalStore(
    subscribeWorkspaceChoice,
    getWorkspaceSwitchCount,
    getWorkspaceSwitchCount,
  );
}

/** Creates a workspace and makes it the current one (ADR-082). */
export function useCreateWorkspaceMutation() {
  const userId = useSessionUserId();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateWorkspaceInput) => createWorkspace(input),
    onSuccess: (created) => {
      if (!userId) return;
      const queryKey = queryKeys.workspaces(userId);
      // In the list before the switch, or the switch would fall back to the
      // personal workspace until the list is read again.
      queryClient.setQueryData<WorkspaceSummary[]>(queryKey, (cached) =>
        cached && !cached.some((each) => each.id === created.id)
          ? [...cached, created]
          : cached,
      );
      chooseWorkspace(userId, created.id);
      void queryClient.invalidateQueries({ queryKey, exact: true });
    },
  });
}

export function useWalletsQuery(workspaceId: string | null) {
  const userId = useSessionUserId();
  return useQuery({
    queryKey:
      userId && workspaceId
        ? queryKeys.wallets(userId, workspaceId)
        : ['wallets', 'idle'],
    queryFn: ({ signal }) => fetchWallets(workspaceId!, { signal }),
    enabled: userId !== null && workspaceId !== null,
  });
}

/**
 * What a write of one wallet changes: the list, and every figure of the
 * workspace that names or counts a wallet.
 */
function useWalletWriteSync(workspaceId: string) {
  const userId = useSessionUserId();
  const queryClient = useQueryClient();
  return async (change: (cached: Wallet[]) => Wallet[]) => {
    if (!userId) return;
    const queryKey = queryKeys.wallets(userId, workspaceId);
    // A read under way would put the list from before the write back.
    await queryClient.cancelQueries({ queryKey });
    queryClient.setQueryData<Wallet[]>(
      queryKey,
      (cached) => cached && change(cached),
    );
    void queryClient.invalidateQueries({
      queryKey: ['user', userId, 'workspaces', workspaceId],
    });
  };
}

/**
 * The new wallet stands in the cached list at once, so that a form can pick it.
 */
export function useCreateWalletMutation(workspaceId: string) {
  const sync = useWalletWriteSync(workspaceId);
  return useMutation({
    mutationFn: (input: CreateWalletInput) => createWallet(workspaceId, input),
    onSuccess: (created) => sync((cached) => [...cached, created]),
  });
}

export function useUpdateWalletMutation(workspaceId: string) {
  const sync = useWalletWriteSync(workspaceId);
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      walletId,
      input,
    }: {
      walletId: string;
      input: UpdateWalletInput;
    }) => updateWallet(workspaceId, walletId, input),
    onSuccess: (saved, { input }) => {
      // A balance writes a transaction, so the budget is read again too.
      if (input.balance !== undefined) {
        void queryClient.invalidateQueries({
          queryKey: budgetQueryKey(workspaceId),
        });
      }
      return sync(replacing(saved));
    },
  });
}

/** The cached list with `saved` in the place of the wallet that it is. */
const replacing = (saved: Wallet) => (cached: Wallet[]) =>
  cached.map((wallet) => (wallet.id === saved.id ? saved : wallet));

/**
 * What an archive of the wallet would do, read afresh for each opening of the
 * dialog that asks.
 */
export function useWalletArchivePreviewQuery(
  workspaceId: string,
  walletId: string | null,
) {
  const userId = useSessionUserId();
  return useQuery({
    queryKey: [
      'user',
      userId,
      'workspaces',
      workspaceId,
      'wallet-archive',
      walletId,
    ],
    queryFn: ({ signal }) =>
      fetchWalletArchivePreview(workspaceId, walletId!, { signal }),
    enabled: userId !== null && walletId !== null,
    staleTime: 0,
    gcTime: 0,
  });
}

export function useArchiveWalletMutation(workspaceId: string) {
  const sync = useWalletWriteSync(workspaceId);
  return useMutation({
    mutationFn: ({
      walletId,
      shown,
    }: {
      walletId: string;
      shown: WalletArchiveInput;
    }) => archiveWallet(workspaceId, walletId, shown),
    onSuccess: ({ wallet }) => sync(replacing(wallet)),
  });
}

export function useRestoreWalletMutation(workspaceId: string) {
  const sync = useWalletWriteSync(workspaceId);
  return useMutation({
    mutationFn: (walletId: string) => restoreWallet(workspaceId, walletId),
    onSuccess: (wallet) => sync(replacing(wallet)),
  });
}

/** The wallets stand in the new order at once, and go back if it is refused. */
export function useReorderWalletsMutation(workspaceId: string) {
  const userId = useSessionUserId();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (ids: string[]) => reorderWallets(workspaceId, ids),
    onMutate: async (ids) => {
      if (!userId) return { before: undefined };
      const queryKey = queryKeys.wallets(userId, workspaceId);
      await queryClient.cancelQueries({ queryKey });
      const before = queryClient.getQueryData<Wallet[]>(queryKey);
      if (before) {
        const byId = new Map(before.map((wallet) => [wallet.id, wallet]));
        queryClient.setQueryData<Wallet[]>(
          queryKey,
          ids.flatMap((id) => byId.get(id) ?? []),
        );
      }
      return { before };
    },
    onError: (_cause, _ids, context) => {
      if (userId && context?.before) {
        queryClient.setQueryData(
          queryKeys.wallets(userId, workspaceId),
          context.before,
        );
      }
    },
    onSettled: () =>
      userId
        ? queryClient.invalidateQueries({
            queryKey: queryKeys.wallets(userId, workspaceId),
          })
        : undefined,
  });
}

export function useCategoriesQuery(workspaceId: string | null) {
  const userId = useSessionUserId();
  return useQuery({
    queryKey:
      userId && workspaceId
        ? queryKeys.categories(userId, workspaceId)
        : ['categories', 'idle'],
    queryFn: ({ signal }) => fetchCategories(workspaceId!, { signal }),
    enabled: userId !== null && workspaceId !== null,
    staleTime: 5 * 60_000,
  });
}

/**
 * The new category stands in the cached list at once, so that a form can pick
 * it; the read that follows puts it in the server's order.
 */
export function useCreateCategoryMutation(workspaceId: string) {
  const userId = useSessionUserId();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateCategoryInput) =>
      createCategory(workspaceId, input),
    onSuccess: async (created) => {
      if (!userId) return;
      const queryKey = queryKeys.categories(userId, workspaceId);
      // A read under way would put the list from before the write back.
      await queryClient.cancelQueries({ queryKey });
      queryClient.setQueryData<Category[]>(
        queryKey,
        (cached) => cached && [...cached, created],
      );
      void queryClient.invalidateQueries({ queryKey });
    },
  });
}

/**
 * The learned rules, for the preview of the command palette. They are read again
 * on each mount, because a quick-add save can change them.
 */
export function useMerchantRulesQuery(workspaceId: string | null) {
  const userId = useSessionUserId();
  return useQuery({
    queryKey:
      userId && workspaceId
        ? queryKeys.merchantRules(userId, workspaceId)
        : ['merchant-rules', 'idle'],
    queryFn: ({ signal }) => fetchMerchantRules(workspaceId!, { signal }),
    enabled: userId !== null && workspaceId !== null,
  });
}

export function usePendingItemsQuery(workspaceId: string | null) {
  const userId = useSessionUserId();
  return useQuery({
    queryKey:
      userId && workspaceId
        ? queryKeys.pendingItems(userId, workspaceId)
        : ['pending-items', 'idle'],
    queryFn: ({ signal }) => fetchPendingItems(workspaceId!, { signal }),
    enabled: userId !== null && workspaceId !== null,
    networkMode: 'always',
  });
}

function removeTransactionFromList(
  existing: TransactionList | undefined,
  transactionId: string,
): TransactionList | undefined {
  if (!existing) return existing;
  const nextDays = existing.days
    .map((day) => {
      const kept = day.transactions.filter((tx) => tx.id !== transactionId);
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
  return { days: nextDays };
}

function patchTransactionInList(
  existing: TransactionList | undefined,
  updatedTx: Transaction,
  timezone: string,
  monthKey?: string,
): TransactionList | undefined {
  if (!existing) return existing;
  const targetDay = toFormDateTimeParts(updatedTx.occurredAt, timezone).date;
  const inMonth = !monthKey || targetDay.startsWith(`${monthKey}-`);

  let inserted = false;
  const nextDays = existing.days
    .map((day) => {
      const withoutOld = day.transactions.filter(
        (tx) => tx.id !== updatedTx.id,
      );
      if (day.date === targetDay && inMonth) {
        inserted = true;
        const nextTransactions = [...withoutOld, updatedTx].sort(
          (a, b) =>
            new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime(),
        );
        let income = 0n;
        let expense = 0n;
        for (const tx of nextTransactions) {
          if (tx.kind === 'income') income += tx.amount;
          else if (tx.kind === 'expense') expense += tx.amount;
        }
        return { ...day, income, expense, transactions: nextTransactions };
      }

      if (withoutOld.length === day.transactions.length) return day;
      let income = 0n;
      let expense = 0n;
      for (const tx of withoutOld) {
        if (tx.kind === 'income') income += tx.amount;
        else if (tx.kind === 'expense') expense += tx.amount;
      }
      return { ...day, income, expense, transactions: withoutOld };
    })
    .filter((day) => day.transactions.length > 0);

  if (!inserted && inMonth) {
    nextDays.push({
      date: targetDay,
      income: updatedTx.kind === 'income' ? updatedTx.amount : 0n,
      expense: updatedTx.kind === 'expense' ? updatedTx.amount : 0n,
      transactions: [updatedTx],
    });
    nextDays.sort((a, b) => b.date.localeCompare(a.date));
  }

  return { days: nextDays };
}

function reconcileSiblingMonths(
  queryClient: QueryClient,
  userId: string | null,
  workspaceId: string,
  currentMonthKey: string,
  tx: Transaction,
  timezone: string,
) {
  if (!userId) return;
  const cachedMonths = queryClient.getQueriesData<TransactionList>({
    queryKey: queryKeys.transactionsRoot(userId, workspaceId),
  });
  for (const [key, data] of cachedMonths) {
    const otherMonthKey = typeof key[5] === 'string' ? key[5] : undefined;
    if (!otherMonthKey || otherMonthKey === currentMonthKey) continue;
    queryClient.setQueryData<TransactionList>(
      key,
      patchTransactionInList(data, tx, timezone, otherMonthKey),
    );
  }
}

export function useMonthTransactionsQuery(
  workspaceId: string | null,
  monthKey: string,
  timezone: string = DEFAULT_TIMEZONE,
) {
  const userId = useSessionUserId();
  const queryClient = useQueryClient();
  const bounds = getMonthBounds(monthKey);
  return useQuery({
    queryKey:
      userId && workspaceId
        ? queryKeys.transactionsMonth(userId, workspaceId, monthKey)
        : ['transactions', 'idle', monthKey],
    queryFn: async ({ signal }) => {
      const ledger = getWriteLedger(queryClient, workspaceId!);
      const fetchStartSeq = ledger.seq;
      ledger.readSeq += 1;
      const myReadSeq = ledger.readSeq;

      let list = await fetchTransactions(
        workspaceId!,
        { from: bounds.from, to: bounds.to },
        { signal },
      );

      const returnedRows = new Map<string, Transaction>();
      for (const day of list.days) {
        for (const tx of day.transactions) {
          returnedRows.set(tx.id, tx);
        }
      }

      for (const [txId, tx] of returnedRows.entries()) {
        const delSeq = ledger.deletedAtSeq.get(txId);
        const updSeq = ledger.updatedAtSeq.get(txId)?.seq;
        const writeSeq = ledger.lastWriteSeqById.get(txId) ?? 0;
        const hasNewerLocalWrite =
          (delSeq !== undefined && delSeq > fetchStartSeq) ||
          (updSeq !== undefined && updSeq > fetchStartSeq) ||
          writeSeq > fetchStartSeq;
        if (hasNewerLocalWrite) continue;

        const absenceSeq = ledger.supersededByAbsenceSeq.get(txId);
        if (absenceSeq !== undefined && myReadSeq < absenceSeq) {
          continue;
        }

        ledger.deletedAtSeq.delete(txId);
        ledger.updatedAtSeq.delete(txId);
        ledger.supersededByAbsenceSeq.delete(txId);

        const pendingDelConflictSeq =
          ledger.pendingDeleteReconcileById.get(txId);
        if (
          pendingDelConflictSeq !== undefined &&
          myReadSeq > pendingDelConflictSeq
        ) {
          clearPendingDeleteReconcile(ledger, txId);
          bumpRowEpoch(ledger, txId);
        }

        const existingObs = ledger.latestObservedById.get(txId);
        if (existingObs && existingObs.readSeq > myReadSeq) {
          list =
            patchTransactionInList(list, existingObs.tx, timezone, monthKey) ??
            list;
        } else {
          if (!existingObs || !areTransactionsEqual(existingObs.tx, tx)) {
            ledger.changedReadSeq += 1;
            ledger.lastAcceptedChangedReadSeqById.set(
              txId,
              ledger.changedReadSeq,
            );
            ledger.lastAcceptedPresentChangeSeqById.set(
              txId,
              ledger.changedReadSeq,
            );
            bumpRowEpoch(ledger, txId);
          }
          ledger.latestObservedById.set(txId, {
            tx,
            writeSeq: fetchStartSeq,
            readSeq: myReadSeq,
          });
          reconcileSiblingMonths(
            queryClient,
            userId,
            workspaceId!,
            monthKey,
            tx,
            timezone,
          );
        }
      }

      for (const [txId, obs] of [...ledger.latestObservedById.entries()]) {
        if (returnedRows.has(txId)) continue;
        const writeSeq = ledger.lastWriteSeqById.get(txId) ?? 0;
        if (writeSeq > fetchStartSeq || obs.readSeq > myReadSeq) continue;
        const obsDay = toFormDateTimeParts(obs.tx.occurredAt, timezone).date;
        if (obsDay.startsWith(`${monthKey}-`)) {
          ledger.latestObservedById.delete(txId);
          const pendingDelConflictSeq =
            ledger.pendingDeleteReconcileById.get(txId);
          if (
            pendingDelConflictSeq !== undefined &&
            myReadSeq > pendingDelConflictSeq
          ) {
            if (userId) {
              queryClient.setQueriesData<TransactionList>(
                { queryKey: queryKeys.transactionsRoot(userId, workspaceId!) },
                (existing) => removeTransactionFromList(existing, txId),
              );
            }
            clearPendingDeleteReconcile(ledger, txId);
            ledger.supersededByAbsenceSeq.delete(txId);
            ledger.deletedAtSeq.set(txId, ledger.seq);
          } else {
            ledger.supersededByAbsenceSeq.set(txId, myReadSeq);
            ledger.changedReadSeq += 1;
            ledger.lastAcceptedChangedReadSeqById.set(
              txId,
              ledger.changedReadSeq,
            );
            bumpRowEpoch(ledger, txId);
          }
        }
      }

      for (const [txId, delSeq] of [...ledger.deletedAtSeq.entries()]) {
        if (delSeq > fetchStartSeq) {
          list = removeTransactionFromList(list, txId) ?? list;
        }
      }

      for (const [txId, entry] of [...ledger.updatedAtSeq.entries()]) {
        if (entry.seq > fetchStartSeq) {
          list =
            patchTransactionInList(list, entry.tx, timezone, monthKey) ?? list;
        } else {
          const entryDay = toFormDateTimeParts(
            entry.tx.occurredAt,
            timezone,
          ).date;
          if (entryDay.startsWith(`${monthKey}-`) && !returnedRows.has(txId)) {
            ledger.updatedAtSeq.delete(txId);
          }
        }
      }

      notifyLedger(ledger);
      return list;
    },
    enabled: userId !== null && workspaceId !== null,
  });
}

export function useOverviewQuery(
  workspaceId: string | null,
  timezone: string = DEFAULT_TIMEZONE,
) {
  const userId = useSessionUserId();
  const queryClient = useQueryClient();
  return useQuery({
    queryKey:
      userId && workspaceId
        ? queryKeys.overview(userId, workspaceId)
        : ['overview', 'idle'],
    queryFn: async ({ signal }) => {
      const ledger = getWriteLedger(queryClient, workspaceId!);
      const fetchStartSeq = ledger.seq;
      ledger.readSeq += 1;
      const myReadSeq = ledger.readSeq;
      const todayAtStart = getTodayIsoDate(timezone);

      const overview = await fetchOverview(workspaceId!, { signal });
      const todayAtEnd = getTodayIsoDate(timezone);
      const returnedIds = new Set<string>();

      for (const tx of overview.todayTransactions) {
        returnedIds.add(tx.id);
        const delSeq = ledger.deletedAtSeq.get(tx.id);
        const updSeq = ledger.updatedAtSeq.get(tx.id)?.seq;
        const writeSeq = ledger.lastWriteSeqById.get(tx.id) ?? 0;
        const hasNewerLocalWrite =
          (delSeq !== undefined && delSeq > fetchStartSeq) ||
          (updSeq !== undefined && updSeq > fetchStartSeq) ||
          writeSeq > fetchStartSeq;
        if (hasNewerLocalWrite) continue;

        const absenceSeq = ledger.supersededByAbsenceSeq.get(tx.id);
        if (absenceSeq !== undefined && myReadSeq < absenceSeq) {
          continue;
        }

        ledger.deletedAtSeq.delete(tx.id);
        ledger.updatedAtSeq.delete(tx.id);
        ledger.supersededByAbsenceSeq.delete(tx.id);

        const pendingDelConflictSeq = ledger.pendingDeleteReconcileById.get(
          tx.id,
        );
        if (
          pendingDelConflictSeq !== undefined &&
          myReadSeq > pendingDelConflictSeq
        ) {
          clearPendingDeleteReconcile(ledger, tx.id);
          bumpRowEpoch(ledger, tx.id);
        }

        const existingObs = ledger.latestObservedById.get(tx.id);
        if (!existingObs || myReadSeq >= existingObs.readSeq) {
          if (!existingObs || !areTransactionsEqual(existingObs.tx, tx)) {
            ledger.changedReadSeq += 1;
            ledger.lastAcceptedChangedReadSeqById.set(
              tx.id,
              ledger.changedReadSeq,
            );
            ledger.lastAcceptedPresentChangeSeqById.set(
              tx.id,
              ledger.changedReadSeq,
            );
            bumpRowEpoch(ledger, tx.id);
          }
          ledger.latestObservedById.set(tx.id, {
            tx,
            writeSeq: fetchStartSeq,
            readSeq: myReadSeq,
          });
          reconcileSiblingMonths(
            queryClient,
            userId,
            workspaceId!,
            '',
            tx,
            timezone,
          );
        }
      }

      if (todayAtStart === todayAtEnd) {
        for (const [txId, obs] of [...ledger.latestObservedById.entries()]) {
          if (returnedIds.has(txId)) continue;
          const writeSeq = ledger.lastWriteSeqById.get(txId) ?? 0;
          if (writeSeq > fetchStartSeq || obs.readSeq > myReadSeq) continue;
          const obsDay = toFormDateTimeParts(obs.tx.occurredAt, timezone).date;
          if (obsDay === todayAtStart) {
            ledger.latestObservedById.delete(txId);
            const pendingDelConflictSeq =
              ledger.pendingDeleteReconcileById.get(txId);
            if (
              pendingDelConflictSeq !== undefined &&
              myReadSeq > pendingDelConflictSeq
            ) {
              if (userId) {
                queryClient.setQueriesData<TransactionList>(
                  {
                    queryKey: queryKeys.transactionsRoot(userId, workspaceId!),
                  },
                  (existing) => removeTransactionFromList(existing, txId),
                );
              }
              clearPendingDeleteReconcile(ledger, txId);
              ledger.supersededByAbsenceSeq.delete(txId);
              ledger.deletedAtSeq.set(txId, ledger.seq);
            } else {
              ledger.supersededByAbsenceSeq.set(txId, myReadSeq);
              ledger.changedReadSeq += 1;
              ledger.lastAcceptedChangedReadSeqById.set(
                txId,
                ledger.changedReadSeq,
              );
              bumpRowEpoch(ledger, txId);
            }
          }
        }
      }

      notifyLedger(ledger);
      return overview;
    },
    enabled: userId !== null && workspaceId !== null,
  });
}

/** Whether the workspace has a transaction, for the getting-started card. */
export function useGettingStartedQuery(workspaceId: string | null) {
  const userId = useSessionUserId();
  return useQuery({
    queryKey:
      userId && workspaceId
        ? queryKeys.gettingStarted(userId, workspaceId)
        : ['getting-started', 'idle'],
    queryFn: ({ signal }) => fetchGettingStarted(workspaceId!, { signal }),
    enabled: userId !== null && workspaceId !== null,
  });
}

export function useOverviewInsightsQuery(workspaceId: string | null) {
  const userId = useSessionUserId();
  return useQuery({
    queryKey:
      userId && workspaceId
        ? queryKeys.overviewInsights(userId, workspaceId)
        : ['overview-insights', 'idle'],
    queryFn: ({ signal }) => fetchOverviewInsights(workspaceId!, { signal }),
    enabled: userId !== null && workspaceId !== null,
    // The worker changes what comes up and what is suggested.
    staleTime: 0,
  });
}

/**
 * The month's rows as S01 lists them under today's. It has a cache of its own:
 * S03's month and the bookkeeping of its writes stay as they are, and a write
 * does not wait for what S01 shows beside today's rows.
 */
export function useRecentTransactionsQuery(
  workspaceId: string | null,
  monthKey: string,
) {
  const userId = useSessionUserId();
  const bounds = getMonthBounds(monthKey);
  return useQuery({
    queryKey:
      userId && workspaceId
        ? [...queryKeys.overviewRecent(userId, workspaceId), monthKey]
        : ['recent-transactions', 'idle', monthKey],
    queryFn: ({ signal }) =>
      fetchTransactions(
        workspaceId!,
        { from: bounds.from, to: bounds.to },
        { signal },
      ),
    enabled: userId !== null && workspaceId !== null,
    staleTime: 0,
  });
}

function useBookkeepingSync(workspaceId: string) {
  const userId = useSessionUserId();
  const queryClient = useQueryClient();

  const cancelReads = async () => {
    if (!userId) return;
    await Promise.all([
      queryClient.cancelQueries({
        queryKey: queryKeys.transactionsRoot(userId, workspaceId),
      }),
      queryClient.cancelQueries({
        queryKey: queryKeys.overview(userId, workspaceId),
      }),
      queryClient.cancelQueries({
        queryKey: queryKeys.wallets(userId, workspaceId),
      }),
    ]);
  };

  const invalidate = () => {
    if (!userId) return Promise.resolve();
    // What S01 shows beside the rows and the figures is read again too, but no
    // write waits for it.
    for (const queryKey of [
      queryKeys.overviewInsights(userId, workspaceId),
      queryKeys.overviewRecent(userId, workspaceId),
      queryKeys.gettingStarted(userId, workspaceId),
      budgetQueryKey(workspaceId),
      goalsQueryKey(userId, workspaceId),
    ]) {
      void queryClient.invalidateQueries({ queryKey });
    }
    return Promise.all([
      queryClient.invalidateQueries({
        queryKey: queryKeys.transactionsRoot(userId, workspaceId),
      }),
      queryClient.invalidateQueries({
        queryKey: queryKeys.overview(userId, workspaceId),
        exact: true,
      }),
      queryClient.invalidateQueries({
        queryKey: queryKeys.wallets(userId, workspaceId),
      }),
    ]);
  };

  return { userId, queryClient, cancelReads, invalidate };
}

export function applyReplaceAcknowledgment(
  queryClient: QueryClient,
  userId: string | null,
  workspaceId: string,
  updated: Transaction,
  startSeq: number,
  timezone: string = DEFAULT_TIMEZONE,
  startChangedReadSeq?: number,
): {
  transaction: Transaction;
  superseded: boolean;
  writeSeq: number;
  rowEpoch: number;
} {
  const ledger = getWriteLedger(queryClient, workspaceId);
  const delSeq = ledger.deletedAtSeq.get(updated.id);
  const lastWriteSeq = ledger.lastWriteSeqById.get(updated.id) ?? 0;
  if ((delSeq !== undefined && delSeq > startSeq) || lastWriteSeq > startSeq) {
    return {
      transaction: updated,
      superseded: true,
      writeSeq: Math.max(delSeq ?? 0, lastWriteSeq),
      rowEpoch: ledger.rowEpochById.get(updated.id) ?? 0,
    };
  }

  const changedReadSeq =
    ledger.lastAcceptedChangedReadSeqById.get(updated.id) ?? 0;
  if (
    startChangedReadSeq !== undefined &&
    changedReadSeq > startChangedReadSeq
  ) {
    const observed = ledger.latestObservedById.get(updated.id)?.tx;
    if (!observed || !areTransactionsEqual(observed, updated)) {
      ledger.supersededByAbsenceSeq.set(updated.id, ledger.readSeq);
      const rowEpoch = bumpRowEpoch(ledger, updated.id);
      notifyLedger(ledger);
      return {
        transaction: updated,
        superseded: true,
        writeSeq: lastWriteSeq,
        rowEpoch,
      };
    }
  }

  ledger.seq += 1;
  const writeSeq = ledger.seq;
  const rowEpoch = bumpRowEpoch(ledger, updated.id);
  ledger.lastWriteSeqById.set(updated.id, writeSeq);
  ledger.supersededByAbsenceSeq.delete(updated.id);
  clearPendingDeleteReconcile(ledger, updated.id);
  ledger.updatedAtSeq.set(updated.id, { tx: updated, seq: writeSeq });
  ledger.latestObservedById.set(updated.id, {
    tx: updated,
    writeSeq,
    readSeq: ledger.readSeq,
  });

  if (userId) {
    const cachedMonths = queryClient.getQueriesData<TransactionList>({
      queryKey: queryKeys.transactionsRoot(userId, workspaceId),
    });
    for (const [key, data] of cachedMonths) {
      const monthKey = typeof key[5] === 'string' ? key[5] : undefined;
      queryClient.setQueryData<TransactionList>(
        key,
        patchTransactionInList(data, updated, timezone, monthKey),
      );
    }
  }

  return { transaction: updated, superseded: false, writeSeq, rowEpoch };
}

export function applyUndoAcknowledgment(
  queryClient: QueryClient,
  userId: string | null,
  workspaceId: string,
  restoredTx: Transaction,
  startSeq: number,
  timezone: string = DEFAULT_TIMEZONE,
  startChangedReadSeq?: number,
): {
  transaction: Transaction;
  superseded: boolean;
  writeSeq: number;
  rowEpoch: number;
} {
  const ledger = getWriteLedger(queryClient, workspaceId);
  const latestWriteSeq = ledger.lastWriteSeqById.get(restoredTx.id) ?? 0;
  if (latestWriteSeq > startSeq) {
    return {
      transaction: restoredTx,
      superseded: true,
      writeSeq: latestWriteSeq,
      rowEpoch: ledger.rowEpochById.get(restoredTx.id) ?? 0,
    };
  }

  const changedReadSeq =
    ledger.lastAcceptedChangedReadSeqById.get(restoredTx.id) ?? 0;
  if (
    startChangedReadSeq !== undefined &&
    changedReadSeq > startChangedReadSeq
  ) {
    const observed = ledger.latestObservedById.get(restoredTx.id)?.tx;
    if (!observed || !areTransactionsEqual(observed, restoredTx)) {
      ledger.supersededByAbsenceSeq.set(restoredTx.id, ledger.readSeq);
      const rowEpoch = bumpRowEpoch(ledger, restoredTx.id);
      notifyLedger(ledger);
      return {
        transaction: restoredTx,
        superseded: true,
        writeSeq: latestWriteSeq,
        rowEpoch,
      };
    }
  }

  ledger.seq += 1;
  const writeSeq = ledger.seq;
  const rowEpoch = bumpRowEpoch(ledger, restoredTx.id);
  ledger.lastWriteSeqById.set(restoredTx.id, writeSeq);
  ledger.deletedAtSeq.delete(restoredTx.id);
  ledger.supersededByAbsenceSeq.delete(restoredTx.id);
  clearPendingDeleteReconcile(ledger, restoredTx.id);
  ledger.updatedAtSeq.set(restoredTx.id, { tx: restoredTx, seq: writeSeq });
  ledger.latestObservedById.set(restoredTx.id, {
    tx: restoredTx,
    writeSeq,
    readSeq: ledger.readSeq,
  });

  if (userId) {
    const cachedMonths = queryClient.getQueriesData<TransactionList>({
      queryKey: queryKeys.transactionsRoot(userId, workspaceId),
    });
    for (const [key, data] of cachedMonths) {
      const monthKey = typeof key[5] === 'string' ? key[5] : undefined;
      queryClient.setQueryData<TransactionList>(
        key,
        patchTransactionInList(data, restoredTx, timezone, monthKey),
      );
    }
  }

  return { transaction: restoredTx, superseded: false, writeSeq, rowEpoch };
}

export function useCreateTransactionMutation(workspaceId: string) {
  const { cancelReads, invalidate } = useBookkeepingSync(workspaceId);
  return useMutation({
    mutationFn: (input: CreateTransactionInput) =>
      createTransaction(workspaceId, input),
    onSuccess: async () => {
      await cancelReads();
      return invalidate();
    },
  });
}

/**
 * Reloads what a quick-add write changes, without making the caller wait: the
 * result of the write, and its undo, must not hang on a slow read.
 */
function useReloadInBackground(workspaceId: string) {
  const { userId, queryClient, cancelReads, invalidate } =
    useBookkeepingSync(workspaceId);
  return () => {
    const reload = async () => {
      // A save can teach a rule. Not awaited: the rest need not wait for it.
      if (userId) {
        void queryClient.invalidateQueries({
          queryKey: queryKeys.merchantRules(userId, workspaceId),
        });
        // A save can leave items waiting, and an undo removes them. A read
        // that is already on its way started before the write: invalidating
        // alone would take its answer, so it is cancelled first.
        const pendingKey = queryKeys.pendingItems(userId, workspaceId);
        void queryClient
          .cancelQueries({ queryKey: pendingKey })
          .then(() => queryClient.invalidateQueries({ queryKey: pendingKey }));
      }
      await cancelReads();
      await invalidate();
    };
    void reload();
  };
}

export function useSaveQuickAddMutation(workspaceId: string) {
  const reload = useReloadInBackground(workspaceId);
  const refreshFigures = useRefreshAiFigures(workspaceId);
  return useMutation({
    mutationFn: ({
      parseId,
      input,
    }: {
      parseId: string;
      input: SaveQuickAddInput;
    }) => saveQuickAdd(workspaceId, parseId, input),
    // By default a mutation waits, silently, for the browser to be online.
    networkMode: 'always',
    // Also after a failure: a save whose answer got lost may have happened.
    onSettled: () => {
      reload();
      refreshFigures();
    },
  });
}

export function useConfirmPendingItemMutation(workspaceId: string) {
  const reload = useReloadInBackground(workspaceId);
  return useMutation({
    mutationFn: ({
      parseId,
      index,
      input,
    }: {
      parseId: string;
      index: number;
      input: ConfirmPendingItemInput;
    }) => confirmPendingItem(workspaceId, parseId, index, input),
    networkMode: 'always',
    // Also after a failure: a confirm whose answer got lost may have happened.
    onSettled: reload,
  });
}

export function useDiscardPendingItemMutation(workspaceId: string) {
  const reload = useReloadInBackground(workspaceId);
  return useMutation({
    mutationFn: ({ parseId, index }: { parseId: string; index: number }) =>
      discardPendingItem(workspaceId, parseId, index),
    networkMode: 'always',
    onSettled: reload,
  });
}

export function useUndoQuickAddMutation(workspaceId: string) {
  const reload = useReloadInBackground(workspaceId);
  return useMutation({
    mutationFn: (parseId: string) => undoQuickAdd(workspaceId, parseId),
    networkMode: 'always',
    onSettled: reload,
  });
}

export function useReplaceTransactionMutation(
  workspaceId: string,
  timezone: string = DEFAULT_TIMEZONE,
) {
  const { userId, queryClient, cancelReads, invalidate } =
    useBookkeepingSync(workspaceId);
  const ledger = workspaceId ? getWriteLedger(queryClient, workspaceId) : null;

  return useMutation({
    mutationFn: async ({
      transactionId,
      input,
      expectedSnapshot,
    }: {
      transactionId: string;
      input: UpdateTransactionInput;
      expectedSnapshot?: Transaction;
    }) => {
      if (ledger) {
        if (
          ledger.inFlightEditIds.has(transactionId) ||
          ledger.inFlightDeleteIds.has(transactionId) ||
          ledger.inFlightUndoIds.has(transactionId)
        ) {
          throw new Error(WRITE_ERRORS[languageInEffect()].processing);
        }
        if (ledger.deletedAtSeq.has(transactionId)) {
          throw new Error(WRITE_ERRORS[languageInEffect()].deleted);
        }
        if (
          expectedSnapshot &&
          isRowSnapshotSuperseded(queryClient, workspaceId, expectedSnapshot)
        ) {
          throw new Error(WRITE_ERRORS[languageInEffect()].changed);
        }
      }

      const startSeq = ledger ? ledger.seq : 0;
      const startChangedReadSeq = ledger
        ? (ledger.lastAcceptedChangedReadSeqById.get(transactionId) ?? 0)
        : 0;
      if (ledger) {
        ledger.inFlightEditIds.add(transactionId);
        notifyLedger(ledger);
      }
      try {
        const updated = await replaceTransaction(
          workspaceId,
          transactionId,
          input,
        );
        if (!ledger) {
          return {
            transaction: updated,
            superseded: false,
            writeSeq: 0,
            rowEpoch: 0,
          };
        }
        await cancelReads();
        const ack = applyReplaceAcknowledgment(
          queryClient,
          userId,
          workspaceId,
          updated,
          startSeq,
          timezone,
          startChangedReadSeq,
        );
        if (ack.superseded) {
          void invalidate();
        } else {
          await invalidate();
        }
        return ack;
      } finally {
        if (ledger) {
          ledger.inFlightEditIds.delete(transactionId);
          notifyLedger(ledger);
        }
      }
    },
  });
}

export type DeleteMutationInput =
  | string
  | {
      transactionId: string;
      expectedRowEpoch?: number;
      expectedSnapshot?: Transaction;
    };

export function useSoftDeleteTransactionMutation(workspaceId: string) {
  const { userId, queryClient, cancelReads, invalidate } =
    useBookkeepingSync(workspaceId);
  const ledger = workspaceId ? getWriteLedger(queryClient, workspaceId) : null;

  return useMutation({
    mutationFn: async (arg: DeleteMutationInput) => {
      const transactionId = typeof arg === 'string' ? arg : arg.transactionId;
      const expectedRowEpoch =
        typeof arg === 'string' ? undefined : arg.expectedRowEpoch;
      const expectedSnapshot =
        typeof arg === 'string' ? undefined : arg.expectedSnapshot;

      if (ledger) {
        if (
          ledger.inFlightEditIds.has(transactionId) ||
          ledger.inFlightDeleteIds.has(transactionId) ||
          ledger.inFlightUndoIds.has(transactionId)
        ) {
          throw new Error(WRITE_ERRORS[languageInEffect()].updating);
        }

        const currentRowEpoch = ledger.rowEpochById.get(transactionId) ?? 0;
        if (
          (expectedRowEpoch !== undefined &&
            currentRowEpoch > expectedRowEpoch) ||
          (expectedSnapshot &&
            isRowSnapshotSuperseded(queryClient, workspaceId, expectedSnapshot))
        ) {
          return {
            transactionId,
            superseded: true as const,
            undoAllowed: false as const,
            dispatched: false as const,
            writeSeq: ledger.lastWriteSeqById.get(transactionId) ?? 0,
            rowEpoch: currentRowEpoch,
          };
        }
      }

      const startSeq = ledger ? ledger.seq : 0;
      const startPresentChangeSeq = ledger
        ? (ledger.lastAcceptedPresentChangeSeqById.get(transactionId) ?? 0)
        : 0;
      if (ledger) {
        ledger.inFlightDeleteIds.add(transactionId);
        notifyLedger(ledger);
      }

      try {
        await softDeleteTransaction(workspaceId, transactionId);
        await cancelReads();

        const latestWriteSeq = ledger?.lastWriteSeqById.get(transactionId) ?? 0;
        const presentChangeSeq =
          ledger?.lastAcceptedPresentChangeSeqById.get(transactionId) ?? 0;
        if (
          ledger &&
          (latestWriteSeq > startSeq ||
            presentChangeSeq > startPresentChangeSeq)
        ) {
          if (latestWriteSeq > startSeq) {
            return {
              transactionId,
              superseded: true as const,
              undoAllowed: false as const,
              dispatched: true as const,
              writeSeq: latestWriteSeq,
              rowEpoch: ledger.rowEpochById.get(transactionId) ?? 0,
            };
          }
          const conflictReadSeq = ledger.readSeq;
          ledger.supersededByAbsenceSeq.set(transactionId, conflictReadSeq + 1);
          setPendingDeleteReconcile(ledger, transactionId, conflictReadSeq);
          const postConflictEpoch = bumpRowEpoch(ledger, transactionId);
          notifyLedger(ledger);
          return {
            transactionId,
            superseded: true as const,
            undoAllowed: true as const,
            dispatched: true as const,
            writeSeq: latestWriteSeq,
            rowEpoch: postConflictEpoch,
          };
        }

        let writeSeq = 0;
        let rowEpoch = 0;
        if (ledger) {
          ledger.seq += 1;
          writeSeq = ledger.seq;
          rowEpoch = bumpRowEpoch(ledger, transactionId);
          ledger.lastWriteSeqById.set(transactionId, writeSeq);
          ledger.deletedAtSeq.set(transactionId, writeSeq);
          ledger.updatedAtSeq.delete(transactionId);
          ledger.latestObservedById.delete(transactionId);
          ledger.supersededByAbsenceSeq.delete(transactionId);
          clearPendingDeleteReconcile(ledger, transactionId);
        }

        if (userId) {
          queryClient.setQueriesData<TransactionList>(
            { queryKey: queryKeys.transactionsRoot(userId, workspaceId) },
            (existing) => removeTransactionFromList(existing, transactionId),
          );
        }
        return {
          transactionId,
          superseded: false as const,
          undoAllowed: true as const,
          dispatched: true as const,
          writeSeq,
          rowEpoch,
        };
      } finally {
        if (ledger) {
          ledger.inFlightDeleteIds.delete(transactionId);
          notifyLedger(ledger);
        }
      }
    },
    onSuccess: (result) => {
      if (result.dispatched) {
        void invalidate();
      }
    },
  });
}

export type UndoMutationInput =
  string | { transactionId: string; expectedRowEpoch?: number };

export function useUndoTransactionMutation(
  workspaceId: string,
  timezone: string = DEFAULT_TIMEZONE,
) {
  const { userId, queryClient, cancelReads, invalidate } =
    useBookkeepingSync(workspaceId);
  const ledger = workspaceId ? getWriteLedger(queryClient, workspaceId) : null;

  return useMutation({
    mutationFn: async (arg: UndoMutationInput) => {
      const transactionId = typeof arg === 'string' ? arg : arg.transactionId;
      const expectedRowEpoch =
        typeof arg === 'string' ? undefined : arg.expectedRowEpoch;

      if (ledger) {
        if (
          ledger.inFlightEditIds.has(transactionId) ||
          ledger.inFlightDeleteIds.has(transactionId) ||
          ledger.inFlightUndoIds.has(transactionId)
        ) {
          throw new Error(WRITE_ERRORS[languageInEffect()].updating);
        }

        const currentRowEpoch = ledger.rowEpochById.get(transactionId) ?? 0;
        if (
          expectedRowEpoch !== undefined &&
          currentRowEpoch > expectedRowEpoch
        ) {
          return {
            transaction: null,
            superseded: true as const,
            dispatched: false as const,
            writeSeq: ledger.lastWriteSeqById.get(transactionId) ?? 0,
            rowEpoch: currentRowEpoch,
          };
        }
      }

      const startSeq = ledger ? ledger.seq : 0;
      const startChangedReadSeq = ledger
        ? (ledger.lastAcceptedChangedReadSeqById.get(transactionId) ?? 0)
        : 0;
      if (ledger) {
        ledger.inFlightUndoIds.add(transactionId);
        notifyLedger(ledger);
      }

      try {
        const restoredTx = await undoTransaction(workspaceId, transactionId);
        await cancelReads();
        const ack = applyUndoAcknowledgment(
          queryClient,
          userId,
          workspaceId,
          restoredTx,
          startSeq,
          timezone,
          startChangedReadSeq,
        );
        return { ...ack, dispatched: true as const };
      } finally {
        if (ledger) {
          ledger.inFlightUndoIds.delete(transactionId);
          notifyLedger(ledger);
        }
      }
    },
    onSuccess: (result) => {
      if (result.dispatched) {
        void invalidate();
      }
    },
  });
}
