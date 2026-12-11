import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { budgetQueryKey } from '../budget/queries.js';
import { goalsQueryKey } from '../goals/queries.js';
import { keepLanguageInEffect } from './language-in-effect.js';
import { getTodayIsoDate } from './date.js';
import {
  applyReplaceAcknowledgment,
  applyUndoAcknowledgment,
  isRowBusy,
  isRowSnapshotSuperseded,
  isRowUndoPending,
  queryKeys,
  resolveAuthoritativeTransaction,
  useCreateTransactionMutation,
  useMonthTransactionsQuery,
  useDiscardPendingItemMutation,
  useOverviewQuery,
  usePendingItemsQuery,
  useReplaceTransactionMutation,
  useSoftDeleteTransactionMutation,
  useUndoTransactionMutation,
} from './workspace.js';

vi.mock('./auth-client.js', () => ({
  authClient: {
    useSession: () => ({
      data: { user: { id: 'user-1', name: 'Anh', email: 'a@example.com' } },
      isPending: false,
      isRefetching: false,
      error: null,
    }),
  },
}));

const WS_ID = '11111111-1111-4111-8111-111111111111';
const CASH_ID = '22222222-2222-4222-8222-222222222222';
const CAT_COFFEE = '33333333-3333-4333-8333-333333333331';
const TX_1 = '44444444-4444-4444-8444-444444444441';

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('workspace write ledger & query cancellation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('aborts an in-flight initial GET on write and prevents late PUT from resurrecting an acknowledged DELETE', async () => {
    const initialRow = {
      id: TX_1,
      kind: 'expense',
      amount: '35000',
      walletId: CASH_ID,
      toWalletId: null,
      categoryId: CAT_COFFEE,
      occurredAt: '2026-11-26T08:15:00+07:00',
      title: 'Cà phê sáng',
      note: null,
      split: null,
      source: 'manual' as const,
    };
    const updatedRow = { ...initialRow, amount: '50000' };

    let initialSignal: AbortSignal | undefined;
    let resolveInitialGet!: (res: Response) => void;
    let resolvePut!: (res: Response) => void;
    let getCount = 0;
    let deletedOnServer = false;
    let undone = false;

    const fetchMock = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = typeof input === 'string' ? input : input.toString();
        const method = init?.method ?? 'GET';
        if (
          method === 'GET' &&
          url.startsWith(`/api/workspaces/${WS_ID}/transactions`)
        ) {
          getCount += 1;
          if (getCount === 1) {
            initialSignal = init?.signal ?? undefined;
            return new Promise<Response>((resolve) => {
              resolveInitialGet = resolve;
            });
          }
          if (undone) {
            return jsonResponse({
              days: [
                {
                  date: '2026-11-26',
                  income: '0',
                  expense: '35000',
                  transactions: [initialRow],
                },
              ],
            });
          }
          if (!deletedOnServer) {
            return jsonResponse({
              days: [
                {
                  date: '2026-11-26',
                  income: '0',
                  expense: '50000',
                  transactions: [updatedRow],
                },
              ],
            });
          }
          // Hold post-delete GET open to verify cache state without fresh GET.
          return new Promise<Response>(() => {});
        }
        if (
          method === 'PUT' &&
          url === `/api/workspaces/${WS_ID}/transactions/${TX_1}`
        ) {
          return new Promise<Response>((resolve) => {
            resolvePut = resolve;
          });
        }
        if (
          method === 'DELETE' &&
          url === `/api/workspaces/${WS_ID}/transactions/${TX_1}`
        ) {
          deletedOnServer = true;
          return new Response(null, { status: 204 });
        }
        if (
          method === 'POST' &&
          url === `/api/workspaces/${WS_ID}/transactions/${TX_1}/undo`
        ) {
          undone = true;
          return jsonResponse(initialRow, 200);
        }
        return jsonResponse({}, 200);
      },
    );
    vi.stubGlobal('fetch', fetchMock);

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );

    const { result } = renderHook(
      () => ({
        list: useMonthTransactionsQuery(WS_ID, '2026-11', 'Asia/Ho_Chi_Minh'),
        replace: useReplaceTransactionMutation(WS_ID, 'Asia/Ho_Chi_Minh'),
        del: useSoftDeleteTransactionMutation(WS_ID),
        undo: useUndoTransactionMutation(WS_ID, 'Asia/Ho_Chi_Minh'),
      }),
      { wrapper },
    );

    await waitFor(() => expect(resolveInitialGet).toBeDefined());

    // Start PUT, then acknowledge DELETE while PUT is still in flight.
    let putPromise!: Promise<unknown>;
    act(() => {
      putPromise = result.current.replace.mutateAsync({
        transactionId: TX_1,
        input: {
          kind: 'expense',
          amount: 50_000n,
          walletId: CASH_ID,
          categoryId: CAT_COFFEE,
          occurredAt: '2026-11-26T08:15:00+07:00',
          title: 'Cà phê sáng',
        },
      });
    });
    await waitFor(() => expect(resolvePut).toBeDefined());

    // Verify dispatch lock rejects concurrent DELETE while PUT is in flight.
    await expect(result.current.del.mutateAsync(TX_1)).rejects.toThrow(
      'Giao dịch đang được cập nhật, vui lòng đợi.',
    );

    // Resolve PUT -> cancelReads() aborts initial pre-write GET; late initial GET must not overwrite PUT.
    resolvePut(jsonResponse(updatedRow, 200));
    await act(async () => {
      await putPromise;
    });

    expect(initialSignal?.aborted).toBe(true);

    resolveInitialGet(
      jsonResponse({
        days: [
          {
            date: '2026-11-26',
            income: '0',
            expense: '35000',
            transactions: [initialRow],
          },
        ],
      }),
    );

    await act(async () => {
      await result.current.del.mutateAsync(TX_1);
    });

    const latePut = applyReplaceAcknowledgment(
      queryClient,
      'user-1',
      WS_ID,
      {
        id: TX_1,
        kind: 'expense',
        amount: 50_000n,
        walletId: CASH_ID,
        toWalletId: null,
        categoryId: CAT_COFFEE,
        occurredAt: '2026-11-26T08:15:00+07:00',
        title: 'Cà phê sáng',
        note: null,
        split: null,
        source: 'manual' as const,
      },
      0,
      'Asia/Ho_Chi_Minh',
    );
    expect(latePut.superseded).toBe(true);

    const cachedAfterLatePut = queryClient.getQueryData<{
      days: Array<{ transactions: unknown[] }>;
    }>(queryKeys.transactionsMonth('user-1', WS_ID, '2026-11'));
    expect(cachedAfterLatePut?.days ?? []).toEqual([]);

    // Undo restores the row via reconciliation.
    await act(async () => {
      await result.current.undo.mutateAsync(TX_1);
    });
    await waitFor(() => {
      expect(result.current.list.data?.days[0]?.transactions[0]?.id).toBe(TX_1);
    });
  });

  it('retires prior PUT/Undo ledger overrides once a newer post-write GET succeeds (R6-1)', async () => {
    const row35k = {
      id: TX_1,
      kind: 'expense',
      amount: '35000',
      walletId: CASH_ID,
      toWalletId: null,
      categoryId: CAT_COFFEE,
      occurredAt: '2026-11-26T08:15:00+07:00',
      title: 'Cà phê',
      note: null,
      split: null,
      source: 'manual' as const,
    };
    const row50k = { ...row35k, amount: '50000' };
    const row60kFromTabB = {
      ...row35k,
      amount: '60000',
      split: { totalAmount: '120000', peopleCount: 2, myShare: '60000' },
    };
    let phase: 'initial' | 'after-put' | 'after-undo' = 'initial';

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = typeof input === 'string' ? input : input.toString();
        const method = init?.method ?? 'GET';
        if (method === 'GET' && url.includes('/transactions')) {
          const tx =
            phase === 'initial'
              ? row35k
              : phase === 'after-put'
                ? row60kFromTabB
                : row60kFromTabB;
          return jsonResponse({
            days: [
              {
                date: '2026-11-26',
                income: '0',
                expense: tx.amount,
                transactions: [tx],
              },
            ],
          });
        }
        if (method === 'PUT') {
          phase = 'after-put';
          return jsonResponse(row50k, 200);
        }
        if (method === 'POST' && url.endsWith('/undo')) {
          phase = 'after-undo';
          return jsonResponse(row35k, 200);
        }
        return jsonResponse({}, 200);
      }),
    );

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );

    const { result } = renderHook(
      () => ({
        list: useMonthTransactionsQuery(WS_ID, '2026-11', 'Asia/Ho_Chi_Minh'),
        replace: useReplaceTransactionMutation(WS_ID, 'Asia/Ho_Chi_Minh'),
        undo: useUndoTransactionMutation(WS_ID, 'Asia/Ho_Chi_Minh'),
      }),
      { wrapper },
    );

    await waitFor(() =>
      expect(result.current.list.data?.days[0]?.transactions[0]?.amount).toBe(
        35_000n,
      ),
    );

    // PUT saves 50k, then refetch GET returns 60k + split from tab B -> must win over 50k.
    await act(async () => {
      await result.current.replace.mutateAsync({
        transactionId: TX_1,
        input: {
          kind: 'expense',
          amount: 50_000n,
          walletId: CASH_ID,
          categoryId: CAT_COFFEE,
          occurredAt: '2026-11-26T08:15:00+07:00',
          title: 'Cà phê',
        },
      });
    });

    await waitFor(() =>
      expect(result.current.list.data?.days[0]?.transactions[0]?.amount).toBe(
        60_000n,
      ),
    );
    const resolvedAfterPut = resolveAuthoritativeTransaction(
      queryClient,
      WS_ID,
      result.current.list.data!.days[0]!.transactions[0]!,
    );
    expect(resolvedAfterPut.amount).toBe(60_000n);
    expect(resolvedAfterPut.split?.totalAmount).toBe(120_000n);

    // Undo returns 35k, then post-undo GET returns 60k + split -> must win over 35k.
    await act(async () => {
      await result.current.undo.mutateAsync(TX_1);
    });
    await waitFor(() =>
      expect(result.current.list.data?.days[0]?.transactions[0]?.amount).toBe(
        60_000n,
      ),
    );
    const resolvedAfterUndo = resolveAuthoritativeTransaction(
      queryClient,
      WS_ID,
      result.current.list.data!.days[0]!.transactions[0]!,
    );
    expect(resolvedAfterUndo.amount).toBe(60_000n);
    expect(resolvedAfterUndo.split?.totalAmount).toBe(120_000n);
  });

  it('scopes write ledger strictly by workspaceId so workspace A writes never replay into workspace B (R6-2)', async () => {
    const WS_A = WS_ID;
    const WS_B = '11111111-1111-4111-8111-111111111119';
    const TX_A = TX_1;
    const txA = {
      id: TX_A,
      kind: 'expense',
      amount: '50000',
      walletId: CASH_ID,
      toWalletId: null,
      categoryId: CAT_COFFEE,
      occurredAt: '2026-11-26T08:15:00+07:00',
      title: 'Chi tiêu của A',
      note: null,
      split: null,
      source: 'manual' as const,
    };

    let resolveGetB!: (res: Response) => void;
    let resolveLateGetA!: (res: Response) => void;
    let getACount = 0;

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = typeof input === 'string' ? input : input.toString();
        const method = init?.method ?? 'GET';
        if (method === 'GET' && url.includes(WS_B)) {
          return new Promise<Response>((resolve) => {
            resolveGetB = resolve;
          });
        }
        if (method === 'GET' && url.includes(WS_A)) {
          getACount += 1;
          if (getACount === 1) {
            return new Promise<Response>((resolve) => {
              resolveLateGetA = resolve;
            });
          }
          return jsonResponse({
            days: [
              {
                date: '2026-11-26',
                income: '0',
                expense: '50000',
                transactions: [txA],
              },
            ],
          });
        }
        if (method === 'PUT' && url.includes(WS_A)) {
          return jsonResponse(txA, 200);
        }
        return jsonResponse({}, 200);
      }),
    );

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );

    const { result } = renderHook(
      () => ({
        listA: useMonthTransactionsQuery(WS_A, '2026-11', 'Asia/Ho_Chi_Minh'),
        listB: useMonthTransactionsQuery(WS_B, '2026-11', 'Asia/Ho_Chi_Minh'),
        replaceA: useReplaceTransactionMutation(WS_A, 'Asia/Ho_Chi_Minh'),
      }),
      { wrapper },
    );

    await waitFor(() => {
      expect(resolveGetB).toBeDefined();
      expect(resolveLateGetA).toBeDefined();
    });

    // Acknowledge PUT on workspace A while workspace B GET is still pending.
    await act(async () => {
      await result.current.replaceA.mutateAsync({
        transactionId: TX_A,
        input: {
          kind: 'expense',
          amount: 50_000n,
          walletId: CASH_ID,
          categoryId: CAT_COFFEE,
          occurredAt: '2026-11-26T08:15:00+07:00',
          title: 'Chi tiêu của A',
        },
      });
    });

    // Resolve B's pre-write GET -> must remain empty, never replaying A's transaction.
    resolveGetB(jsonResponse({ days: [] }));
    await waitFor(() => expect(result.current.listB.data).toBeDefined());
    expect(result.current.listB.data?.days).toEqual([]);

    // Workspace A's own late pre-write GET still keeps A's acknowledged 50k.
    resolveLateGetA(
      jsonResponse({
        days: [
          {
            date: '2026-11-26',
            income: '0',
            expense: '35000',
            transactions: [{ ...txA, amount: '35000' }],
          },
        ],
      }),
    );
    await Promise.resolve();
    const cachedA = queryClient.getQueryData<{
      days: Array<{ transactions: Array<{ amount: bigint }> }>;
    }>(queryKeys.transactionsMonth('user-1', WS_A, '2026-11'));
    expect(cachedA?.days[0]?.transactions[0]?.amount).toBe(50_000n);
  });

  it('evicts stale sibling cached month copy when a cross-month GET observes the moved row after PUT or Undo (R7-1)', async () => {
    const oct35k = {
      id: TX_1,
      kind: 'expense',
      amount: '35000',
      walletId: CASH_ID,
      toWalletId: null,
      categoryId: CAT_COFFEE,
      occurredAt: '2026-10-15T08:15:00+07:00',
      title: 'Cà phê tháng 10',
      note: null,
      split: null,
      source: 'manual' as const,
    };
    const oct50k = { ...oct35k, amount: '50000' };
    const nov60kSplit = {
      ...oct35k,
      amount: '60000',
      occurredAt: '2026-11-02T09:00:00+07:00',
      split: { totalAmount: '120000', peopleCount: 2, myShare: '60000' },
    };

    let octGetCount = 0;
    let novGetCount = 0;
    let holdNovSecondGet = false;
    let resolveNovSecondGet: ((res: Response) => void) | null = null;

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = typeof input === 'string' ? input : input.toString();
        const method = init?.method ?? 'GET';
        if (method === 'GET' && url.includes('from=2026-10')) {
          octGetCount += 1;
          if (octGetCount === 1) {
            return jsonResponse({
              days: [
                {
                  date: '2026-10-15',
                  income: '0',
                  expense: '35000',
                  transactions: [oct35k],
                },
              ],
            });
          }
          if (octGetCount === 2) {
            return jsonResponse({
              days: [
                {
                  date: '2026-10-15',
                  income: '0',
                  expense: '50000',
                  transactions: [oct50k],
                },
              ],
            });
          }
          // Subsequent held/stale refetch in October while user returned
          return new Promise<Response>(() => {});
        }
        if (method === 'GET' && url.includes('from=2026-11')) {
          novGetCount += 1;
          if (holdNovSecondGet) {
            return new Promise<Response>((resolve) => {
              resolveNovSecondGet = resolve;
            });
          }
          return jsonResponse({
            days: [
              {
                date: '2026-11-02',
                income: '0',
                expense: '60000',
                transactions: [nov60kSplit],
              },
            ],
          });
        }
        if (method === 'PUT') {
          return jsonResponse(oct50k, 200);
        }
        if (method === 'POST' && url.endsWith('/undo')) {
          return jsonResponse(oct35k, 200);
        }
        return jsonResponse({}, 200);
      }),
    );

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );

    // 1. Load October, acknowledge PUT 50k.
    const { result, rerender } = renderHook(
      ({ monthKey }: { monthKey: string }) => ({
        list: useMonthTransactionsQuery(WS_ID, monthKey, 'Asia/Ho_Chi_Minh'),
        replace: useReplaceTransactionMutation(WS_ID, 'Asia/Ho_Chi_Minh'),
        undo: useUndoTransactionMutation(WS_ID, 'Asia/Ho_Chi_Minh'),
      }),
      { wrapper, initialProps: { monthKey: '2026-10' } },
    );

    await waitFor(() =>
      expect(result.current.list.data?.days[0]?.transactions[0]?.amount).toBe(
        35_000n,
      ),
    );

    await act(async () => {
      await result.current.replace.mutateAsync({
        transactionId: TX_1,
        input: {
          kind: 'expense',
          amount: 50_000n,
          walletId: CASH_ID,
          categoryId: CAT_COFFEE,
          occurredAt: '2026-10-15T08:15:00+07:00',
          title: 'Cà phê tháng 10',
        },
      });
    });

    // 2. Switch to November -> November GET observes TX_1 moved to Nov at 60k + split.
    rerender({ monthKey: '2026-11' });
    await waitFor(() =>
      expect(result.current.list.data?.days[0]?.transactions[0]?.amount).toBe(
        60_000n,
      ),
    );
    expect(novGetCount).toBe(1);

    // Sibling October cache must have TX_1 evicted immediately!
    const octAfterNovGet = queryClient.getQueryData<{
      days: Array<{ transactions: Array<{ id: string }> }>;
    }>(queryKeys.transactionsMonth('user-1', WS_ID, '2026-10'));
    expect(octAfterNovGet?.days).toEqual([]);

    // 3. Also verify Undo override followed by cross-month GET evicts stale sibling cache.
    holdNovSecondGet = true;
    await act(async () => {
      await result.current.undo.mutateAsync(TX_1);
    });
    // Undo patched TX_1 back into October cache (35k, Oct 15).
    const octAfterUndo = queryClient.getQueryData<{
      days: Array<{ transactions: Array<{ amount: bigint }> }>;
    }>(queryKeys.transactionsMonth('user-1', WS_ID, '2026-10'));
    expect(octAfterUndo?.days[0]?.transactions[0]?.amount).toBe(35_000n);

    // Release November GET after Undo -> observes nov60kSplit again -> evicts October's Undo copy!
    await waitFor(() => expect(resolveNovSecondGet).toBeTruthy());
    resolveNovSecondGet!(
      jsonResponse({
        days: [
          {
            date: '2026-11-02',
            income: '0',
            expense: '60000',
            transactions: [nov60kSplit],
          },
        ],
      }),
    );
    await waitFor(() => expect(novGetCount).toBeGreaterThanOrEqual(2));

    const octAfterSecondNovGet = queryClient.getQueryData<{
      days: Array<{ transactions: Array<{ id: string }> }>;
    }>(queryKeys.transactionsMonth('user-1', WS_ID, '2026-10'));
    expect(octAfterSecondNovGet?.days).toEqual([]);
  });

  it('suppresses late Undo acknowledgment against both a later DELETE and a later PUT (R7-3)', async () => {
    const row35k = {
      id: TX_1,
      kind: 'expense',
      amount: '35000',
      walletId: CASH_ID,
      toWalletId: null,
      categoryId: CAT_COFFEE,
      occurredAt: '2026-11-26T08:15:00+07:00',
      title: 'Cà phê',
      note: null,
      split: null,
      source: 'manual' as const,
    };
    const parsed35k = {
      ...row35k,
      kind: 'expense' as const,
      amount: 35_000n,
      split: null,
    };
    const row60k = { ...row35k, amount: '60000', title: 'Cà phê mới' };

    let deletedOnServer = false;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
        const method = init?.method ?? 'GET';
        if (method === 'GET') {
          return jsonResponse({
            days: deletedOnServer
              ? []
              : [
                  {
                    date: '2026-11-26',
                    income: '0',
                    expense: '35000',
                    transactions: [row35k],
                  },
                ],
          });
        }
        if (method === 'DELETE') {
          deletedOnServer = true;
          return new Response(null, { status: 204 });
        }
        if (method === 'PUT') return jsonResponse(row60k, 200);
        return jsonResponse(row35k, 200);
      }),
    );

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );

    const { result } = renderHook(
      () => ({
        list: useMonthTransactionsQuery(WS_ID, '2026-11', 'Asia/Ho_Chi_Minh'),
        del: useSoftDeleteTransactionMutation(WS_ID),
        replace: useReplaceTransactionMutation(WS_ID, 'Asia/Ho_Chi_Minh'),
      }),
      { wrapper },
    );

    await waitFor(() =>
      expect(result.current.list.data?.days[0]?.transactions[0]?.id).toBe(TX_1),
    );

    // Capture startSeq=0 BEFORE newer DELETE, then perform newer DELETE -> late Undo ack must be suppressed.
    await act(async () => {
      await result.current.del.mutateAsync(TX_1);
    });
    await waitFor(() => expect(result.current.list.data?.days).toEqual([]));

    const lateAfterDelete = applyUndoAcknowledgment(
      queryClient,
      'user-1',
      WS_ID,
      parsed35k,
      0,
      'Asia/Ho_Chi_Minh',
    );
    expect(lateAfterDelete.superseded).toBe(true);
    expect(
      queryClient.getQueryData<{ days: unknown[] }>(
        queryKeys.transactionsMonth('user-1', WS_ID, '2026-11'),
      )?.days,
    ).toEqual([]);

    // Now test against a newer PUT (60k) on TX_2 -> late Undo ack from startSeq=0 must NOT replace 60k.
    const TX_2 = '11111111-1111-4111-8111-111111111118';
    const row2_60k = {
      ...row35k,
      id: TX_2,
      amount: '60000',
      title: 'Bún bò mới',
    };
    const parsed2_35k = {
      ...parsed35k,
      id: TX_2,
      title: 'Bún bò cũ',
    };

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const method = init?.method ?? 'GET';
        if (method === 'GET') {
          return jsonResponse({
            days: [
              {
                date: '2026-11-26',
                income: '0',
                expense: '60000',
                transactions: [row2_60k],
              },
            ],
          });
        }
        if (method === 'PUT') return jsonResponse(row2_60k, 200);
        return jsonResponse({}, 200);
      }),
    );

    await act(async () => {
      await result.current.replace.mutateAsync({
        transactionId: TX_2,
        input: {
          kind: 'expense',
          amount: 60_000n,
          walletId: CASH_ID,
          categoryId: CAT_COFFEE,
          occurredAt: '2026-11-26T08:15:00+07:00',
          title: 'Bún bò mới',
        },
      });
    });

    const lateAfterPut = applyUndoAcknowledgment(
      queryClient,
      'user-1',
      WS_ID,
      parsed2_35k,
      0,
      'Asia/Ho_Chi_Minh',
    );
    expect(lateAfterPut.superseded).toBe(true);
    const cached2 = queryClient.getQueryData<{
      days: Array<{
        transactions: Array<{
          id: string;
          amount: bigint;
          title: string | null;
        }>;
      }>;
    }>(queryKeys.transactionsMonth('user-1', WS_ID, '2026-11'));
    const tx2Cached = cached2?.days
      .flatMap((d) => d.transactions)
      .find((t) => t.id === TX_2);
    expect(tx2Cached?.amount).toBe(60_000n);
    expect(tx2Cached?.title).toBe('Bún bò mới');
  });

  it('marks today row superseded on fresh S01 absence without deleting cached month and locks row during in-flight Undo (R9-1, R9-2)', async () => {
    const today = getTodayIsoDate('Asia/Ho_Chi_Minh');
    const monthKey = today.slice(0, 7);
    const row35kToday = {
      id: TX_1,
      kind: 'expense',
      amount: '35000',
      walletId: CASH_ID,
      toWalletId: null,
      categoryId: CAT_COFFEE,
      occurredAt: `${today}T08:15:00+07:00`,
      title: 'Cà phê hôm nay',
      note: null,
      split: null,
      source: 'manual' as const,
    };
    const parsed35kToday = {
      ...row35kToday,
      kind: 'expense' as const,
      amount: 35_000n,
      split: null,
    };

    let overviewEmpty = false;
    let resolveUndo!: (res: Response) => void;
    let putCount = 0;

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = typeof input === 'string' ? input : input.toString();
        const method = init?.method ?? 'GET';
        if (method === 'GET' && url.includes('/transactions')) {
          return jsonResponse({
            days: [
              {
                date: today,
                income: '0',
                expense: '35000',
                transactions: [row35kToday],
              },
            ],
          });
        }
        if (method === 'GET' && url.includes('/overview')) {
          return jsonResponse({
            totalAssets: '500000',
            monthIncome: '0',
            monthExpense: overviewEmpty ? '0' : '35000',
            todayTransactions: overviewEmpty ? [] : [row35kToday],
          });
        }
        if (method === 'POST' && url.endsWith('/undo')) {
          return new Promise<Response>((resolve) => {
            resolveUndo = resolve;
          });
        }
        if (method === 'PUT') {
          putCount += 1;
          return jsonResponse(row35kToday, 200);
        }
        return jsonResponse({}, 200);
      }),
    );

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );

    const { result } = renderHook(
      () => ({
        list: useMonthTransactionsQuery(WS_ID, monthKey, 'Asia/Ho_Chi_Minh'),
        overview: useOverviewQuery(WS_ID, 'Asia/Ho_Chi_Minh'),
        replace: useReplaceTransactionMutation(WS_ID, 'Asia/Ho_Chi_Minh'),
        del: useSoftDeleteTransactionMutation(WS_ID),
        undo: useUndoTransactionMutation(WS_ID, 'Asia/Ho_Chi_Minh'),
      }),
      { wrapper },
    );

    await waitFor(() => {
      expect(result.current.list.data?.days[0]?.transactions[0]?.id).toBe(TX_1);
      expect(result.current.overview.data?.todayTransactions).toHaveLength(1);
    });

    // Fresh S01 overview sees TX_1 absent from today (moved to yesterday or deleted externally).
    overviewEmpty = true;
    await act(async () => {
      await queryClient.refetchQueries({
        queryKey: queryKeys.overview('user-1', WS_ID),
      });
    });

    // Cached month row is kept (not proof of deletion), yet open draft snapshot is superseded before PUT!
    expect(result.current.list.data?.days[0]?.transactions[0]?.id).toBe(TX_1);
    expect(isRowSnapshotSuperseded(queryClient, WS_ID, parsed35kToday)).toBe(
      true,
    );
    await expect(
      result.current.replace.mutateAsync({
        transactionId: TX_1,
        input: {
          kind: 'expense',
          amount: 35_000n,
          walletId: CASH_ID,
          categoryId: CAT_COFFEE,
          occurredAt: `${today}T08:15:00+07:00`,
          title: 'Đổi tên trên bản nháp mở',
        },
        expectedSnapshot: parsed35kToday,
      }),
    ).rejects.toThrow();
    expect(putCount).toBe(0);

    // Also verify Undo participates in same-row in-flight locks against concurrent DELETE/PUT.
    let undoPromise!: Promise<unknown>;
    act(() => {
      undoPromise = result.current.undo.mutateAsync(TX_1);
    });
    await waitFor(() => expect(resolveUndo).toBeDefined());
    expect(isRowUndoPending(queryClient, WS_ID, TX_1)).toBe(true);
    expect(isRowBusy(queryClient, WS_ID, TX_1)).toBe(true);
    await expect(result.current.del.mutateAsync(TX_1)).rejects.toThrow(
      'Giao dịch đang được cập nhật, vui lòng đợi.',
    );
    await expect(
      result.current.replace.mutateAsync({
        transactionId: TX_1,
        input: {
          kind: 'expense',
          amount: 35_000n,
          walletId: CASH_ID,
          categoryId: CAT_COFFEE,
          occurredAt: `${today}T08:15:00+07:00`,
          title: 'Cà phê',
        },
      }),
    ).rejects.toThrow('Giao dịch đang được xử lý, vui lòng đợi.');
    // The same refusal, worded in the language in effect (ADR-090).
    keepLanguageInEffect('en');
    try {
      await expect(result.current.del.mutateAsync(TX_1)).rejects.toThrow(
        'This transaction is being updated. Please wait.',
      );
    } finally {
      keepLanguageInEffect('vi');
    }

    resolveUndo(jsonResponse(row35kToday, 200));
    await act(async () => {
      await undoPromise;
    });
    expect(isRowUndoPending(queryClient, WS_ID, TX_1)).toBe(false);
  });

  it('prevents held Undo and DELETE acknowledgments from overwriting a newer conflicting accepted read until reconciled (R10-2)', async () => {
    const row35k = {
      id: TX_1,
      kind: 'expense',
      amount: '35000',
      walletId: CASH_ID,
      toWalletId: null,
      categoryId: CAT_COFFEE,
      occurredAt: '2026-11-26T08:15:00+07:00',
      title: 'Cà phê sáng',
      note: null,
      split: null,
      source: 'manual' as const,
    };
    const row60k = { ...row35k, amount: '60000' };
    const parsed60k = {
      ...row60k,
      kind: 'expense' as const,
      amount: 60_000n,
      split: null,
    };

    let serverRows = [row35k];
    let resolveUndo!: (res: Response) => void;
    let resolveDelete!: (res: Response) => void;
    let holdPostAckGet = false;
    let resolvePostAckGet!: (res: Response) => void;
    let putCount = 0;

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = typeof input === 'string' ? input : input.toString();
        const method = init?.method ?? 'GET';
        if (method === 'GET' && url.includes('/transactions')) {
          if (holdPostAckGet) {
            return new Promise<Response>((resolve) => {
              resolvePostAckGet = resolve;
            });
          }
          return jsonResponse({
            days:
              serverRows.length === 0
                ? []
                : [
                    {
                      date: '2026-11-26',
                      income: '0',
                      expense: serverRows[0]!.amount,
                      transactions: serverRows,
                    },
                  ],
          });
        }
        if (method === 'DELETE') {
          return new Promise<Response>((resolve) => {
            resolveDelete = resolve;
          });
        }
        if (method === 'POST' && url.endsWith('/undo')) {
          return new Promise<Response>((resolve) => {
            resolveUndo = resolve;
          });
        }
        if (method === 'PUT') {
          putCount += 1;
          return jsonResponse(row60k, 200);
        }
        return jsonResponse({}, 200);
      }),
    );

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );

    const { result } = renderHook(
      () => ({
        list: useMonthTransactionsQuery(WS_ID, '2026-11', 'Asia/Ho_Chi_Minh'),
        del: useSoftDeleteTransactionMutation(WS_ID),
        undo: useUndoTransactionMutation(WS_ID, 'Asia/Ho_Chi_Minh'),
        replace: useReplaceTransactionMutation(WS_ID, 'Asia/Ho_Chi_Minh'),
      }),
      { wrapper },
    );

    await waitFor(() =>
      expect(result.current.list.data?.days[0]?.transactions[0]?.amount).toBe(
        35_000n,
      ),
    );

    // Part 1: Held DELETE while post-dispatch GET observes TX_1 restored/updated to 60k -> DELETE must NOT hide TX_1!
    let delPromise!: Promise<{
      superseded: boolean;
      undoAllowed: boolean;
      rowEpoch: number;
    }>;
    act(() => {
      delPromise = result.current.del.mutateAsync(TX_1);
    });
    await waitFor(() => expect(resolveDelete).toBeDefined());

    serverRows = [row60k];
    await act(async () => {
      await queryClient.refetchQueries({
        queryKey: queryKeys.transactionsMonth('user-1', WS_ID, '2026-11'),
      });
    });
    await waitFor(() =>
      expect(result.current.list.data?.days[0]?.transactions[0]?.amount).toBe(
        60_000n,
      ),
    );

    holdPostAckGet = true;
    resolveDelete(new Response(null, { status: 204 }));
    const delResult = await act(async () => delPromise);
    expect(delResult.superseded).toBe(true);
    expect(delResult.undoAllowed).toBe(true);
    expect(result.current.list.data?.days[0]?.transactions[0]?.amount).toBe(
      60_000n,
    );

    // Write is blocked until reconciliation GET settles.
    await expect(
      result.current.replace.mutateAsync({
        transactionId: TX_1,
        input: {
          kind: 'expense',
          amount: 60_000n,
          walletId: CASH_ID,
          categoryId: CAT_COFFEE,
          occurredAt: '2026-11-26T08:15:00+07:00',
          title: 'Không được ghi khi chưa đồng bộ',
        },
        expectedSnapshot: parsed60k,
      }),
    ).rejects.toThrow();
    expect(putCount).toBe(0);

    // Reconcile post-conflict GET with 60k still present (genuinely newer restore on server) ->
    // invalidates old delete's Undo epoch and unblocks writes!
    holdPostAckGet = false;
    resolvePostAckGet(
      jsonResponse({
        days: [
          {
            date: '2026-11-26',
            income: '0',
            expense: '60000',
            transactions: [row60k],
          },
        ],
      }),
    );
    await waitFor(() =>
      expect(isRowSnapshotSuperseded(queryClient, WS_ID, parsed60k)).toBe(
        false,
      ),
    );
    const staleUndoFromReconciledDelete = await act(async () =>
      result.current.undo.mutateAsync({
        transactionId: TX_1,
        expectedRowEpoch: delResult.rowEpoch,
      }),
    );
    expect(staleUndoFromReconciledDelete.superseded).toBe(true);
    expect(staleUndoFromReconciledDelete.dispatched).toBe(false);

    // Part 2: Held Undo (35k) while GET observes 60k -> Undo must NOT overwrite 60k with 35k!
    let undoPromise!: Promise<{ superseded: boolean }>;
    act(() => {
      undoPromise = result.current.undo.mutateAsync(TX_1);
    });
    await waitFor(() => expect(resolveUndo).toBeDefined());

    serverRows = [row60k];
    const row60kEdited = { ...row60k, title: 'Cà phê đã sửa ngoài' };
    serverRows = [row60kEdited];
    await act(async () => {
      await queryClient.refetchQueries({
        queryKey: queryKeys.transactionsMonth('user-1', WS_ID, '2026-11'),
      });
    });
    // The hook renders after the read settles, as in Part 1.
    await waitFor(() =>
      expect(result.current.list.data?.days[0]?.transactions[0]?.title).toBe(
        'Cà phê đã sửa ngoài',
      ),
    );

    holdPostAckGet = true;
    resolveUndo(jsonResponse(row35k, 200));
    const undoResult = await act(async () => undoPromise);
    expect(undoResult.superseded).toBe(true);
    expect(result.current.list.data?.days[0]?.transactions[0]?.amount).toBe(
      60_000n,
    );
    expect(result.current.list.data?.days[0]?.transactions[0]?.title).toBe(
      'Cà phê đã sửa ngoài',
    );
    expect(isRowSnapshotSuperseded(queryClient, WS_ID, parsed60k)).toBe(true);
  });

  it('does not let empty month or overview reconciliation GET during in-flight Undo suppress Undo restoration (R12-1)', async () => {
    const today = getTodayIsoDate('Asia/Ho_Chi_Minh');
    const monthKey = today.slice(0, 7);
    const row35k = {
      id: TX_1,
      kind: 'expense',
      amount: '35000',
      walletId: CASH_ID,
      toWalletId: null,
      categoryId: CAT_COFFEE,
      occurredAt: `${today}T08:15:00+07:00`,
      title: 'Cà phê sáng',
      note: null,
      split: null,
      source: 'manual' as const,
    };
    const row60kEdited = {
      ...row35k,
      amount: '60000',
      title: 'Cà phê đã sửa',
      split: { totalAmount: '120000', peopleCount: 2, myShare: '60000' },
    };

    for (const source of ['month', 'overview'] as const) {
      let monthPhase: 'initial' | 'edited' | 'hold' = 'initial';
      let overviewPhase: 'initial' | 'edited' | 'hold' = 'initial';
      let resolveHeldMonthGet: ((res: Response) => void) | null = null;
      let resolveHeldOverviewGet: ((res: Response) => void) | null = null;
      let resolveDelete!: (res: Response) => void;
      let resolveUndo!: (res: Response) => void;

      vi.stubGlobal(
        'fetch',
        vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
          const url = typeof input === 'string' ? input : input.toString();
          const method = init?.method ?? 'GET';
          if (method === 'GET' && url.includes('/transactions')) {
            if (monthPhase === 'hold') {
              return new Promise<Response>((resolve) => {
                resolveHeldMonthGet = resolve;
              });
            }
            const tx = monthPhase === 'initial' ? row35k : row60kEdited;
            return jsonResponse({
              days: [
                {
                  date: today,
                  income: '0',
                  expense: tx.amount,
                  transactions: [tx],
                },
              ],
            });
          }
          if (method === 'GET' && url.includes('/overview')) {
            if (overviewPhase === 'hold') {
              return new Promise<Response>((resolve) => {
                resolveHeldOverviewGet = resolve;
              });
            }
            const tx = overviewPhase === 'initial' ? row35k : row60kEdited;
            return jsonResponse({
              totalAssets: '500000',
              monthIncome: '0',
              monthExpense: tx.amount,
              todayTransactions: [tx],
            });
          }
          if (method === 'DELETE') {
            return new Promise<Response>((resolve) => {
              resolveDelete = resolve;
            });
          }
          if (method === 'POST' && url.endsWith('/undo')) {
            return new Promise<Response>((resolve) => {
              resolveUndo = resolve;
            });
          }
          return jsonResponse({}, 200);
        }),
      );

      const queryClient = new QueryClient({
        defaultOptions: { queries: { retry: false } },
      });
      const wrapper = ({ children }: { children: React.ReactNode }) => (
        <QueryClientProvider client={queryClient}>
          {children}
        </QueryClientProvider>
      );

      const { result, unmount } = renderHook(
        () => ({
          list: useMonthTransactionsQuery(WS_ID, monthKey, 'Asia/Ho_Chi_Minh'),
          overview: useOverviewQuery(WS_ID, 'Asia/Ho_Chi_Minh'),
          del: useSoftDeleteTransactionMutation(WS_ID),
          undo: useUndoTransactionMutation(WS_ID, 'Asia/Ho_Chi_Minh'),
        }),
        { wrapper },
      );

      await waitFor(() => {
        expect(result.current.list.data?.days[0]?.transactions[0]?.amount).toBe(
          35_000n,
        );
        expect(result.current.overview.data?.todayTransactions).toHaveLength(1);
      });

      // Start DELETE (held), then observe intervening 60k edit via the selected read source.
      let delPromise!: Promise<{
        superseded: boolean;
        undoAllowed: boolean;
        rowEpoch: number;
      }>;
      act(() => {
        delPromise = result.current.del.mutateAsync(TX_1);
      });
      await waitFor(() => expect(resolveDelete).toBeDefined());

      if (source === 'month') {
        monthPhase = 'edited';
        await act(async () => {
          await queryClient.refetchQueries({
            queryKey: queryKeys.transactionsMonth('user-1', WS_ID, monthKey),
          });
        });
      } else {
        overviewPhase = 'edited';
        await act(async () => {
          await queryClient.refetchQueries({
            queryKey: queryKeys.overview('user-1', WS_ID),
          });
        });
      }

      // Commit DELETE 204 while post-DELETE reconciliation GETs are held.
      monthPhase = 'hold';
      overviewPhase = 'hold';
      resolveDelete(new Response(null, { status: 204 }));
      const delResult = await act(async () => delPromise);
      expect(delResult.undoAllowed).toBe(true);

      // Start Undo while reconciliation GET is still pending.
      let undoPromise!: Promise<{
        superseded: boolean;
        transaction: { amount: bigint; title: string | null } | null;
      }>;
      act(() => {
        undoPromise = result.current.undo.mutateAsync({
          transactionId: TX_1,
          expectedRowEpoch: delResult.rowEpoch,
        });
      });
      await waitFor(() => expect(resolveUndo).toBeDefined());

      // Resolve the empty reconciliation GET AFTER Undo dispatch and BEFORE Undo 200 arrives,
      // while holding the next post-Undo refresh!
      if (source === 'month') {
        await waitFor(() => expect(resolveHeldMonthGet).toBeTruthy());
        const firstHeld = resolveHeldMonthGet!;
        resolveHeldMonthGet = null;
        firstHeld(jsonResponse({ days: [] }));
        await Promise.resolve();
      } else {
        await waitFor(() => expect(resolveHeldOverviewGet).toBeTruthy());
        const firstHeld = resolveHeldOverviewGet!;
        resolveHeldOverviewGet = null;
        firstHeld(
          jsonResponse({
            totalAssets: '500000',
            monthIncome: '0',
            monthExpense: '0',
            todayTransactions: [],
          }),
        );
        await Promise.resolve();
      }

      // Resolve Undo 200 -> must NOT be suppressed; edited 60k row + split is restored immediately!
      resolveUndo(jsonResponse(row60kEdited, 200));
      const undoResult = await act(async () => undoPromise);
      expect(undoResult.superseded).toBe(false);
      expect(undoResult.transaction?.amount).toBe(60_000n);
      expect(undoResult.transaction?.title).toBe('Cà phê đã sửa');
      await waitFor(() =>
        expect(result.current.list.data?.days[0]?.transactions[0]?.amount).toBe(
          60_000n,
        ),
      );
      expect(result.current.list.data?.days[0]?.transactions[0]?.title).toBe(
        'Cà phê đã sửa',
      );
      expect(
        result.current.list.data?.days[0]?.transactions[0]?.split?.totalAmount,
      ).toBe(120_000n);
      unmount();
    }
  });
});

describe('the pending list after a write (R1-1)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('is read again when a read that began before the write answers late', async () => {
    const PARSE_ID = '55555555-5555-4555-8555-555555555555';
    const item = {
      parseId: PARSE_ID,
      index: 1,
      option: null,
      kind: 'expense',
      amount: '5000',
      title: 'trà',
      categoryId: null,
      walletId: null,
      occurredAt: '2026-11-28',
      split: null,
      text: 'trà 5k',
      parsed: {
        kind: 'expense',
        amount: '5000',
        merchant: 'trà',
        categoryId: null,
        walletId: CASH_ID,
        occurredAt: '2026-11-28',
        split: null,
        confidence: 0,
        question: null,
      },
      createdAt: '2026-11-28T03:00:00.000Z',
    };
    let releaseStale: (response: Response) => void = () => {};
    let reads = 0;
    const fetchMock = vi.fn(async (url: string) => {
      if (url.endsWith('/quick-add/parses/pending')) {
        reads += 1;
        // The first read began before the write and answers after it.
        return reads === 1
          ? new Promise<Response>((resolve) => (releaseStale = resolve))
          : jsonResponse({ items: [] });
      }
      if (url.includes('/pending/')) return new Response(null, { status: 204 });
      return jsonResponse({});
    });
    vi.stubGlobal('fetch', fetchMock);
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const { result } = renderHook(
      () => ({
        list: usePendingItemsQuery(WS_ID),
        discard: useDiscardPendingItemMutation(WS_ID),
      }),
      {
        wrapper: ({ children }) => (
          <QueryClientProvider client={client}>{children}</QueryClientProvider>
        ),
      },
    );
    await waitFor(() => expect(reads).toBe(1));

    await act(async () => {
      await result.current.discard.mutateAsync({ parseId: PARSE_ID, index: 1 });
    });
    await act(async () => releaseStale(jsonResponse({ items: [item] })));

    await waitFor(() => expect(reads).toBe(2));
    await waitFor(() => expect(result.current.list.data).toEqual([]));
  });
});

describe('what is read again after a write (5d R1-1)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('reads S01 beside the rows again without any write waiting for it', async () => {
    const created = {
      id: TX_1,
      kind: 'expense',
      amount: '35000',
      walletId: CASH_ID,
      toWalletId: null,
      categoryId: CAT_COFFEE,
      occurredAt: '2026-11-26T08:15:00+07:00',
      title: 'Cà phê sáng',
      note: null,
      split: null,
      source: 'manual',
    };
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => jsonResponse(created, 201)),
    );
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const sent: { queryKey: readonly unknown[]; exact?: boolean }[] = [];
    const besides = [
      queryKeys.overviewInsights('user-1', WS_ID),
      queryKeys.overviewRecent('user-1', WS_ID),
      budgetQueryKey(WS_ID),
      goalsQueryKey('user-1', WS_ID),
    ].map((key) => JSON.stringify(key));
    vi.spyOn(client, 'invalidateQueries').mockImplementation((filters) => {
      sent.push({
        queryKey: filters!.queryKey!,
        exact: filters!.exact,
      });
      // A read of what sits beside the rows never answers in this test.
      return besides.includes(JSON.stringify(filters!.queryKey))
        ? new Promise<void>(() => {})
        : Promise.resolve();
    });
    const { result } = renderHook(() => useCreateTransactionMutation(WS_ID), {
      wrapper: ({ children }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    });

    await act(async () => {
      await result.current.mutateAsync({
        kind: 'expense',
        amount: 35_000n,
        walletId: CASH_ID,
        categoryId: CAT_COFFEE,
        occurredAt: '2026-11-26T08:15:00+07:00',
      });
    });

    const keys = sent.map(({ queryKey }) => JSON.stringify(queryKey));
    for (const key of besides) expect(keys).toContain(key);
    // The figures of S01 are the only part of its key that is read exactly.
    expect(
      sent.find(
        ({ queryKey }) =>
          JSON.stringify(queryKey) ===
          JSON.stringify(queryKeys.overview('user-1', WS_ID)),
      )?.exact,
    ).toBe(true);
    expect(keys).toContain(
      JSON.stringify(queryKeys.transactionsRoot('user-1', WS_ID)),
    );
    expect(keys).toContain(JSON.stringify(queryKeys.wallets('user-1', WS_ID)));
  });
});
