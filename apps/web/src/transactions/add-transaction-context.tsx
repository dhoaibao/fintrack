import {
  isAdjustment,
  type EntryKind,
  type Transaction,
} from '@fintrack/shared';
import { useCopy, useToast } from '@fintrack/ui';
import { useQueryClient } from '@tanstack/react-query';
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { ApiRequestError } from '../lib/api.js';
import {
  isRowBusy,
  isRowDeleted,
  resolveAuthoritativeTransaction,
  useActiveWorkspace,
  useCategoriesQuery,
  useWalletsQuery,
} from '../lib/workspace.js';
import { pickableWallets } from '../lib/wallets.js';
import {
  useQuickAddHost,
  type QuickAddHandover,
  type QuickSave,
} from '../quick-add/use-quick-add-host.js';
import { TRANSACTION_FORM_COPY } from './copy.js';
import { duplicateDraftOf, type TransactionDraft } from './drafts.js';
import { TransactionFormSheet } from './transaction-form-sheet.js';

interface TransactionModalApi {
  openAddTransaction: (defaultKind?: EntryKind) => void;
  openEditTransaction: (transaction: Transaction) => void;
  /** Opens the add form filled from a transaction; nothing is saved yet. */
  openDuplicateTransaction: (transaction: Transaction) => void;
  /** Opens S02, with `text` in its field when given. */
  openQuickAdd: (text?: string, handover?: QuickAddHandover) => void;
  /** For a quick-add save that was made without S02. */
  announceQuickSave: (parseId: string, transactions: Transaction[]) => void;
  hasUnknownQuickSave: () => boolean;
  /** The transactions that quick add saved a moment ago. */
  lastQuickSave: QuickSave | null;
}

const TransactionModalContext = createContext<TransactionModalApi | null>(null);

export function useTransactionModal(): TransactionModalApi {
  const ctx = useContext(TransactionModalContext);
  if (!ctx) {
    throw new Error(
      'useTransactionModal must be used inside AddTransactionProvider',
    );
  }
  return ctx;
}

export function AddTransactionProvider({ children }: { children: ReactNode }) {
  const { toast } = useToast();
  const copy = useCopy(TRANSACTION_FORM_COPY);
  const queryClient = useQueryClient();
  const workspaceQuery = useActiveWorkspace();
  const { workspaceId, timezone } = workspaceQuery;
  const walletsQuery = useWalletsQuery(workspaceId);
  // Quick add offers the active wallets; the form also keeps a transaction's.
  const quickAddWallets = useMemo(
    () => pickableWallets(walletsQuery.data ?? []),
    [walletsQuery.data],
  );
  const categoriesQuery = useCategoriesQuery(workspaceId);

  const [open, setOpen] = useState(false);
  const [openingId, setOpeningId] = useState(0);
  const openingIdRef = useRef(0);
  const [initialKind, setInitialKind] = useState<EntryKind>('expense');
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [editBusy, setEditBusy] = useState(false);
  const [draft, setDraft] = useState<TransactionDraft | null>(null);

  const openNew = useCallback(
    (kind: EntryKind, from: TransactionDraft | null) => {
      const nextId = openingIdRef.current + 1;
      openingIdRef.current = nextId;
      setOpeningId(nextId);
      setEditingTx(null);
      setEditBusy(false);
      setDraft(from);
      setInitialKind(kind);
      setOpen(true);
    },
    [],
  );

  const openAddTransaction = useCallback(
    (defaultKind: EntryKind = 'expense') => openNew(defaultKind, null),
    [openNew],
  );

  const openDuplicateTransaction = useCallback(
    (transaction: Transaction) => {
      const source = resolveAuthoritativeTransaction(
        queryClient,
        workspaceId,
        transaction,
      );
      const copy = duplicateDraftOf(source);
      if (copy) openNew(copy.kind, copy);
    },
    [openNew, queryClient, workspaceId],
  );

  const openEditTransaction = useCallback(
    (transaction: Transaction) => {
      const { kind } = transaction;
      // No screen offers it: an adjustment is deleted, never edited.
      if (isAdjustment(kind)) return;
      const nextId = openingIdRef.current + 1;
      openingIdRef.current = nextId;
      setOpeningId(nextId);
      const authoritativeTx = resolveAuthoritativeTransaction(
        queryClient,
        workspaceId,
        transaction,
      );
      const busy =
        isRowBusy(queryClient, workspaceId, transaction.id) ||
        isRowDeleted(queryClient, workspaceId, transaction.id);
      setEditingTx(authoritativeTx);
      setDraft(null);
      setEditBusy(busy);
      setInitialKind(kind);
      setOpen(true);
    },
    [queryClient, workspaceId],
  );

  const handleCloseOpening = useCallback((targetOpeningId: number) => {
    if (openingIdRef.current === targetOpeningId) {
      setOpen(false);
    }
  }, []);

  const prepError =
    workspaceQuery.error ?? walletsQuery.error ?? categoriesQuery.error;
  const prepErrorMessage =
    prepError instanceof ApiRequestError
      ? prepError.userMessage
      : prepError
        ? copy.workspaceFailed
        : !workspaceQuery.isLoading && workspaceId === null
          ? copy.workspaceMissing
          : null;

  const isPreparing =
    workspaceQuery.isLoading ||
    (workspaceId !== null &&
      (walletsQuery.isLoading || categoriesQuery.isLoading));

  const retryPrepare = () => {
    void workspaceQuery.refetch();
    if (workspaceId !== null) {
      void walletsQuery.refetch();
      void categoriesQuery.refetch();
    }
  };

  const {
    openQuickAdd,
    announceQuickSave,
    hasUnknownQuickSave,
    lastQuickSave,
    element: quickAdd,
  } = useQuickAddHost({
    workspaceId,
    timezone,
    wallets: quickAddWallets,
    categories: categoriesQuery.data ?? [],
    preparing: isPreparing,
    prepareError: prepErrorMessage,
    onRetryPrepare: retryPrepare,
  });

  // Not memoized: `announceQuickSave` is new on each render of the host.
  const api = {
    openAddTransaction,
    openEditTransaction,
    openDuplicateTransaction,
    openQuickAdd,
    announceQuickSave,
    hasUnknownQuickSave,
    lastQuickSave,
  };

  return (
    <TransactionModalContext value={api}>
      {children}
      {quickAdd}
      <TransactionFormSheet
        open={open}
        openingId={openingId}
        onOpenChange={setOpen}
        onCloseOpening={handleCloseOpening}
        workspaceId={workspaceId}
        timezone={timezone}
        wallets={walletsQuery.data ?? []}
        categories={categoriesQuery.data ?? []}
        initialKind={initialKind}
        editingTransaction={editingTx}
        draft={draft}
        editBusy={editBusy}
        isPreparing={isPreparing}
        prepareError={prepErrorMessage}
        onRetryPrepare={retryPrepare}
        onSuccess={(message) => toast({ tone: 'compact', title: message })}
      />
    </TransactionModalContext>
  );
}
