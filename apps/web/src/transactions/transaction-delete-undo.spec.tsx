import { QueryClient } from '@tanstack/react-query';
import { createMemoryHistory } from '@tanstack/react-router';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../app.js';
import { createAppRouter } from '../routes.js';

const useSessionMock = vi.fn();

vi.mock('../lib/auth-client.js', () => ({
  authClient: {
    useSession: () => useSessionMock(),
    signUp: { email: vi.fn() },
    signIn: { email: vi.fn() },
    signOut: vi.fn(),
    sendVerificationEmail: vi.fn(),
  },
}));

const WS_ID = '11111111-1111-4111-8111-111111111111';
const CASH_ID = '22222222-2222-4222-8222-222222222222';
const CAT_COFFEE = '33333333-3333-4333-8333-333333333331';
const TX_1 = '44444444-4444-4444-8444-444444444441';
const TX_2 = '44444444-4444-4444-8444-444444444442';

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function makeFixtures() {
  const item1 = {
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
  const item2 = {
    id: TX_2,
    kind: 'expense',
    amount: '50000',
    walletId: CASH_ID,
    toWalletId: null,
    categoryId: CAT_COFFEE,
    occurredAt: '2026-11-26T12:00:00+07:00',
    title: 'Bún bò',
    note: null,
    split: null,
    source: 'manual',
  };
  return { item1, item2 };
}

describe('S03 immediate soft-delete and 8s Hoàn tác toast', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date('2026-11-26T12:00:00Z'));
    useSessionMock.mockReturnValue({
      data: { user: { id: 'u1', name: 'Minh Anh', email: 'anh@example.com' } },
      isPending: false,
      isRefetching: false,
      error: null,
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('soft-deletes immediately, hides the row, and restores it when Hoàn tác is clicked', async () => {
    const { item1, item2 } = makeFixtures();
    let active = [item1, item2];

    const fetchMock = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = typeof input === 'string' ? input : input.toString();
        const method = init?.method ?? 'GET';

        if (url === '/api/workspaces') {
          return jsonResponse({
            workspaces: [
              {
                id: WS_ID,
                name: 'Cá nhân',
                currency: 'VND',
                timezone: 'Asia/Ho_Chi_Minh',
                monthStartDay: 1,
                role: 'owner',
              },
            ],
          });
        }
        if (url === `/api/workspaces/${WS_ID}/wallets`) {
          return jsonResponse({
            wallets: [
              {
                id: CASH_ID,
                type: 'cash',
                name: 'Tiền mặt',
                openingBalance: '0',
                creditLimit: null,
                balance: '0',
              },
            ],
          });
        }
        if (url === `/api/workspaces/${WS_ID}/categories`) {
          return jsonResponse({
            categories: [
              {
                id: CAT_COFFEE,
                parentId: null,
                name: 'Cà phê',
                kind: 'expense',
                icon: 'coffee',
                colorToken: 'blue',
              },
            ],
          });
        }
        if (
          method === 'GET' &&
          url.startsWith(`/api/workspaces/${WS_ID}/transactions`)
        ) {
          return jsonResponse({
            days: active.length
              ? [
                  {
                    date: '2026-11-26',
                    income: '0',
                    expense: active
                      .reduce((s, t) => s + BigInt(t.amount), 0n)
                      .toString(),
                    transactions: active,
                  },
                ]
              : [],
          });
        }
        if (
          method === 'DELETE' &&
          url === `/api/workspaces/${WS_ID}/transactions/${TX_1}`
        ) {
          active = active.filter((t) => t.id !== TX_1);
          return new Response(null, { status: 204 });
        }
        if (
          method === 'POST' &&
          url === `/api/workspaces/${WS_ID}/transactions/${TX_1}/undo`
        ) {
          active = [item1, ...active];
          return jsonResponse(item1, 200);
        }
        return jsonResponse({ code: 'NOT_FOUND', message: 'Not found' }, 404);
      },
    );
    vi.stubGlobal('fetch', fetchMock);

    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const router = createAppRouter(
      createMemoryHistory({ initialEntries: ['/transactions'] }),
    );
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(<App router={router} queryClient={queryClient} />);
    await screen.findByText('Cà phê sáng');

    await user.click(screen.getByText('Cà phê sáng'));
    await user.click(
      await screen.findByRole('button', { name: 'Xóa giao dịch' }),
    );

    await waitFor(() => {
      expect(screen.queryByText('Cà phê sáng')).toBeNull();
    });
    const undoButton = await screen.findByRole('button', { name: 'Hoàn tác' });

    await user.click(undoButton);

    expect(await screen.findByText('Cà phê sáng')).toBeTruthy();
    expect(
      fetchMock.mock.calls.some(
        ([url, init]) =>
          url === `/api/workspaces/${WS_ID}/transactions/${TX_1}/undo` &&
          init?.method === 'POST',
      ),
    ).toBe(true);
  });

  it('keeps the transaction deleted after 8 seconds without clicking Hoàn tác and shows Thử lại on error', async () => {
    const { item1, item2 } = makeFixtures();
    let active = [item1, item2];
    let failDelete = true;

    const fetchMock = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = typeof input === 'string' ? input : input.toString();
        const method = init?.method ?? 'GET';

        if (url === '/api/workspaces') {
          return jsonResponse({
            workspaces: [
              {
                id: WS_ID,
                name: 'Cá nhân',
                currency: 'VND',
                timezone: 'Asia/Ho_Chi_Minh',
                monthStartDay: 1,
                role: 'owner',
              },
            ],
          });
        }
        if (url === `/api/workspaces/${WS_ID}/wallets`) {
          return jsonResponse({
            wallets: [
              {
                id: CASH_ID,
                type: 'cash',
                name: 'Tiền mặt',
                openingBalance: '0',
                creditLimit: null,
                balance: '0',
              },
            ],
          });
        }
        if (url === `/api/workspaces/${WS_ID}/categories`) {
          return jsonResponse({
            categories: [
              {
                id: CAT_COFFEE,
                parentId: null,
                name: 'Cà phê',
                kind: 'expense',
                icon: 'coffee',
                colorToken: 'blue',
              },
            ],
          });
        }
        if (
          method === 'GET' &&
          url.startsWith(`/api/workspaces/${WS_ID}/transactions`)
        ) {
          return jsonResponse({
            days: [
              {
                date: '2026-11-26',
                income: '0',
                expense: active
                  .reduce((s, t) => s + BigInt(t.amount), 0n)
                  .toString(),
                transactions: active,
              },
            ],
          });
        }
        if (
          method === 'DELETE' &&
          url === `/api/workspaces/${WS_ID}/transactions/${TX_1}`
        ) {
          if (failDelete) {
            failDelete = false;
            return jsonResponse(
              { code: 'INTERNAL_ERROR', message: 'boom' },
              500,
            );
          }
          active = active.filter((t) => t.id !== TX_1);
          return new Response(null, { status: 204 });
        }
        return jsonResponse({ code: 'NOT_FOUND', message: 'Not found' }, 404);
      },
    );
    vi.stubGlobal('fetch', fetchMock);

    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const router = createAppRouter(
      createMemoryHistory({ initialEntries: ['/transactions'] }),
    );
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(<App router={router} queryClient={queryClient} />);
    await screen.findByText('Cà phê sáng');

    await user.click(screen.getByText('Cà phê sáng'));
    await user.click(
      await screen.findByRole('button', { name: 'Xóa giao dịch' }),
    );

    // First delete fails -> error toast with Thử lại.
    const retryBtn = await screen.findByRole('button', { name: 'Thử lại' });
    await user.click(retryBtn);

    await waitFor(() => {
      expect(screen.queryByText('Cà phê sáng')).toBeNull();
    });
    await screen.findByRole('button', { name: 'Hoàn tác' });

    // Let 8s expire without clicking Hoàn tác.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(8500);
    });

    expect(screen.queryByRole('button', { name: 'Hoàn tác' })).toBeNull();
    expect(screen.queryByText('Cà phê sáng')).toBeNull();
    expect(
      fetchMock.mock.calls.some(([url]) => String(url).endsWith('/undo')),
    ).toBe(false);
  });

  it('shows Hoàn tác immediately after 204 even while wallet/overview refreshes stall, and preserves newer route on navigation', async () => {
    const { item1, item2 } = makeFixtures();
    let active = [item1, item2];
    let walletRefreshCount = 0;

    const fetchMock = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = typeof input === 'string' ? input : input.toString();
        const method = init?.method ?? 'GET';

        if (url === '/api/workspaces') {
          return jsonResponse({
            workspaces: [
              {
                id: WS_ID,
                name: 'Cá nhân',
                currency: 'VND',
                timezone: 'Asia/Ho_Chi_Minh',
                monthStartDay: 1,
                role: 'owner',
              },
            ],
          });
        }
        if (url === `/api/workspaces/${WS_ID}/wallets`) {
          walletRefreshCount += 1;
          if (walletRefreshCount > 1) {
            // Stall background wallet refresh indefinitely.
            return new Promise<Response>(() => {});
          }
          return jsonResponse({
            wallets: [
              {
                id: CASH_ID,
                type: 'cash',
                name: 'Tiền mặt',
                openingBalance: '0',
                creditLimit: null,
                balance: '0',
              },
            ],
          });
        }
        if (url === `/api/workspaces/${WS_ID}/categories`) {
          return jsonResponse({
            categories: [
              {
                id: CAT_COFFEE,
                parentId: null,
                name: 'Cà phê',
                kind: 'expense',
                icon: 'coffee',
                colorToken: 'blue',
              },
            ],
          });
        }
        if (
          method === 'GET' &&
          url.startsWith(`/api/workspaces/${WS_ID}/transactions`)
        ) {
          return jsonResponse({
            days: [
              {
                date: '2026-11-26',
                income: '0',
                expense: active
                  .reduce((s, t) => s + BigInt(t.amount), 0n)
                  .toString(),
                transactions: active,
              },
            ],
          });
        }
        if (url === `/api/workspaces/${WS_ID}/overview`) {
          return new Promise<Response>(() => {});
        }
        if (
          method === 'DELETE' &&
          url === `/api/workspaces/${WS_ID}/transactions/${TX_1}`
        ) {
          active = active.filter((t) => t.id !== TX_1);
          return new Response(null, { status: 204 });
        }
        return jsonResponse({ code: 'NOT_FOUND', message: 'Not found' }, 404);
      },
    );
    vi.stubGlobal('fetch', fetchMock);

    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const router = createAppRouter(
      createMemoryHistory({ initialEntries: ['/transactions'] }),
    );
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(<App router={router} queryClient={queryClient} />);
    await screen.findByText('Cà phê sáng');

    await user.click(screen.getByText('Cà phê sáng'));
    await user.click(
      await screen.findByRole('button', { name: 'Xóa giao dịch' }),
    );

    // Row disappears and Hoàn tác toast shows immediately despite stalled wallet/overview requests.
    await waitFor(() => {
      expect(screen.queryByText('Cà phê sáng')).toBeNull();
    });
    expect(
      await screen.findByRole('button', { name: 'Hoàn tác' }),
    ).toBeTruthy();

    // Navigate to Tổng quan; route stays '/' without being overwritten.
    await user.click(screen.getAllByRole('link', { name: 'Tổng quan' })[0]!);
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/');
    });
  });

  it('preserves newer selection and route when DELETE resolves after user switches row or leaves', async () => {
    const { item1, item2 } = makeFixtures();
    let active = [item1, item2];
    let resolveDelete!: (res: Response) => void;

    const fetchMock = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = typeof input === 'string' ? input : input.toString();
        const method = init?.method ?? 'GET';
        if (url === '/api/workspaces') {
          return jsonResponse({
            workspaces: [
              {
                id: WS_ID,
                name: 'Cá nhân',
                currency: 'VND',
                timezone: 'Asia/Ho_Chi_Minh',
                monthStartDay: 1,
                role: 'owner',
              },
            ],
          });
        }
        if (url === `/api/workspaces/${WS_ID}/wallets`) {
          return jsonResponse({
            wallets: [
              {
                id: CASH_ID,
                type: 'cash',
                name: 'Tiền mặt',
                openingBalance: '0',
                creditLimit: null,
                balance: '0',
              },
            ],
          });
        }
        if (url === `/api/workspaces/${WS_ID}/categories`) {
          return jsonResponse({
            categories: [
              {
                id: CAT_COFFEE,
                parentId: null,
                name: 'Cà phê',
                kind: 'expense',
                icon: 'coffee',
                colorToken: 'blue',
              },
            ],
          });
        }
        if (
          method === 'GET' &&
          url.startsWith(`/api/workspaces/${WS_ID}/transactions`)
        ) {
          return jsonResponse({
            days: [
              {
                date: '2026-11-26',
                income: '0',
                expense: active
                  .reduce((s, t) => s + BigInt(t.amount), 0n)
                  .toString(),
                transactions: active,
              },
            ],
          });
        }
        if (
          method === 'DELETE' &&
          url === `/api/workspaces/${WS_ID}/transactions/${TX_1}`
        ) {
          active = active.filter((t) => t.id !== TX_1);
          return new Promise<Response>((resolve) => {
            resolveDelete = resolve;
          });
        }
        return jsonResponse({ code: 'NOT_FOUND', message: 'Not found' }, 404);
      },
    );
    vi.stubGlobal('fetch', fetchMock);

    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const router = createAppRouter(
      createMemoryHistory({ initialEntries: ['/transactions'] }),
    );
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(<App router={router} queryClient={queryClient} />);
    await screen.findByText('Cà phê sáng');

    // Start DELETE on TX_1, then immediately select TX_2 before DELETE resolves.
    await user.click(screen.getByText('Cà phê sáng'));
    await user.click(
      await screen.findByRole('button', { name: 'Xóa giao dịch' }),
    );
    await waitFor(() => expect(resolveDelete).toBeDefined());

    await user.click(screen.getByText('Bún bò'));
    await waitFor(() => {
      expect(router.state.location.search).toEqual({ tx: TX_2 });
    });

    // Resolve TX_1 DELETE -> TX_2 remains selected in detail panel.
    resolveDelete(new Response(null, { status: 204 }));
    await screen.findByRole('button', { name: 'Hoàn tác' });
    expect(router.state.location.search).toEqual({ tx: TX_2 });
  });

  it('keeps newer route when user navigates away before DELETE 204 arrives', async () => {
    const { item1, item2 } = makeFixtures();
    let active = [item1, item2];
    let resolveDelete!: (res: Response) => void;

    const fetchMock = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = typeof input === 'string' ? input : input.toString();
        const method = init?.method ?? 'GET';
        if (url === '/api/workspaces') {
          return jsonResponse({
            workspaces: [
              {
                id: WS_ID,
                name: 'Cá nhân',
                currency: 'VND',
                timezone: 'Asia/Ho_Chi_Minh',
                monthStartDay: 1,
                role: 'owner',
              },
            ],
          });
        }
        if (url === `/api/workspaces/${WS_ID}/wallets`) {
          return jsonResponse({
            wallets: [
              {
                id: CASH_ID,
                type: 'cash',
                name: 'Tiền mặt',
                openingBalance: '0',
                creditLimit: null,
                balance: '0',
              },
            ],
          });
        }
        if (url === `/api/workspaces/${WS_ID}/categories`) {
          return jsonResponse({
            categories: [
              {
                id: CAT_COFFEE,
                parentId: null,
                name: 'Cà phê',
                kind: 'expense',
                icon: 'coffee',
                colorToken: 'blue',
              },
            ],
          });
        }
        if (
          method === 'GET' &&
          url.startsWith(`/api/workspaces/${WS_ID}/transactions`)
        ) {
          return jsonResponse({
            days: [
              {
                date: '2026-11-26',
                income: '0',
                expense: active
                  .reduce((s, t) => s + BigInt(t.amount), 0n)
                  .toString(),
                transactions: active,
              },
            ],
          });
        }
        if (url === `/api/workspaces/${WS_ID}/overview`) {
          return jsonResponse({
            totalAssets: '0',
            monthIncome: '0',
            monthExpense: '50000',
            todayTransactions: [],
          });
        }
        if (
          method === 'DELETE' &&
          url === `/api/workspaces/${WS_ID}/transactions/${TX_1}`
        ) {
          active = active.filter((t) => t.id !== TX_1);
          return new Promise<Response>((resolve) => {
            resolveDelete = resolve;
          });
        }
        return jsonResponse({ code: 'NOT_FOUND', message: 'Not found' }, 404);
      },
    );
    vi.stubGlobal('fetch', fetchMock);

    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const router = createAppRouter(
      createMemoryHistory({ initialEntries: ['/transactions'] }),
    );
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(<App router={router} queryClient={queryClient} />);
    await screen.findByText('Cà phê sáng');

    await user.click(screen.getByText('Cà phê sáng'));
    await user.click(
      await screen.findByRole('button', { name: 'Xóa giao dịch' }),
    );
    await waitFor(() => expect(resolveDelete).toBeDefined());

    // Navigate to '/' BEFORE DELETE resolves.
    await user.click(screen.getAllByRole('link', { name: 'Tổng quan' })[0]!);
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/');
    });

    // Resolve DELETE 204 -> route stays '/' and Hoàn tác toast appears.
    resolveDelete(new Response(null, { status: 204 }));
    await screen.findByRole('button', { name: 'Hoàn tác' });
    expect(router.state.location.pathname).toBe('/');
  });

  it('keeps deleted row absent even when a pre-DELETE GET resolves afterwards', async () => {
    const { item1, item2 } = makeFixtures();
    let resolvePreDeleteGet!: (res: Response) => void;
    let txGetCount = 0;

    const fetchMock = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = typeof input === 'string' ? input : input.toString();
        const method = init?.method ?? 'GET';
        if (url === '/api/workspaces') {
          return jsonResponse({
            workspaces: [
              {
                id: WS_ID,
                name: 'Cá nhân',
                currency: 'VND',
                timezone: 'Asia/Ho_Chi_Minh',
                monthStartDay: 1,
                role: 'owner',
              },
            ],
          });
        }
        if (url === `/api/workspaces/${WS_ID}/wallets`) {
          return jsonResponse({
            wallets: [
              {
                id: CASH_ID,
                type: 'cash',
                name: 'Tiền mặt',
                openingBalance: '0',
                creditLimit: null,
                balance: '0',
              },
            ],
          });
        }
        if (url === `/api/workspaces/${WS_ID}/categories`) {
          return jsonResponse({
            categories: [
              {
                id: CAT_COFFEE,
                parentId: null,
                name: 'Cà phê',
                kind: 'expense',
                icon: 'coffee',
                colorToken: 'blue',
              },
            ],
          });
        }
        if (url === `/api/workspaces/${WS_ID}/overview`) {
          return jsonResponse({
            totalAssets: '0',
            monthIncome: '0',
            monthExpense: '50000',
            todayTransactions: [],
          });
        }
        if (
          method === 'GET' &&
          url.startsWith(`/api/workspaces/${WS_ID}/transactions`)
        ) {
          txGetCount += 1;
          if (url.includes('from=2026-10-01')) {
            return jsonResponse({ days: [] });
          }
          if (txGetCount === 1) {
            return jsonResponse({
              days: [
                {
                  date: '2026-11-26',
                  income: '0',
                  expense: '85000',
                  transactions: [item1, item2],
                },
              ],
            });
          }
          if (txGetCount === 3) {
            return new Promise<Response>((resolve) => {
              resolvePreDeleteGet = resolve;
            });
          }
          return new Promise<Response>(() => {});
        }
        if (
          method === 'DELETE' &&
          url === `/api/workspaces/${WS_ID}/transactions/${TX_1}`
        ) {
          return new Promise<Response>((resolve) => {
            setTimeout(() => resolve(new Response(null, { status: 204 })), 0);
          });
        }
        return jsonResponse({ code: 'NOT_FOUND', message: 'Not found' }, 404);
      },
    );
    vi.stubGlobal('fetch', fetchMock);

    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const router = createAppRouter(
      createMemoryHistory({ initialEntries: ['/transactions'] }),
    );
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(<App router={router} queryClient={queryClient} />);
    await screen.findByText('Cà phê sáng');

    // Switch Oct -> back to Nov so a background pre-DELETE GET for Nov is in flight.
    await user.click(screen.getByRole('button', { name: 'Tháng trước' }));
    await screen.findByText('Chưa có giao dịch nào');
    await user.click(screen.getByRole('button', { name: 'Tháng sau' }));
    await waitFor(() => expect(resolvePreDeleteGet).toBeDefined());

    await user.click(screen.getByText('Cà phê sáng'));
    await user.click(
      await screen.findByRole('button', { name: 'Xóa giao dịch' }),
    );
    await screen.findByRole('button', { name: 'Hoàn tác' });
    expect(screen.queryByText('Cà phê sáng')).toBeNull();

    // Now release the stale pre-DELETE GET -> TX_1 must stay absent.
    resolvePreDeleteGet(
      jsonResponse({
        days: [
          {
            date: '2026-11-26',
            income: '0',
            expense: '85000',
            transactions: [item1, item2],
          },
        ],
      }),
    );
    await Promise.resolve();

    expect(screen.queryByText('Cà phê sáng')).toBeNull();
    expect(screen.getByText('Bún bò')).toBeTruthy();
  });

  it('blocks failed DELETE Thử lại during held same-row PUT and preserves delete lock across route remount (R6-3)', async () => {
    const { item1, item2 } = makeFixtures();
    let resolvePut!: (res: Response) => void;
    let resolveDelete!: (res: Response) => void;
    let deleteCount = 0;

    const fetchMock = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = typeof input === 'string' ? input : input.toString();
        const method = init?.method ?? 'GET';
        if (url === '/api/workspaces') {
          return jsonResponse({
            workspaces: [
              {
                id: WS_ID,
                name: 'Cá nhân',
                currency: 'VND',
                timezone: 'Asia/Ho_Chi_Minh',
                monthStartDay: 1,
                role: 'owner',
              },
            ],
          });
        }
        if (url === `/api/workspaces/${WS_ID}/wallets`) {
          return jsonResponse({
            wallets: [
              {
                id: CASH_ID,
                type: 'cash',
                name: 'Tiền mặt',
                openingBalance: '0',
                creditLimit: null,
                balance: '0',
              },
            ],
          });
        }
        if (url === `/api/workspaces/${WS_ID}/categories`) {
          return jsonResponse({
            categories: [
              {
                id: CAT_COFFEE,
                parentId: null,
                name: 'Cà phê',
                kind: 'expense',
                icon: 'coffee',
                colorToken: 'blue',
              },
            ],
          });
        }
        if (url === `/api/workspaces/${WS_ID}/overview`) {
          return jsonResponse({
            totalAssets: '0',
            monthIncome: '0',
            monthExpense: '85000',
            todayTransactions: [item1, item2],
          });
        }
        if (
          method === 'GET' &&
          url.startsWith(`/api/workspaces/${WS_ID}/transactions`)
        ) {
          return jsonResponse({
            days: [
              {
                date: '2026-11-26',
                income: '0',
                expense: '85000',
                transactions: [item1, item2],
              },
            ],
          });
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
          deleteCount += 1;
          if (deleteCount === 1) {
            return jsonResponse(
              { code: 'INTERNAL_ERROR', message: 'fail' },
              500,
            );
          }
          return new Promise<Response>((resolve) => {
            resolveDelete = resolve;
          });
        }
        return jsonResponse({ code: 'NOT_FOUND', message: 'Not found' }, 404);
      },
    );
    vi.stubGlobal('fetch', fetchMock);

    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const router = createAppRouter(
      createMemoryHistory({ initialEntries: ['/transactions'] }),
    );
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(<App router={router} queryClient={queryClient} />);
    await user.click(await screen.findByText('Cà phê sáng'));

    // 1. Fail DELETE -> error toast "Thử lại" appears.
    await user.click(
      await screen.findByRole('button', { name: 'Xóa giao dịch' }),
    );
    const retryToastBtn = await screen.findByRole('button', {
      name: 'Thử lại',
    });

    // 2. Start held PUT on TX_1, dismiss sheet, then click "Thử lại" on toast -> must NOT send DELETE.
    await user.click(screen.getByRole('button', { name: 'Sửa' }));
    await user.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
    await waitFor(() => expect(resolvePut).toBeDefined());
    await user.click(screen.getByRole('button', { name: 'Hủy' }));

    await user.click(retryToastBtn);
    expect(deleteCount).toBe(1);
    expect(
      await screen.findByText('Giao dịch đang được cập nhật, vui lòng đợi'),
    ).toBeTruthy();

    resolvePut(jsonResponse(item1, 200));
    await screen.findByText('Đã cập nhật giao dịch');

    // 3. Start held DELETE on TX_1 -> leave S03 and remount S03 -> TX_1 stays locked, TX_2 stays editable.
    await user.click(
      await screen.findByRole('button', { name: 'Xóa giao dịch' }),
    );
    await waitFor(() => expect(resolveDelete).toBeDefined());

    await user.click(screen.getAllByRole('link', { name: 'Tổng quan' })[0]!);
    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
    await user.click(screen.getAllByRole('link', { name: 'Giao dịch' })[0]!);
    await waitFor(() =>
      expect(router.state.location.pathname).toBe('/transactions'),
    );

    await user.click(await screen.findByText('Cà phê sáng'));
    expect(
      screen.getByRole<HTMLButtonElement>('button', { name: 'Sửa' }).disabled,
    ).toBe(true);
    expect(
      screen.getByRole<HTMLButtonElement>('button', { name: 'Xóa giao dịch' })
        .disabled,
    ).toBe(true);

    // Unrelated row TX_2 remains usable.
    await user.click(screen.getByText('Bún bò'));
    expect(
      screen.getByRole<HTMLButtonElement>('button', { name: 'Sửa' }).disabled,
    ).toBe(false);
    expect(
      screen.getByRole<HTMLButtonElement>('button', { name: 'Xóa giao dịch' })
        .disabled,
    ).toBe(false);
  });

  it('blocks Save in an already-open edit sheet when DELETE Thử lại is clicked above the modal and after it succeeds (R7-2)', async () => {
    const { item1, item2 } = makeFixtures();
    let resolveRetryDelete!: (res: Response) => void;
    let deleteCount = 0;
    let putCount = 0;
    let deletedOnServer = false;

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = typeof input === 'string' ? input : input.toString();
        const method = init?.method ?? 'GET';
        if (url === '/api/workspaces') {
          return jsonResponse({
            workspaces: [
              {
                id: WS_ID,
                name: 'Cá nhân',
                currency: 'VND',
                timezone: 'Asia/Ho_Chi_Minh',
                monthStartDay: 1,
                role: 'owner',
              },
            ],
          });
        }
        if (url === `/api/workspaces/${WS_ID}/wallets`) {
          return jsonResponse({
            wallets: [
              {
                id: CASH_ID,
                type: 'cash',
                name: 'Tiền mặt',
                openingBalance: '0',
                creditLimit: null,
                balance: '0',
              },
            ],
          });
        }
        if (url === `/api/workspaces/${WS_ID}/categories`) {
          return jsonResponse({
            categories: [
              {
                id: CAT_COFFEE,
                parentId: null,
                name: 'Cà phê',
                kind: 'expense',
                icon: 'coffee',
                colorToken: 'blue',
              },
            ],
          });
        }
        if (
          method === 'GET' &&
          url.startsWith(`/api/workspaces/${WS_ID}/transactions`)
        ) {
          return jsonResponse({
            days: [
              {
                date: '2026-11-26',
                income: '0',
                expense: deletedOnServer ? '50000' : '85000',
                transactions: deletedOnServer ? [item2] : [item1, item2],
              },
            ],
          });
        }
        if (
          method === 'DELETE' &&
          url === `/api/workspaces/${WS_ID}/transactions/${TX_1}`
        ) {
          deleteCount += 1;
          if (deleteCount === 1) {
            return jsonResponse(
              { code: 'INTERNAL_ERROR', message: 'fail' },
              500,
            );
          }
          return new Promise<Response>((resolve) => {
            resolveRetryDelete = (res: Response) => {
              if (res.ok) deletedOnServer = true;
              resolve(res);
            };
          });
        }
        if (method === 'PUT') {
          putCount += 1;
          return jsonResponse(item1, 200);
        }
        return jsonResponse({ code: 'NOT_FOUND', message: 'Not found' }, 404);
      }),
    );

    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const router = createAppRouter(
      createMemoryHistory({ initialEntries: ['/transactions'] }),
    );
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(<App router={router} queryClient={queryClient} />);
    await user.click(await screen.findByText('Cà phê sáng'));

    // 1. Fail DELETE -> error toast "Thử lại" appears.
    await user.click(
      await screen.findByRole('button', { name: 'Xóa giao dịch' }),
    );
    const retryBtn = await screen.findByRole('button', { name: 'Thử lại' });

    // 2. Open Edit sheet for TX_1 (leave it open), then click "Thử lại" on toast above modal.
    await user.click(screen.getByRole('button', { name: 'Sửa' }));
    await screen.findByRole('heading', { name: 'Sửa giao dịch' });

    await user.click(retryBtn);
    await waitFor(() => expect(resolveRetryDelete).toBeDefined());

    // 3. Click Save while DELETE retry is in flight -> NO PUT sent.
    await user.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
    expect(putCount).toBe(0);
    expect(
      await screen.findByText(
        'Giao dịch đang được cập nhật hoặc xóa, vui lòng đợi.',
      ),
    ).toBeTruthy();

    // 4. Resolve DELETE retry (204) -> Save still blocked because row is deleted.
    resolveRetryDelete(new Response(null, { status: 204 }));
    await waitFor(() =>
      expect(screen.getByText('Giao dịch này đã bị xóa.')).toBeTruthy(),
    );
    await user.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
    expect(putCount).toBe(0);

    // 5. Close sheet -> TX_2 remains selectable and editable.
    await user.click(screen.getByRole('button', { name: 'Hủy' }));
    await user.click(screen.getByText('Bún bò'));
    expect(
      screen.getByRole<HTMLButtonElement>('button', { name: 'Sửa' }).disabled,
    ).toBe(false);
  });

  it('coordinates Undo retry with row locks and blocks stale Undo retry after later DELETE or PUT (R7-3)', async () => {
    const { item1, item2 } = makeFixtures();
    let undoCount = 0;
    let resolveUndoRetry!: (res: Response) => void;
    let deletedOnServer = false;
    let currentRow1 = { ...item1 };

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = typeof input === 'string' ? input : input.toString();
        const method = init?.method ?? 'GET';
        if (url === '/api/workspaces') {
          return jsonResponse({
            workspaces: [
              {
                id: WS_ID,
                name: 'Cá nhân',
                currency: 'VND',
                timezone: 'Asia/Ho_Chi_Minh',
                monthStartDay: 1,
                role: 'owner',
              },
            ],
          });
        }
        if (url === `/api/workspaces/${WS_ID}/wallets`) {
          return jsonResponse({
            wallets: [
              {
                id: CASH_ID,
                type: 'cash',
                name: 'Tiền mặt',
                openingBalance: '0',
                creditLimit: null,
                balance: '0',
              },
            ],
          });
        }
        if (url === `/api/workspaces/${WS_ID}/categories`) {
          return jsonResponse({
            categories: [
              {
                id: CAT_COFFEE,
                parentId: null,
                name: 'Cà phê',
                kind: 'expense',
                icon: 'coffee',
                colorToken: 'blue',
              },
            ],
          });
        }
        if (
          method === 'GET' &&
          url.startsWith(`/api/workspaces/${WS_ID}/transactions`)
        ) {
          const txs = deletedOnServer ? [item2] : [currentRow1, item2];
          return jsonResponse({
            days: [
              {
                date: '2026-11-26',
                income: '0',
                expense: '85000',
                transactions: txs,
              },
            ],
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
          undoCount += 1;
          if (undoCount === 1 || undoCount === 3 || undoCount === 4) {
            // Lost response: server restored row, client saw 500 error!
            deletedOnServer = false;
            return jsonResponse(
              { code: 'INTERNAL_ERROR', message: 'lost response' },
              500,
            );
          }
          return new Promise<Response>((resolve) => {
            resolveUndoRetry = resolve;
          });
        }
        if (method === 'PUT') {
          currentRow1 = { ...currentRow1, amount: '60000' };
          return jsonResponse(currentRow1, 200);
        }
        return jsonResponse({ code: 'NOT_FOUND', message: 'Not found' }, 404);
      }),
    );

    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const router = createAppRouter(
      createMemoryHistory({ initialEntries: ['/transactions'] }),
    );
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(<App router={router} queryClient={queryClient} />);
    await user.click(await screen.findByText('Cà phê sáng'));

    // 1. Delete TX_1 -> click Hoàn tác -> Undo #1 fails (response lost, server restored).
    await user.click(
      await screen.findByRole('button', { name: 'Xóa giao dịch' }),
    );
    await user.click(await screen.findByRole('button', { name: 'Hoàn tác' }));
    const undoRetryBtn = await screen.findByRole('button', { name: 'Thử lại' });

    // 2. Click Undo retry while TX_1 is still absent from cache -> TX_1 is locked/restored cleanly.
    const undoCountBefore = undoCount;
    await user.click(undoRetryBtn);
    await waitFor(() => expect(resolveUndoRetry).toBeDefined());
    expect(undoCount).toBe(undoCountBefore + 1);

    // Resolve held Undo retry.
    resolveUndoRetry(jsonResponse(currentRow1, 200));
    await screen.findByText('Đã khôi phục giao dịch');

    // 4. Lost-response Undo #3 -> remount -> later DELETE -> click lingering Thử lại -> NO /undo sent!
    await user.click(await screen.findByText('Cà phê sáng'));
    await user.click(
      await screen.findByRole('button', { name: 'Xóa giao dịch' }),
    );
    await user.click(await screen.findByRole('button', { name: 'Hoàn tác' }));
    const staleRetryAfterDelete = await screen.findByRole('button', {
      name: 'Thử lại',
    });

    await user.click(screen.getAllByRole('link', { name: 'Tổng quan' })[0]!);
    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
    await user.click(screen.getAllByRole('link', { name: 'Giao dịch' })[0]!);
    await waitFor(() =>
      expect(router.state.location.pathname).toBe('/transactions'),
    );

    // Delete TX_1 again (later DELETE) while stale Undo retry toast is still open.
    await user.click(await screen.findByText('Cà phê sáng'));
    await user.click(
      await screen.findByRole('button', { name: 'Xóa giao dịch' }),
    );
    await waitFor(() => expect(screen.queryByText('Cà phê sáng')).toBeNull());

    const undoCountBeforeStaleDeleteRetry = undoCount;
    await user.click(staleRetryAfterDelete);
    expect(undoCount).toBe(undoCountBeforeStaleDeleteRetry);
    expect(screen.queryByText('Cà phê sáng')).toBeNull();

    // 5. Restore via fresh Hoàn tác -> lost-response Undo #4 -> remount -> later PUT -> click lingering Thử lại -> NO /undo sent!
    await user.click(await screen.findByRole('button', { name: 'Hoàn tác' }));
    const staleRetryAfterPut = await screen.findByRole('button', {
      name: 'Thử lại',
    });

    await user.click(screen.getAllByRole('link', { name: 'Tổng quan' })[0]!);
    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
    await user.click(screen.getAllByRole('link', { name: 'Giao dịch' })[0]!);
    await waitFor(() =>
      expect(router.state.location.pathname).toBe('/transactions'),
    );

    await user.click(await screen.findByText('Cà phê sáng'));
    await user.click(await screen.findByRole('button', { name: 'Sửa' }));
    const amountField = await screen.findByRole('textbox', { name: 'Số tiền' });
    await user.clear(amountField);
    await user.type(amountField, '60k');
    await user.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
    await screen.findByText('Đã cập nhật giao dịch');

    const undoCountBeforeStalePutRetry = undoCount;
    await user.click(staleRetryAfterPut);
    expect(undoCount).toBe(undoCountBeforeStalePutRetry);
  });

  it('prevents a stale failed DELETE Thử lại toast from firing after a newer Undo or PUT including after remount (R8-2)', async () => {
    const { item1, item2 } = makeFixtures();
    let currentRow1 = { ...item1 };
    let deletedOnServer = false;
    let deleteCount = 0;

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = typeof input === 'string' ? input : input.toString();
        const method = init?.method ?? 'GET';
        if (url === '/api/workspaces') {
          return jsonResponse({
            workspaces: [
              {
                id: WS_ID,
                name: 'Cá nhân',
                currency: 'VND',
                timezone: 'Asia/Ho_Chi_Minh',
                monthStartDay: 1,
                role: 'owner',
              },
            ],
          });
        }
        if (url === `/api/workspaces/${WS_ID}/wallets`) {
          return jsonResponse({
            wallets: [
              {
                id: CASH_ID,
                type: 'cash',
                name: 'Tiền mặt',
                openingBalance: '0',
                creditLimit: null,
                balance: '0',
              },
            ],
          });
        }
        if (url === `/api/workspaces/${WS_ID}/categories`) {
          return jsonResponse({
            categories: [
              {
                id: CAT_COFFEE,
                parentId: null,
                name: 'Cà phê',
                kind: 'expense',
                icon: 'coffee',
                colorToken: 'blue',
              },
            ],
          });
        }
        if (
          method === 'GET' &&
          url.startsWith(`/api/workspaces/${WS_ID}/transactions`)
        ) {
          return jsonResponse({
            days: [
              {
                date: '2026-11-26',
                income: '0',
                expense: deletedOnServer ? '50000' : '85000',
                transactions: deletedOnServer ? [item2] : [currentRow1, item2],
              },
            ],
          });
        }
        if (
          method === 'DELETE' &&
          url === `/api/workspaces/${WS_ID}/transactions/${TX_1}`
        ) {
          deleteCount += 1;
          if (deleteCount === 1 || deleteCount === 3) {
            return jsonResponse(
              { code: 'INTERNAL_ERROR', message: 'fail' },
              500,
            );
          }
          deletedOnServer = true;
          return new Response(null, { status: 204 });
        }
        if (
          method === 'POST' &&
          url === `/api/workspaces/${WS_ID}/transactions/${TX_1}/undo`
        ) {
          deletedOnServer = false;
          return jsonResponse(currentRow1, 200);
        }
        if (method === 'PUT') {
          currentRow1 = { ...currentRow1, amount: '60000' };
          return jsonResponse(currentRow1, 200);
        }
        return jsonResponse({ code: 'NOT_FOUND', message: 'Not found' }, 404);
      }),
    );

    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const router = createAppRouter(
      createMemoryHistory({ initialEntries: ['/transactions'] }),
    );
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(<App router={router} queryClient={queryClient} />);
    await user.click(await screen.findByText('Cà phê sáng'));

    // 1. Fail DELETE #1 -> leave error toast "Thử lại" open.
    await user.click(
      await screen.findByRole('button', { name: 'Xóa giao dịch' }),
    );
    const staleRetryAfterUndo = await screen.findByRole('button', {
      name: 'Thử lại',
    });

    // 2. Delete again successfully (#2) -> Hoàn tác -> remount S03 -> click stale "Thử lại" -> NO DELETE #3 sent!
    await user.click(screen.getByRole('button', { name: 'Xóa giao dịch' }));
    await user.click(await screen.findByRole('button', { name: 'Hoàn tác' }));
    await screen.findByText('Đã khôi phục giao dịch');

    await user.click(screen.getAllByRole('link', { name: 'Tổng quan' })[0]!);
    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
    await user.click(screen.getAllByRole('link', { name: 'Giao dịch' })[0]!);
    await waitFor(() =>
      expect(router.state.location.pathname).toBe('/transactions'),
    );
    await screen.findByText('Cà phê sáng');

    expect(deleteCount).toBe(2);
    await user.click(staleRetryAfterUndo);
    expect(deleteCount).toBe(2);
    expect(screen.getByText('Cà phê sáng')).toBeTruthy();

    // 3. Fail DELETE #3 -> complete a PUT -> click stale "Thử lại" -> NO DELETE sent!
    await user.click(screen.getByText('Cà phê sáng'));
    await user.click(
      await screen.findByRole('button', { name: 'Xóa giao dịch' }),
    );
    await waitFor(() => expect(deleteCount).toBe(3));
    const retryBtnsAfterFail3 = await screen.findAllByRole('button', {
      name: 'Thử lại',
    });
    const staleRetryAfterPut =
      retryBtnsAfterFail3[retryBtnsAfterFail3.length - 1]!;

    await user.click(screen.getByRole('button', { name: 'Sửa' }));
    const amountField = await screen.findByRole('textbox', { name: 'Số tiền' });
    await user.clear(amountField);
    await user.type(amountField, '60k');
    await user.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
    await screen.findByText('Đã cập nhật giao dịch');

    await user.click(staleRetryAfterPut);
    expect(deleteCount).toBe(3);
    expect(screen.getAllByText('Cà phê sáng').length).toBeGreaterThan(0);
  });

  it('blocks stale DELETE Thử lại after changed row is observed via S03 or S01 and blocks Undo retry after observed external restore + deletion (R9-2)', async () => {
    const { item1, item2 } = makeFixtures();
    let currentRow1 = { ...item1 };
    let deletedOnServer = false;
    let deleteCount = 0;
    let undoCount = 0;

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = typeof input === 'string' ? input : input.toString();
        const method = init?.method ?? 'GET';
        if (url === '/api/workspaces') {
          return jsonResponse({
            workspaces: [
              {
                id: WS_ID,
                name: 'Cá nhân',
                currency: 'VND',
                timezone: 'Asia/Ho_Chi_Minh',
                monthStartDay: 1,
                role: 'owner',
              },
            ],
          });
        }
        if (url === `/api/workspaces/${WS_ID}/wallets`) {
          return jsonResponse({
            wallets: [
              {
                id: CASH_ID,
                type: 'cash',
                name: 'Tiền mặt',
                openingBalance: '0',
                creditLimit: null,
                balance: '0',
              },
            ],
          });
        }
        if (url === `/api/workspaces/${WS_ID}/categories`) {
          return jsonResponse({
            categories: [
              {
                id: CAT_COFFEE,
                parentId: null,
                name: 'Cà phê',
                kind: 'expense',
                icon: 'coffee',
                colorToken: 'blue',
              },
            ],
          });
        }
        if (url === `/api/workspaces/${WS_ID}/overview`) {
          return jsonResponse({
            totalAssets: '500000',
            monthIncome: '0',
            monthExpense: deletedOnServer ? '50000' : '110000',
            todayTransactions: deletedOnServer ? [item2] : [currentRow1, item2],
          });
        }
        if (
          method === 'GET' &&
          url.startsWith(`/api/workspaces/${WS_ID}/transactions`)
        ) {
          return jsonResponse({
            days: [
              {
                date: '2026-11-26',
                income: '0',
                expense: deletedOnServer ? '50000' : '110000',
                transactions: deletedOnServer ? [item2] : [currentRow1, item2],
              },
            ],
          });
        }
        if (
          method === 'DELETE' &&
          url === `/api/workspaces/${WS_ID}/transactions/${TX_1}`
        ) {
          deleteCount += 1;
          if (deleteCount <= 2) {
            return jsonResponse(
              { code: 'INTERNAL_ERROR', message: 'fail' },
              500,
            );
          }
          deletedOnServer = true;
          return new Response(null, { status: 204 });
        }
        if (
          method === 'POST' &&
          url === `/api/workspaces/${WS_ID}/transactions/${TX_1}/undo`
        ) {
          undoCount += 1;
          return jsonResponse(
            { code: 'INTERNAL_ERROR', message: 'undo fail' },
            500,
          );
        }
        return jsonResponse({ code: 'NOT_FOUND', message: 'Not found' }, 404);
      }),
    );

    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const router = createAppRouter(
      createMemoryHistory({ initialEntries: ['/transactions'] }),
    );
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(<App router={router} queryClient={queryClient} />);
    await user.click(await screen.findByText('Cà phê sáng'));

    // 1. Fail DELETE #1 -> another tab edits TX_1 to 50k -> observed via S03 remount -> click retained Thử lại -> NO DELETE!
    await user.click(
      await screen.findByRole('button', { name: 'Xóa giao dịch' }),
    );
    const retryAfterS03Read = await screen.findByRole('button', {
      name: 'Thử lại',
    });

    currentRow1 = { ...currentRow1, amount: '50000' };
    await user.click(screen.getAllByRole('link', { name: 'Tổng quan' })[0]!);
    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
    await user.click(screen.getAllByRole('link', { name: 'Giao dịch' })[0]!);
    await waitFor(() =>
      expect(router.state.location.pathname).toBe('/transactions'),
    );
    await screen.findByText('Cà phê sáng');

    expect(deleteCount).toBe(1);
    await user.click(retryAfterS03Read);
    expect(deleteCount).toBe(1);

    // 2. Fail DELETE #2 -> another tab edits TX_1 to 70k -> observed via S01 overview -> click retained Thử lại -> NO DELETE!
    await user.click(screen.getByText('Cà phê sáng'));
    await user.click(
      await screen.findByRole('button', { name: 'Xóa giao dịch' }),
    );
    await waitFor(() => expect(deleteCount).toBe(2));
    const retryBtns2 = await screen.findAllByRole('button', {
      name: 'Thử lại',
    });
    const retryAfterS01Read = retryBtns2[retryBtns2.length - 1]!;

    currentRow1 = { ...currentRow1, amount: '70000' };
    await user.click(screen.getAllByRole('link', { name: 'Tổng quan' })[0]!);
    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
    await screen.findByText('Cà phê sáng');

    await user.click(retryAfterS01Read);
    expect(deleteCount).toBe(2);

    // 3. DELETE #3 succeeds -> Hoàn tác fails -> external restore observed via S03 -> subsequent deletion -> old Undo retry sends NO request!
    await user.click(screen.getAllByRole('link', { name: 'Giao dịch' })[0]!);
    await waitFor(() =>
      expect(router.state.location.pathname).toBe('/transactions'),
    );
    await user.click(await screen.findByText('Cà phê sáng'));
    await user.click(
      await screen.findByRole('button', { name: 'Xóa giao dịch' }),
    );
    await waitFor(() => expect(deleteCount).toBe(3));
    await user.click(await screen.findByRole('button', { name: 'Hoàn tác' }));
    await waitFor(() => expect(undoCount).toBe(1));
    const retryBtns3 = await screen.findAllByRole('button', {
      name: 'Thử lại',
    });
    const staleUndoRetry = retryBtns3[retryBtns3.length - 1]!;

    // External restore observed in S03, followed by subsequent deletion.
    deletedOnServer = false;
    await user.click(screen.getAllByRole('link', { name: 'Tổng quan' })[0]!);
    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
    await user.click(screen.getAllByRole('link', { name: 'Giao dịch' })[0]!);
    await waitFor(() =>
      expect(router.state.location.pathname).toBe('/transactions'),
    );
    await user.click(await screen.findByText('Cà phê sáng'));

    await user.click(
      await screen.findByRole('button', { name: 'Xóa giao dịch' }),
    );
    await waitFor(() => expect(deleteCount).toBe(4));
    await waitFor(() => expect(screen.queryByText('Cà phê sáng')).toBeNull());

    await user.click(staleUndoRetry);
    expect(undoCount).toBe(1);
    expect(screen.queryByText('Cà phê sáng')).toBeNull();
  });

  it('blocks initial DELETE on desktop and mobile when S01 marked cached row stale while S03 refetch is held, then allows DELETE after reconciliation (R10-1)', async () => {
    const row35kToday = {
      id: TX_1,
      kind: 'expense',
      amount: '35000',
      walletId: CASH_ID,
      toWalletId: null,
      categoryId: CAT_COFFEE,
      occurredAt: '2026-11-26T08:15:00+07:00',
      title: 'Cà phê hôm nay',
      note: null,
      split: null,
      source: 'manual',
    };
    const row50kYesterday = {
      ...row35kToday,
      amount: '50000',
      occurredAt: '2026-11-25T08:15:00+07:00',
    };

    for (const mobile of [false, true]) {
      const originalMatchMedia = window.matchMedia;
      if (mobile) {
        Object.defineProperty(window, 'matchMedia', {
          configurable: true,
          writable: true,
          value: vi.fn().mockImplementation((query: string) => ({
            matches: query.includes('1023px'),
            media: query,
            onchange: null,
            addListener: vi.fn(),
            removeListener: vi.fn(),
            addEventListener: vi.fn(),
            removeEventListener: vi.fn(),
            dispatchEvent: vi.fn(),
          })),
        });
      }

      try {
        let monthGetCount = 0;
        let resolveHeldRefetch!: (res: Response) => void;
        let overviewEmpty = false;
        let deleteCount = 0;

        vi.stubGlobal(
          'fetch',
          vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
            const url = typeof input === 'string' ? input : input.toString();
            const method = init?.method ?? 'GET';
            if (url === '/api/workspaces') {
              return jsonResponse({
                workspaces: [
                  {
                    id: WS_ID,
                    name: 'Cá nhân',
                    currency: 'VND',
                    timezone: 'Asia/Ho_Chi_Minh',
                    monthStartDay: 1,
                    role: 'owner',
                  },
                ],
              });
            }
            if (url === `/api/workspaces/${WS_ID}/wallets`) {
              return jsonResponse({
                wallets: [
                  {
                    id: CASH_ID,
                    type: 'cash',
                    name: 'Tiền mặt',
                    openingBalance: '0',
                    creditLimit: null,
                    balance: '0',
                  },
                ],
              });
            }
            if (url === `/api/workspaces/${WS_ID}/categories`) {
              return jsonResponse({
                categories: [
                  {
                    id: CAT_COFFEE,
                    parentId: null,
                    name: 'Cà phê',
                    kind: 'expense',
                    icon: 'coffee',
                    colorToken: 'blue',
                  },
                ],
              });
            }
            if (url === `/api/workspaces/${WS_ID}/overview`) {
              return jsonResponse({
                totalAssets: '500000',
                monthIncome: '0',
                monthExpense: overviewEmpty ? '50000' : '35000',
                todayTransactions: overviewEmpty ? [] : [row35kToday],
              });
            }
            if (
              method === 'GET' &&
              url.startsWith(`/api/workspaces/${WS_ID}/transactions`)
            ) {
              monthGetCount += 1;
              if (monthGetCount === 1) {
                return jsonResponse({
                  days: [
                    {
                      date: '2026-11-26',
                      income: '0',
                      expense: '35000',
                      transactions: [row35kToday],
                    },
                  ],
                });
              }
              return new Promise<Response>((resolve) => {
                resolveHeldRefetch = resolve;
              });
            }
            if (
              method === 'DELETE' &&
              url === `/api/workspaces/${WS_ID}/transactions/${TX_1}`
            ) {
              deleteCount += 1;
              return new Response(null, { status: 204 });
            }
            return jsonResponse(
              { code: 'NOT_FOUND', message: 'Not found' },
              404,
            );
          }),
        );

        const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
        const router = createAppRouter(
          createMemoryHistory({ initialEntries: ['/transactions'] }),
        );
        const queryClient = new QueryClient({
          defaultOptions: { queries: { retry: false } },
        });

        const { unmount } = render(
          <App router={router} queryClient={queryClient} />,
        );
        await screen.findByText('Cà phê hôm nay');

        overviewEmpty = true;
        await user.click(
          screen.getAllByRole('link', { name: 'Tổng quan' })[0]!,
        );
        await waitFor(() => expect(router.state.location.pathname).toBe('/'));
        await screen.findByText('Hôm nay chưa có giao dịch nào.');

        await user.click(
          screen.getAllByRole('link', { name: 'Giao dịch' })[0]!,
        );
        await waitFor(() =>
          expect(router.state.location.pathname).toBe('/transactions'),
        );
        await waitFor(() => expect(resolveHeldRefetch).toBeDefined());

        await user.click(await screen.findByText('Cà phê hôm nay'));
        await user.click(
          await screen.findByRole('button', { name: 'Xóa giao dịch' }),
        );
        expect(deleteCount).toBe(0);
        expect(
          await screen.findByText(
            'Giao dịch đã thay đổi, vui lòng đợi tải lại danh sách',
          ),
        ).toBeTruthy();

        // Reconcile S03 with yesterday's 50k row -> fresh click sends one DELETE!
        resolveHeldRefetch(
          jsonResponse({
            days: [
              {
                date: '2026-11-25',
                income: '0',
                expense: '50000',
                transactions: [row50kYesterday],
              },
            ],
          }),
        );
        await waitFor(() =>
          expect(
            screen.getByRole('heading', {
              name: /^Hôm qua · 25\/11/,
              hidden: true,
            }),
          ).toBeTruthy(),
        );

        await user.click(
          await screen.findByRole('button', { name: 'Xóa giao dịch' }),
        );
        await waitFor(() => expect(deleteCount).toBe(1));
        unmount();
      } finally {
        Object.defineProperty(window, 'matchMedia', {
          configurable: true,
          writable: true,
          value: originalMatchMedia,
        });
      }
    }
  });

  it('preserves Hoàn tác after committed DELETE when an intervening read observed an edit and reconciliation GET is held, restoring the edited row intact (R11-1, R12-2)', async () => {
    const { item2 } = makeFixtures();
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
      source: 'manual',
    };
    const row60kEdited = {
      ...row35k,
      amount: '60000',
      title: 'Cà phê đã sửa',
      split: { totalAmount: '120000', peopleCount: 2, myShare: '60000' },
    };
    const row70kRestored = {
      ...row60kEdited,
      amount: '70000',
      title: 'Cà phê 70k',
    };

    let monthGetCount = 0;
    let resolveHeldDelete!: (res: Response) => void;
    let holdPostDeleteGet = false;
    let resolvePostDeleteGet: ((res: Response) => void) | null = null;
    let undoCount = 0;

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = typeof input === 'string' ? input : input.toString();
        const method = init?.method ?? 'GET';
        if (url === '/api/workspaces') {
          return jsonResponse({
            workspaces: [
              {
                id: WS_ID,
                name: 'Cá nhân',
                currency: 'VND',
                timezone: 'Asia/Ho_Chi_Minh',
                monthStartDay: 1,
                role: 'owner',
              },
            ],
          });
        }
        if (url === `/api/workspaces/${WS_ID}/wallets`) {
          return jsonResponse({
            wallets: [
              {
                id: CASH_ID,
                type: 'cash',
                name: 'Tiền mặt',
                openingBalance: '0',
                creditLimit: null,
                balance: '0',
              },
            ],
          });
        }
        if (url === `/api/workspaces/${WS_ID}/categories`) {
          return jsonResponse({
            categories: [
              {
                id: CAT_COFFEE,
                parentId: null,
                name: 'Cà phê',
                kind: 'expense',
                icon: 'coffee',
                colorToken: 'blue',
              },
            ],
          });
        }
        if (
          method === 'GET' &&
          url.startsWith(`/api/workspaces/${WS_ID}/transactions`)
        ) {
          if (url.includes('from=2026-10')) {
            return jsonResponse({ days: [] });
          }
          if (holdPostDeleteGet) {
            return new Promise<Response>((resolve) => {
              resolvePostDeleteGet = resolve;
            });
          }
          monthGetCount += 1;
          if (monthGetCount === 1) {
            return jsonResponse({
              days: [
                {
                  date: '2026-11-26',
                  income: '0',
                  expense: '85000',
                  transactions: [row35k, item2],
                },
              ],
            });
          }
          if (monthGetCount === 2) {
            // Intervening read observes edited 60k row from another session!
            return jsonResponse({
              days: [
                {
                  date: '2026-11-26',
                  income: '0',
                  expense: '110000',
                  transactions: [row60kEdited, item2],
                },
              ],
            });
          }
          // Second scenario: intervening read observes 70k row from another session!
          return jsonResponse({
            days: [
              {
                date: '2026-11-26',
                income: '0',
                expense: '120000',
                transactions: [row70kRestored, item2],
              },
            ],
          });
        }
        if (
          method === 'DELETE' &&
          url === `/api/workspaces/${WS_ID}/transactions/${TX_1}`
        ) {
          return new Promise<Response>((resolve) => {
            resolveHeldDelete = resolve;
          });
        }
        if (
          method === 'POST' &&
          url === `/api/workspaces/${WS_ID}/transactions/${TX_1}/undo`
        ) {
          undoCount += 1;
          return jsonResponse(row60kEdited, 200);
        }
        return jsonResponse({ code: 'NOT_FOUND', message: 'Not found' }, 404);
      }),
    );

    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const router = createAppRouter(
      createMemoryHistory({ initialEntries: ['/transactions'] }),
    );
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(<App router={router} queryClient={queryClient} />);
    await user.click(await screen.findByText('Cà phê sáng'));

    // Start DELETE (held), then let S03 observe the intervening 60k edit via month switch -> back.
    await user.click(
      await screen.findByRole('button', { name: 'Xóa giao dịch' }),
    );
    await waitFor(() => expect(resolveHeldDelete).toBeDefined());

    await user.click(screen.getByRole('button', { name: 'Tháng trước' }));
    await user.click(screen.getByRole('button', { name: 'Tháng sau' }));
    await screen.findByText('Cà phê đã sửa');

    // Commit DELETE (204) while post-DELETE reconciliation GET is held ->
    // row MUST disappear from S03, totals MUST update (110.000 -> 50.000), AND Hoàn tác MUST be available!
    holdPostDeleteGet = true;
    resolveHeldDelete(new Response(null, { status: 204 }));
    const undoBtn = await screen.findByRole('button', { name: 'Hoàn tác' });
    await waitFor(() => expect(screen.queryByText('Cà phê đã sửa')).toBeNull());
    expect(screen.queryByText(/60\.000/)).toBeNull();
    expect(screen.queryByText(/110\.000/)).toBeNull();
    expect(screen.getAllByText(/50\.000/).length).toBeGreaterThan(0);

    await user.click(undoBtn);
    await waitFor(() => expect(undoCount).toBe(1));
    await screen.findByText('Đã khôi phục giao dịch');
    expect(screen.getAllByText('Cà phê đã sửa').length).toBeGreaterThan(0);
    expect(screen.getAllByText(/60\.000/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/110\.000/).length).toBeGreaterThan(0);

    // Also verify when reconciliation observes a genuinely newer restore (row still present),
    // the row becomes visible again and the stale Hoàn tác toast cannot fire /undo!
    holdPostDeleteGet = false;
    await user.click(screen.getByText('Cà phê đã sửa'));
    await user.click(
      await screen.findByRole('button', { name: 'Xóa giao dịch' }),
    );
    await waitFor(() => expect(resolveHeldDelete).toBeDefined());

    // Trigger another read observing 70k before DELETE 204, then hold reconciliation GET after DELETE 204.
    await user.click(screen.getByRole('button', { name: 'Tháng trước' }));
    await user.click(screen.getByRole('button', { name: 'Tháng sau' }));
    await screen.findByText('Cà phê 70k');

    holdPostDeleteGet = true;
    resolveHeldDelete(new Response(null, { status: 204 }));
    const undoBtn2 = await screen.findByRole('button', { name: 'Hoàn tác' });
    await waitFor(() => expect(screen.queryByText('Cà phê 70k')).toBeNull());
    expect(screen.queryByText(/120\.000/)).toBeNull();

    // Reconciliation GET observes row70kRestored STILL present (genuinely newer restore on server) ->
    // row becomes visible again in S03 with 70.000₫ (120.000₫ total), and clicking stale Hoàn tác sends 0 requests!
    await waitFor(() => expect(resolvePostDeleteGet).toBeTruthy());
    resolvePostDeleteGet!(
      jsonResponse({
        days: [
          {
            date: '2026-11-26',
            income: '0',
            expense: '120000',
            transactions: [row70kRestored, item2],
          },
        ],
      }),
    );
    await screen.findByText('Cà phê 70k');
    expect(screen.getAllByText(/70\.000/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/120\.000/).length).toBeGreaterThan(0);

    await user.click(undoBtn2);
    expect(undoCount).toBe(1);
  });

  it('evicts stale month copy when S01 confirms absence after conflicted DELETE 204 so S03->S01->S03 keeps row absent and Undo restores edited row intact (R13-1)', async () => {
    const { item2 } = makeFixtures();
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
      source: 'manual',
    };
    const row60kEdited = {
      ...row35k,
      amount: '60000',
      title: 'Cà phê đã sửa',
      split: { totalAmount: '120000', peopleCount: 2, myShare: '60000' },
    };

    let monthGetCount = 0;
    let resolveHeldDelete!: (res: Response) => void;
    let holdMonthRefetch = false;
    let overviewDeletedOnServer = false;
    let undoCount = 0;

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = typeof input === 'string' ? input : input.toString();
        const method = init?.method ?? 'GET';
        if (url === '/api/workspaces') {
          return jsonResponse({
            workspaces: [
              {
                id: WS_ID,
                name: 'Cá nhân',
                currency: 'VND',
                timezone: 'Asia/Ho_Chi_Minh',
                monthStartDay: 1,
                role: 'owner',
              },
            ],
          });
        }
        if (url === `/api/workspaces/${WS_ID}/wallets`) {
          return jsonResponse({
            wallets: [
              {
                id: CASH_ID,
                type: 'cash',
                name: 'Tiền mặt',
                openingBalance: '0',
                creditLimit: null,
                balance: '0',
              },
            ],
          });
        }
        if (url === `/api/workspaces/${WS_ID}/categories`) {
          return jsonResponse({
            categories: [
              {
                id: CAT_COFFEE,
                parentId: null,
                name: 'Cà phê',
                kind: 'expense',
                icon: 'coffee',
                colorToken: 'blue',
              },
            ],
          });
        }
        if (url === `/api/workspaces/${WS_ID}/overview`) {
          return jsonResponse({
            totalAssets: '500000',
            monthIncome: '0',
            monthExpense: overviewDeletedOnServer ? '50000' : '110000',
            todayTransactions: overviewDeletedOnServer
              ? [item2]
              : [row60kEdited, item2],
          });
        }
        if (
          method === 'GET' &&
          url.startsWith(`/api/workspaces/${WS_ID}/transactions`)
        ) {
          if (url.includes('from=2026-10')) {
            return jsonResponse({ days: [] });
          }
          if (holdMonthRefetch) {
            return new Promise<Response>(() => {});
          }
          monthGetCount += 1;
          if (monthGetCount === 1) {
            return jsonResponse({
              days: [
                {
                  date: '2026-11-26',
                  income: '0',
                  expense: '85000',
                  transactions: [row35k, item2],
                },
              ],
            });
          }
          return jsonResponse({
            days: [
              {
                date: '2026-11-26',
                income: '0',
                expense: '110000',
                transactions: [row60kEdited, item2],
              },
            ],
          });
        }
        if (
          method === 'DELETE' &&
          url === `/api/workspaces/${WS_ID}/transactions/${TX_1}`
        ) {
          return new Promise<Response>((resolve) => {
            resolveHeldDelete = resolve;
          });
        }
        if (
          method === 'POST' &&
          url === `/api/workspaces/${WS_ID}/transactions/${TX_1}/undo`
        ) {
          undoCount += 1;
          return jsonResponse(row60kEdited, 200);
        }
        return jsonResponse({ code: 'NOT_FOUND', message: 'Not found' }, 404);
      }),
    );

    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const router = createAppRouter(
      createMemoryHistory({ initialEntries: ['/transactions'] }),
    );
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(<App router={router} queryClient={queryClient} />);
    await user.click(await screen.findByText('Cà phê sáng'));

    // 1. Start DELETE (held), then S03 observes intervening 60k edit.
    await user.click(
      await screen.findByRole('button', { name: 'Xóa giao dịch' }),
    );
    await waitFor(() => expect(resolveHeldDelete).toBeDefined());

    await user.click(screen.getByRole('button', { name: 'Tháng trước' }));
    await user.click(screen.getByRole('button', { name: 'Tháng sau' }));
    await screen.findByText('Cà phê đã sửa');

    // 2. Navigate to S01 while DELETE is still held, hold S03 month refetch, then commit DELETE (204)
    // and let S01 overview confirm TX_1's absence!
    holdMonthRefetch = true;
    overviewDeletedOnServer = true;
    await user.click(screen.getAllByRole('link', { name: 'Tổng quan' })[0]!);
    await waitFor(() => expect(router.state.location.pathname).toBe('/'));

    resolveHeldDelete(new Response(null, { status: 204 }));
    const undoBtn = await screen.findByRole('button', { name: 'Hoàn tác' });
    // Ensure S01 settled with item2 only (no TX_1).
    await screen.findByText('Bún bò');
    expect(screen.queryByText('Cà phê đã sửa')).toBeNull();

    // 3. Return to S03 while S03's month refetch is STILL held ->
    // TX_1 must stay evicted from list, detail, and totals (50.000₫, no 60.000₫/110.000₫)!
    await user.click(screen.getAllByRole('link', { name: 'Giao dịch' })[0]!);
    await waitFor(() =>
      expect(router.state.location.pathname).toBe('/transactions'),
    );
    await screen.findByText('Bún bò');
    expect(screen.queryByText('Cà phê đã sửa')).toBeNull();
    expect(screen.queryByText(/60\.000/)).toBeNull();
    expect(screen.queryByText(/110\.000/)).toBeNull();
    expect(
      screen.queryByRole('region', { name: 'Chi tiết giao dịch' }),
    ).toBeNull();
    expect(screen.getAllByText(/50\.000/).length).toBeGreaterThan(0);

    // 4. Click Hoàn tác -> restores the edited 60k row + split intact!
    await user.click(undoBtn);
    await waitFor(() => expect(undoCount).toBe(1));
    await screen.findByText('Đã khôi phục giao dịch');
    expect(screen.getAllByText('Cà phê đã sửa').length).toBeGreaterThan(0);
    expect(screen.getAllByText(/60\.000/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/110\.000/).length).toBeGreaterThan(0);
  });
});
