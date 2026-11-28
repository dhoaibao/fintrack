import { QueryClient } from '@tanstack/react-query';
import { createMemoryHistory } from '@tanstack/react-router';
import { render, screen, waitFor } from '@testing-library/react';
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
const BANK_ID = '22222222-2222-4222-8222-222222222223';
const CAT_COFFEE = '33333333-3333-4333-8333-333333333331';
const TX_1 = '44444444-4444-4444-8444-444444444441';

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function mockOverviewApi(overviewBody: {
  totalAssets: string;
  monthIncome: string;
  monthExpense: string;
  todayTransactions: unknown[];
}) {
  return vi.fn(async (input: RequestInfo | URL) => {
    const url = typeof input === 'string' ? input : input.toString();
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
            balance: '1000000',
          },
          {
            id: BANK_ID,
            type: 'bank',
            name: 'Vietcombank',
            openingBalance: '0',
            creditLimit: null,
            balance: '185400000',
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
      return jsonResponse(overviewBody);
    }
    return jsonResponse({ code: 'NOT_FOUND', message: 'Not found' }, 404);
  });
}

describe('S01 reduced OverviewPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date('2026-11-26T02:00:00Z'));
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

  it('renders total assets, month income/expense, today transactions, and opens transfer form from Chuyển', async () => {
    vi.stubGlobal(
      'fetch',
      mockOverviewApi({
        totalAssets: '186400000',
        monthIncome: '32000000',
        monthExpense: '17440000',
        todayTransactions: [
          {
            id: TX_1,
            kind: 'expense',
            amount: '35000',
            walletId: CASH_ID,
            toWalletId: null,
            categoryId: CAT_COFFEE,
            occurredAt: '2026-11-26T08:15:00+07:00',
            title: 'Highlands Coffee',
            note: null,
            split: null,
            source: 'manual',
          },
        ],
      }),
    );

    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const router = createAppRouter(
      createMemoryHistory({ initialEntries: ['/'] }),
    );
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(<App router={router} queryClient={queryClient} />);

    expect(await screen.findByText('Tổng tài sản')).toBeTruthy();
    expect(screen.getAllByText(/186\.400\.000/).length).toBeGreaterThanOrEqual(
      1,
    );
    expect(screen.getAllByText(/32\.000\.000/).length).toBeGreaterThanOrEqual(
      1,
    );
    expect(screen.getAllByText(/17\.440\.000/).length).toBeGreaterThanOrEqual(
      1,
    );
    expect(screen.getByText('Highlands Coffee')).toBeTruthy();

    // Every rendered money amount places ₫ in its own separate span.
    const moneyNodes = Array.from(document.querySelectorAll('[data-money]'));
    expect(moneyNodes.length).toBeGreaterThanOrEqual(4);
    for (const node of moneyNodes) {
      expect(node.querySelector('span')?.textContent).toBe('₫');
    }

    // Link Tất cả goes to /transactions.
    const allLink = screen.getByRole('link', { name: 'Tất cả' });
    expect(allLink.getAttribute('href')).toBe('/transactions');

    // Hero Chuyển button opens the form preselected to Chuyển ví.
    await user.click(screen.getByRole('button', { name: 'Chuyển' }));
    await screen.findByRole('dialog', { name: 'Thêm giao dịch' });
    const transferRadio = screen.getByRole('radio', { name: 'Chuyển ví' });
    expect(transferRadio.getAttribute('aria-checked')).toBe('true');

    await waitFor(() => {
      expect(screen.getByRole('combobox', { name: 'Đến ví' })).toBeTruthy();
    });
  });

  it('renders S08 EmptyTransactions when the month has no income, expense, or today transactions', async () => {
    vi.stubGlobal(
      'fetch',
      mockOverviewApi({
        totalAssets: '0',
        monthIncome: '0',
        monthExpense: '0',
        todayTransactions: [],
      }),
    );

    const router = createAppRouter(
      createMemoryHistory({ initialEntries: ['/'] }),
    );
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(<App router={router} queryClient={queryClient} />);

    expect(await screen.findByText('Tổng tài sản')).toBeTruthy();
    expect(await screen.findByText('Chưa có giao dịch nào')).toBeTruthy();
  });

  it('shows loading skeleton instead of stale overview data on return while fresh overview GET is pending', async () => {
    let overviewGetCount = 0;
    let resolveSecondOverview!: (res: Response) => void;
    const txToday = {
      id: TX_1,
      kind: 'expense',
      amount: '35000',
      walletId: CASH_ID,
      toWalletId: null,
      categoryId: CAT_COFFEE,
      occurredAt: '2026-11-26T08:15:00+07:00',
      title: 'Highlands Coffee',
      note: null,
      split: null,
      source: 'manual',
    };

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
                balance: '-35000',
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
          overviewGetCount += 1;
          if (overviewGetCount === 1) {
            return jsonResponse({
              totalAssets: '-35000',
              monthIncome: '0',
              monthExpense: '35000',
              todayTransactions: [txToday],
            });
          }
          return new Promise<Response>((resolve) => {
            resolveSecondOverview = resolve;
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
                expense: '35000',
                transactions: [txToday],
              },
            ],
          });
        }
        if (
          method === 'PUT' &&
          url === `/api/workspaces/${WS_ID}/transactions/${TX_1}`
        ) {
          return jsonResponse(
            {
              ...txToday,
              occurredAt: '2026-11-25T08:15:00+07:00',
            },
            200,
          );
        }
        return jsonResponse({ code: 'NOT_FOUND', message: 'Not found' }, 404);
      }),
    );

    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const router = createAppRouter(
      createMemoryHistory({ initialEntries: ['/'] }),
    );
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(<App router={router} queryClient={queryClient} />);
    expect(await screen.findByText('Highlands Coffee')).toBeTruthy();

    // Navigate to S03 and move TX_1 out of today (Nov 26 -> Nov 25).
    await user.click(screen.getAllByRole('link', { name: 'Giao dịch' })[0]!);
    await user.click(await screen.findByText('Highlands Coffee'));
    await user.click(await screen.findByRole('button', { name: 'Sửa' }));
    const dateInput = screen.getByLabelText('Ngày');
    await user.clear(dateInput);
    await user.type(dateInput, '2026-11-25');
    await user.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
    await screen.findByText('Đã cập nhật giao dịch');

    // Return to Overview while fresh GET /overview is held -> shows skeleton, never stale Highlands Coffee under today.
    await user.click(screen.getAllByRole('link', { name: 'Tổng quan' })[0]!);
    await waitFor(() => expect(resolveSecondOverview).toBeDefined());
    expect(screen.getByLabelText('Đang tải tổng quan')).toBeTruthy();
    expect(screen.queryByText('Highlands Coffee')).toBeNull();

    // Resolve fresh GET /overview -> renders authoritative empty today state.
    resolveSecondOverview(
      jsonResponse({
        totalAssets: '-35000',
        monthIncome: '0',
        monthExpense: '35000',
        todayTransactions: [],
      }),
    );
    expect(
      await screen.findByText('Hôm nay chưa có giao dịch nào.'),
    ).toBeTruthy();
  });
});
