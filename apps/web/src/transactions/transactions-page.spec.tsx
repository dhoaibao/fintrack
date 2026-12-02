import { QueryClient } from '@tanstack/react-query';
import { createMemoryHistory } from '@tanstack/react-router';
import { render, screen, waitFor, within } from '@testing-library/react';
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
const CAT_FOOD = '33333333-3333-4333-8333-333333333331';
const CAT_COFFEE = '33333333-3333-4333-8333-333333333332';
const CAT_SALARY = '33333333-3333-4333-8333-333333333333';
const TX_1 = '44444444-4444-4444-8444-444444444441';
const TX_2 = '44444444-4444-4444-8444-444444444442';
const TX_3 = '44444444-4444-4444-8444-444444444443';

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function setupApiMock(daysOverride?: unknown[]) {
  const defaultDays = daysOverride ?? [
    {
      date: '2026-11-26',
      income: '0',
      expense: '140000',
      transactions: [
        {
          id: TX_1,
          kind: 'expense',
          amount: '105000',
          walletId: CASH_ID,
          toWalletId: null,
          categoryId: CAT_FOOD,
          occurredAt: '2026-11-26T19:05:00+07:00',
          title: 'Lẩu Manwah',
          note: 'Liên hoan cuối tháng',
          split: {
            totalAmount: '420000',
            peopleCount: 4,
            myShare: '105000',
          },
          source: 'manual',
        },
        {
          id: TX_2,
          kind: 'expense',
          amount: '35000',
          walletId: CASH_ID,
          toWalletId: null,
          categoryId: CAT_COFFEE,
          occurredAt: '2026-11-26T08:15:00+07:00',
          title: null,
          note: null,
          split: null,
          source: 'manual',
        },
      ],
    },
    {
      date: '2026-11-25',
      income: '28000000',
      expense: '0',
      transactions: [
        {
          id: TX_3,
          kind: 'income',
          amount: '28000000',
          walletId: BANK_ID,
          toWalletId: null,
          categoryId: CAT_SALARY,
          occurredAt: '2026-11-25T08:30:00+07:00',
          title: null,
          note: null,
          split: null,
          source: 'manual',
        },
      ],
    },
  ];

  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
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
            balance: '-140000',
          },
          {
            id: BANK_ID,
            type: 'bank',
            name: 'Vietcombank',
            openingBalance: '0',
            creditLimit: null,
            balance: '28000000',
          },
        ],
      });
    }
    if (url === `/api/workspaces/${WS_ID}/categories`) {
      return jsonResponse({
        categories: [
          {
            id: CAT_FOOD,
            parentId: null,
            name: 'Ăn uống',
            kind: 'expense',
            icon: 'utensils',
            colorToken: 'blue',
          },
          {
            id: CAT_COFFEE,
            parentId: CAT_FOOD,
            name: 'Cà phê',
            kind: 'expense',
            icon: 'coffee',
            colorToken: 'blue',
          },
          {
            id: CAT_SALARY,
            parentId: null,
            name: 'Lương',
            kind: 'income',
            icon: 'briefcase',
            colorToken: 'green',
          },
        ],
      });
    }
    if (url.startsWith(`/api/workspaces/${WS_ID}/transactions`)) {
      return jsonResponse({ days: defaultDays });
    }
    return jsonResponse({ code: 'NOT_FOUND', message: 'Not found' }, 404);
  });

  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

describe('S03 TransactionsPage', () => {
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

  it('groups by day with Hôm nay/Hôm qua labels, falls back to category name when title is null, filters by kind, and opens detail panel', async () => {
    setupApiMock();
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const router = createAppRouter(
      createMemoryHistory({ initialEntries: ['/transactions'] }),
    );
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(<App router={router} queryClient={queryClient} />);

    expect(await screen.findByText('Hôm nay · 26/11')).toBeTruthy();
    expect(screen.getByText('Hôm qua · 25/11')).toBeTruthy();
    expect(screen.getByText('Lẩu Manwah')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Lương/ })).toBeTruthy();

    // Every rendered money amount (including day net totals) places ₫ in a separate span.
    const moneyNodes = Array.from(document.querySelectorAll('[data-money]'));
    expect(moneyNodes.length).toBeGreaterThanOrEqual(5);
    for (const node of moneyNodes) {
      expect(node.querySelector('span')?.textContent).toBe('₫');
    }

    // Desktop Thu card (bg-tint-green-bg) uses tint-safe success-fg currency rather than ink-500.
    const thuTotalNodes = screen.getAllByText(/\+28\.000\.000/);
    const thuCardMoney = thuTotalNodes
      .map((el) => el.closest('[data-money]'))
      .find((el) => el?.className.includes('text-legacy-h2'));
    expect(thuCardMoney?.querySelector('span')?.className.split(' ')).toContain(
      'text-success-fg',
    );

    // Filter by Thu -> only Lương stays visible.
    const thuChip = screen.getByRole('button', { name: /^Thu/ });
    await user.click(thuChip);
    expect(screen.queryByText('Lẩu Manwah')).toBeNull();
    expect(screen.getByRole('button', { name: /Lương/ })).toBeTruthy();

    // Reset to Tất cả, then select Lẩu Manwah to open desktop detail panel.
    await user.click(screen.getByRole('button', { name: /^Tất cả/ }));
    await user.click(screen.getByText('Lẩu Manwah'));

    await waitFor(() => {
      expect(router.state.location.search).toEqual({ tx: TX_1 });
    });
    const detailRegion = screen.getByRole('region', {
      name: 'Chi tiết giao dịch',
    });
    expect(detailRegion).toBeTruthy();
    expect(detailRegion.className.split(' ')).toContain('lg:col-span-4');
    expect(screen.getByText('4 người · tổng')).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Đóng chi tiết' }));
    await waitFor(() => {
      expect(router.state.location.search).toEqual({});
    });
  });

  it('tags a recurring row "Định kỳ" and leaves a manual row untagged', async () => {
    const row = {
      kind: 'expense',
      amount: '260000',
      walletId: BANK_ID,
      toWalletId: null,
      categoryId: CAT_FOOD,
      occurredAt: '2026-11-26T00:00:00+07:00',
      split: null,
    };
    setupApiMock([
      {
        date: '2026-11-26',
        income: '0',
        expense: '520000',
        transactions: [
          {
            ...row,
            id: TX_1,
            title: 'Netflix',
            note: null,
            source: 'recurring',
          },
          {
            ...row,
            id: TX_2,
            title: 'Tiền điện',
            note: 'Trả tay',
            source: 'manual',
          },
        ],
      },
    ]);
    const router = createAppRouter(
      createMemoryHistory({ initialEntries: ['/transactions'] }),
    );
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(<App router={router} queryClient={queryClient} />);

    await screen.findByText('Netflix');
    // The header link says "Định kỳ" too, so only the spans are tags.
    const tags = screen.getAllByText('Định kỳ', { selector: 'span' });
    expect(tags.length).toBeGreaterThan(0);
    for (const tag of tags) {
      // The tag of S-Tx-Desktop and S-Tx-Mobile: 20px, full radius, gray.
      expect(tag.className.split(' ')).toEqual(
        expect.arrayContaining([
          'h-5',
          'px-[7px]',
          'rounded-full',
          'bg-ink-100',
          'text-ink-600',
          'text-[11px]',
          'font-semibold',
        ]),
      );
      expect(tag.closest('button')?.textContent).toContain('Netflix');
    }
    expect(
      screen.getByRole('button', { name: /Tiền điện/ }).textContent,
    ).not.toContain('Định kỳ');
    expect(screen.queryByText('AI')).toBeNull();
  });

  it.each([
    ['a wide screen', false, 'Định kỳ'],
    ['a phone', true, 'Giao dịch định kỳ'],
  ])('links to the rule screen on %s', async (_where, phone, name) => {
    setupApiMock();
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: phone && query === '(max-width: 1023px)',
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const router = createAppRouter(
      createMemoryHistory({ initialEntries: ['/transactions'] }),
    );
    render(
      <App
        router={router}
        queryClient={
          new QueryClient({ defaultOptions: { queries: { retry: false } } })
        }
      />,
    );

    // The sidebar has a "Định kỳ" too.
    const link = await within(await screen.findByRole('main')).findByRole(
      'link',
      { name },
    );
    expect(link.getAttribute('href')).toBe('/transactions/recurring');
    await user.click(link);

    await waitFor(() =>
      expect(router.state.location.pathname).toBe('/transactions/recurring'),
    );
  });

  it('changes month bounds when clicking Tháng trước', async () => {
    const fetchMock = setupApiMock();
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const router = createAppRouter(
      createMemoryHistory({ initialEntries: ['/transactions'] }),
    );
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(<App router={router} queryClient={queryClient} />);
    await screen.findByText('Hôm nay · 26/11');

    await user.click(screen.getByRole('button', { name: 'Tháng trước' }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        `/api/workspaces/${WS_ID}/transactions?from=2026-10-01&to=2026-10-31`,
        expect.anything(),
      );
    });
  });
});
