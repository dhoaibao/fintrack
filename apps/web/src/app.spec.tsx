import { QueryClient } from '@tanstack/react-query';
import { createMemoryHistory } from '@tanstack/react-router';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useEffect, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './app.js';
import { createAppRouter } from './routes.js';

const useSessionMock = vi.fn();

const signOutMock = vi.fn();

vi.mock('./lib/auth-client.js', () => ({
  authClient: {
    useSession: () => useSessionMock(),
    signIn: { email: vi.fn() },
    signUp: { email: vi.fn() },
    signOut: (...args: unknown[]) => signOutMock(...args),
    sendVerificationEmail: vi.fn(),
  },
}));

describe('App routing and session guard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    signOutMock.mockResolvedValue({ data: { success: true }, error: null });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('redirects signed-out visitors from /transactions to /sign-in', async () => {
    useSessionMock.mockReturnValue({
      data: null,
      isPending: false,
      isRefetching: false,
      error: null,
    });

    const router = createAppRouter(
      createMemoryHistory({ initialEntries: ['/transactions'] }),
    );
    render(<App router={router} />);

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/sign-in');
    });
    expect(
      await screen.findByRole('heading', { name: 'Đăng nhập' }),
    ).toBeTruthy();
  });

  it('renders a loading skeleton while the session is pending', async () => {
    useSessionMock.mockReturnValue({
      data: null,
      isPending: true,
      isRefetching: false,
      error: null,
    });

    const router = createAppRouter(
      createMemoryHistory({ initialEntries: ['/'] }),
    );
    render(<App router={router} />);

    const main = await screen.findByLabelText('Đang tải phiên đăng nhập');
    const placeholders = [...main.querySelectorAll('[aria-hidden="true"]')];
    // A header bar over one block, both drawn as cards.
    expect(
      placeholders.map((item) =>
        item.className.split(' ').filter((name) => /^(h-|rounded-)/.test(name)),
      ),
    ).toEqual([
      ['h-14', 'rounded-card'],
      ['h-[340px]', 'rounded-card'],
    ]);
  });

  it('clears cached workspace data and pending undo toasts across account switches without page reload', async () => {
    const WS_A = '11111111-1111-4111-8111-111111111111';
    const WS_B = '11111111-1111-4111-8111-111111111112';
    const WALLET_A = '22222222-2222-4222-8222-222222222221';
    const WALLET_B = '22222222-2222-4222-8222-222222222222';
    const CAT_A = '33333333-3333-4333-8333-333333333331';
    const CAT_B = '33333333-3333-4333-8333-333333333332';
    const TX_A = '44444444-4444-4444-8444-444444444441';
    const TX_B = '44444444-4444-4444-8444-444444444442';

    let currentUser: { id: string; name: string; email: string } | null = {
      id: 'user-a',
      name: 'User A',
      email: 'a@example.com',
    };
    const listeners = new Set<() => void>();
    const setSessionUser = (
      next: { id: string; name: string; email: string } | null,
    ) => {
      currentUser = next;
      for (const listener of listeners) listener();
    };

    useSessionMock.mockImplementation(() => {
      const [, setTick] = useState(0);
      useEffect(() => {
        const listener = () => setTick((n) => n + 1);
        listeners.add(listener);
        return () => {
          listeners.delete(listener);
        };
      }, []);
      return {
        data: currentUser ? { user: currentUser } : null,
        isPending: false,
        isRefetching: false,
        error: null,
      };
    });

    const fetchMock = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = typeof input === 'string' ? input : input.toString();
        const method = init?.method ?? 'GET';
        const isA = currentUser?.id === 'user-a';

        if (url === '/api/workspaces') {
          return new Response(
            JSON.stringify({
              workspaces: [
                {
                  id: isA ? WS_A : WS_B,
                  name: isA ? 'WS A' : 'WS B',
                  currency: 'VND',
                  timezone: 'Asia/Ho_Chi_Minh',
                  monthStartDay: 1,
                  role: 'owner',
                },
              ],
            }),
            { status: 200 },
          );
        }
        if (url.endsWith('/wallets')) {
          return new Response(
            JSON.stringify({
              wallets: [
                {
                  id: isA ? WALLET_A : WALLET_B,
                  type: 'cash',
                  name: isA ? 'Ví A' : 'Ví B',
                  openingBalance: '0',
                  creditLimit: null,
                  balance: '0',
                },
              ],
            }),
            { status: 200 },
          );
        }
        if (url.endsWith('/categories')) {
          return new Response(
            JSON.stringify({
              categories: [
                {
                  id: isA ? CAT_A : CAT_B,
                  parentId: null,
                  name: 'Cà phê',
                  kind: 'expense',
                  icon: 'coffee',
                  colorToken: 'blue',
                },
              ],
            }),
            { status: 200 },
          );
        }
        if (method === 'GET' && url.includes('/transactions?')) {
          return new Response(
            JSON.stringify({
              days: [
                {
                  date: '2026-11-26',
                  income: '0',
                  expense: '35000',
                  transactions: [
                    {
                      id: isA ? TX_A : TX_B,
                      kind: 'expense',
                      amount: '35000',
                      walletId: isA ? WALLET_A : WALLET_B,
                      toWalletId: null,
                      categoryId: isA ? CAT_A : CAT_B,
                      occurredAt: '2026-11-26T08:15:00+07:00',
                      title: isA ? 'Giao dịch bí mật A' : 'Giao dịch của B',
                      note: null,
                      split: null,
                      source: 'manual',
                    },
                  ],
                },
              ],
            }),
            { status: 200 },
          );
        }
        if (method === 'DELETE') {
          return new Response(null, { status: 204 });
        }
        return new Response(JSON.stringify({ days: [] }), { status: 200 });
      },
    );
    vi.stubGlobal('fetch', fetchMock);

    const user = userEvent.setup();
    const router = createAppRouter(
      createMemoryHistory({ initialEntries: ['/transactions'] }),
    );
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(<App router={router} queryClient={queryClient} />);
    await screen.findByText('Giao dịch bí mật A', {}, { timeout: 3000 });

    // Trigger an undo toast under User A.
    await user.click(screen.getByText('Giao dịch bí mật A'));
    await user.click(
      await screen.findByRole('button', { name: 'Xóa giao dịch' }),
    );
    await screen.findByRole('button', { name: 'Hoàn tác' });

    // Sign out -> switches to /sign-in, then sign in as User B in the same tab.
    await act(async () => {
      setSessionUser(null);
    });
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/sign-in');
    });
    expect(screen.queryByRole('button', { name: 'Hoàn tác' })).toBeNull();

    await act(async () => {
      setSessionUser({ id: 'user-b', name: 'User B', email: 'b@example.com' });
    });
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/');
    });
    await user.click(screen.getAllByRole('link', { name: 'Giao dịch' })[0]!);

    expect(await screen.findByText('Giao dịch của B')).toBeTruthy();
    expect(screen.queryByText('Giao dịch bí mật A')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Hoàn tác' })).toBeNull();
    expect(fetchMock).toHaveBeenCalledWith(
      `/api/workspaces/${WS_B}/wallets`,
      expect.anything(),
    );
  });

  it('ignores an unsettled request from User A when switching directly from A to B', async () => {
    const WS_A = '11111111-1111-4111-8111-111111111111';
    const WS_B = '11111111-1111-4111-8111-111111111112';
    const WALLET_A = '22222222-2222-4222-8222-222222222221';
    const WALLET_B = '22222222-2222-4222-8222-222222222222';
    const CAT_A = '33333333-3333-4333-8333-333333333331';
    const CAT_B = '33333333-3333-4333-8333-333333333332';
    const TX_A = '44444444-4444-4444-8444-444444444441';
    const TX_B = '44444444-4444-4444-8444-444444444442';

    let currentUser: { id: string; name: string; email: string } = {
      id: 'user-a',
      name: 'User A',
      email: 'a@example.com',
    };
    const listeners = new Set<() => void>();
    let resolveDelayedTxA!: (res: Response) => void;

    useSessionMock.mockImplementation(() => {
      const [, setTick] = useState(0);
      useEffect(() => {
        const listener = () => setTick((n) => n + 1);
        listeners.add(listener);
        return () => {
          listeners.delete(listener);
        };
      }, []);
      return {
        data: { user: currentUser },
        isPending: false,
        isRefetching: false,
        error: null,
      };
    });

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = typeof input === 'string' ? input : input.toString();
        if (url === '/api/workspaces') {
          const isA = currentUser.id === 'user-a';
          return new Response(
            JSON.stringify({
              workspaces: [
                {
                  id: isA ? WS_A : WS_B,
                  name: isA ? 'WS A' : 'WS B',
                  currency: 'VND',
                  timezone: 'Asia/Ho_Chi_Minh',
                  monthStartDay: 1,
                  role: 'owner',
                },
              ],
            }),
            { status: 200 },
          );
        }
        if (url.endsWith('/wallets')) {
          const isA = url.includes(WS_A);
          return new Response(
            JSON.stringify({
              wallets: [
                {
                  id: isA ? WALLET_A : WALLET_B,
                  type: 'cash',
                  name: isA ? 'Ví A' : 'Ví B',
                  openingBalance: '0',
                  creditLimit: null,
                  balance: '0',
                },
              ],
            }),
            { status: 200 },
          );
        }
        if (url.endsWith('/categories')) {
          const isA = url.includes(WS_A);
          return new Response(
            JSON.stringify({
              categories: [
                {
                  id: isA ? CAT_A : CAT_B,
                  parentId: null,
                  name: 'Cà phê',
                  kind: 'expense',
                  icon: 'coffee',
                  colorToken: 'blue',
                },
              ],
            }),
            { status: 200 },
          );
        }
        if (url.includes(WS_A) && url.includes('/transactions?')) {
          return new Promise<Response>((resolve) => {
            resolveDelayedTxA = resolve;
          });
        }
        if (url.includes(WS_B) && url.includes('/transactions?')) {
          return new Response(
            JSON.stringify({
              days: [
                {
                  date: '2026-11-26',
                  income: '0',
                  expense: '50000',
                  transactions: [
                    {
                      id: TX_B,
                      kind: 'expense',
                      amount: '50000',
                      walletId: WALLET_B,
                      toWalletId: null,
                      categoryId: CAT_B,
                      occurredAt: '2026-11-26T09:00:00+07:00',
                      title: 'Dữ liệu riêng B',
                      note: null,
                      split: null,
                      source: 'manual',
                    },
                  ],
                },
              ],
            }),
            { status: 200 },
          );
        }
        return new Response(JSON.stringify({ days: [] }), { status: 200 });
      }),
    );

    const router = createAppRouter(
      createMemoryHistory({ initialEntries: ['/transactions'] }),
    );
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(<App router={router} queryClient={queryClient} />);
    await waitFor(() => expect(resolveDelayedTxA).toBeDefined());

    // Direct A -> B switch while A's transaction fetch is still in flight.
    await act(async () => {
      currentUser = { id: 'user-b', name: 'User B', email: 'b@example.com' };
      for (const listener of listeners) listener();
    });

    expect(await screen.findByText('Dữ liệu riêng B')).toBeTruthy();

    // Now resolve A's late response -> must never leak into B's view.
    resolveDelayedTxA(
      new Response(
        JSON.stringify({
          days: [
            {
              date: '2026-11-26',
              income: '0',
              expense: '35000',
              transactions: [
                {
                  id: TX_A,
                  kind: 'expense',
                  amount: '35000',
                  walletId: WALLET_A,
                  toWalletId: null,
                  categoryId: CAT_A,
                  occurredAt: '2026-11-26T08:15:00+07:00',
                  title: 'Dữ liệu trễ của A',
                  note: null,
                  split: null,
                  source: 'manual',
                },
              ],
            },
          ],
        }),
        { status: 200 },
      ),
    );

    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.queryByText('Dữ liệu trễ của A')).toBeNull();
    expect(screen.getByText('Dữ liệu riêng B')).toBeTruthy();
  });
});
