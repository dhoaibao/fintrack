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

function setupApiMock(
  daysOverride?: unknown[],
  /** Answers the read of the month in place of the days. */
  month?: () => Response | Promise<Response>,
  /** Wallets listed after the two of every test. */
  more: readonly object[] = [],
) {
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
          ...more,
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
    if (url.startsWith(`/api/workspaces/${WS_ID}/transactions?`)) {
      return month ? month() : jsonResponse({ days: defaultDays });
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

    expect(
      await screen.findByRole('heading', {
        name: 'Hôm nay · 26/11 · 2 giao dịch',
      }),
    ).toBeTruthy();
    expect(
      screen.getByRole('heading', { name: 'Hôm qua · 25/11 · 1 giao dịch' }),
    ).toBeTruthy();
    expect(screen.getByText('Lẩu Manwah')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Lương/ })).toBeTruthy();

    // Every rendered money amount (including day net totals) places ₫ in a separate span.
    const moneyNodes = Array.from(document.querySelectorAll('[data-money]'));
    expect(moneyNodes.length).toBeGreaterThanOrEqual(5);
    for (const node of moneyNodes) {
      expect(node.querySelector('span')?.textContent).toBe('₫');
    }

    // The figure of the Thu card is green, with a muted ₫.
    const thuCardMoney = screen
      .getAllByText(/\+28\.000\.000/)
      .map((el) => el.closest('[data-money]'))
      .find((el) => el?.className.includes('text-amount'));
    expect(thuCardMoney?.className.split(' ')).toContain('text-success');
    expect(thuCardMoney?.querySelector('span')?.className.split(' ')).toContain(
      'text-text-muted',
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
    expect(detailRegion.parentElement!.className.split(' ')).toContain(
      'lg:grid-cols-[minmax(0,1fr)_340px]',
    );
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
      // The tag of S03-Tx-Desktop: 18px, on the soft primary.
      expect(tag.className.split(' ')).toEqual(
        expect.arrayContaining([
          'h-4.5',
          'px-2',
          'rounded-badge',
          'bg-primary-soft',
          'text-primary',
          'text-caption',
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
    ['a wide screen', false],
    ['a phone', true],
  ])('leads to the rule screen by its tab on %s', async (_where, phone) => {
    setupApiMock();
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: phone && query.startsWith('(max-width'),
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

    // The tabs of ADR-084, at every width; the header has no other way.
    const tabs = within(
      await within(await screen.findByRole('main')).findByRole('navigation', {
        name: 'Giao dịch',
      }),
    );
    expect(tabs.getAllByRole('link').map((link) => link.textContent)).toEqual([
      'Giao dịch',
      'Định kỳ',
    ]);
    expect(
      tabs
        .getByRole('link', { name: 'Giao dịch' })
        .getAttribute('aria-current'),
    ).toBe('page');
    expect(
      within(screen.getByRole('main')).queryByRole('link', {
        name: 'Giao dịch định kỳ',
      }),
    ).toBeNull();
    const link = tabs.getByRole('link', { name: 'Định kỳ' });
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
    await screen.findByRole('heading', { name: /^Hôm nay · 26\/11/ });

    await user.click(screen.getByRole('button', { name: 'Tháng trước' }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        `/api/workspaces/${WS_ID}/transactions?from=2026-10-01&to=2026-10-31`,
        expect.anything(),
      );
    });
  });
});

describe('S03 filters, widths, and states', () => {
  const setWidth = (width: number) =>
    Object.defineProperty(window, 'innerWidth', {
      value: width,
      writable: true,
      configurable: true,
    });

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
    setWidth(1024);
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  function open(width = 1440) {
    setWidth(width);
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
    return userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
  }

  const main = () => within(screen.getByRole('main'));
  const button = (name: string | RegExp) =>
    main().getByRole('button', { name });
  const filterLayer = () => screen.findByRole('dialog', { name: 'Lọc' });

  it('shows the month with its counts and three figures', async () => {
    setupApiMock();
    open();

    expect(
      await screen.findByText('Tháng 11/2026 · 3 giao dịch trên 2 ví'),
    ).toBeTruthy();
    expect(screen.getByText('Thu tháng 11')).toBeTruthy();
    expect(screen.getByText('Chi tháng 11')).toBeTruthy();
    expect(screen.getByText('Chênh lệch')).toBeTruthy();
    expect(screen.getByText('Thu trừ chi trong tháng')).toBeTruthy();
    expect(main().queryByRole('button', { name: /^Thông báo/ })).toBeNull();

    await userEvent
      .setup({ advanceTimers: vi.advanceTimersByTime })
      .click(button('Tìm kiếm'));
    expect(
      await screen.findByRole('dialog', { name: 'Tìm nhanh' }),
    ).toBeTruthy();
  });

  it('narrows the rows by category, and takes the filter away again', async () => {
    setupApiMock();
    const user = open();
    await screen.findByText('Lẩu Manwah');

    await user.click(button('Lọc'));
    const layer = await filterLayer();
    expect(
      within(layer).getByRole('button', { name: 'Áp dụng · 3 giao dịch' }),
    ).toBeTruthy();
    await user.click(within(layer).getByRole('checkbox', { name: /Cà phê/ }));
    await user.click(
      within(layer).getByRole('button', { name: 'Áp dụng · 1 giao dịch' }),
    );

    expect(screen.queryByText('Lẩu Manwah')).toBeNull();
    expect(button('Lọc · 1')).toBeTruthy();
    expect(button(/^Tất cả/).textContent).toBe('Tất cả1');
    // The figures stay those of the whole month.
    expect(
      screen.getByText('Tháng 11/2026 · 3 giao dịch trên 2 ví'),
    ).toBeTruthy();

    await user.click(button('Xóa lọc Cà phê'));
    expect(screen.getByText('Lẩu Manwah')).toBeTruthy();
    expect(button('Lọc')).toBeTruthy();
  });

  it('neither counts nor offers an archived wallet', async () => {
    setupApiMock(undefined, undefined, [
      {
        id: 'abcdef00-0000-4000-8000-0000000000ff',
        type: 'ewallet',
        name: 'Ví đóng',
        openingBalance: '0',
        creditLimit: null,
        balance: '0',
        archivedAt: '2026-11-01T00:00:00.000Z',
      },
    ]);
    const user = open();
    await screen.findByText('Lẩu Manwah');

    expect(
      screen.getByText('Tháng 11/2026 · 3 giao dịch trên 2 ví'),
    ).toBeTruthy();
    await user.click(button('Lọc'));
    const layer = await filterLayer();
    expect(
      within(layer).getByRole('button', { name: 'Tiền mặt' }),
    ).toBeTruthy();
    expect(within(layer).queryByRole('button', { name: 'Ví đóng' })).toBeNull();
  });

  it('narrows by wallet and amount, and "Xem tất cả" clears them with the kind', async () => {
    setupApiMock();
    const user = open();
    await screen.findByText('Lẩu Manwah');

    await user.click(button('Lọc'));
    const layer = await filterLayer();
    await user.click(within(layer).getByRole('button', { name: 'Tiền mặt' }));
    await user.type(within(layer).getByRole('textbox', { name: 'Từ' }), '100k');
    await user.click(
      within(layer).getByRole('button', { name: 'Áp dụng · 1 giao dịch' }),
    );
    expect(screen.getByText('Lẩu Manwah')).toBeTruthy();
    expect(button('Lọc · 2')).toBeTruthy();
    expect(button('Xóa lọc Từ 100.000 ₫')).toBeTruthy();

    await user.click(button(/^Thu/));
    expect(screen.getByText('Không có giao dịch thuộc nhóm này')).toBeTruthy();
    await user.click(button('Xem tất cả'));

    expect(screen.getByText('Lẩu Manwah')).toBeTruthy();
    expect(button('Lọc')).toBeTruthy();
    expect(button(/^Tất cả/).getAttribute('aria-pressed')).toBe('true');
  });

  it('keeps no amount text that was cleared or never applied', async () => {
    setupApiMock();
    const user = open();
    await screen.findByText('Lẩu Manwah');
    const from = async () =>
      within(await filterLayer()).getByRole<HTMLInputElement>('textbox', {
        name: 'Từ',
      });

    await user.click(button('Lọc'));
    await user.type(await from(), 'abc');
    await user.tab();
    await user.click(
      within(await filterLayer()).getByRole('button', { name: 'Xóa lọc' }),
    );
    expect((await from()).value).toBe('');

    await user.type(await from(), '50k');
    await user.keyboard('{Escape}');
    await user.click(button('Lọc'));
    expect((await from()).value).toBe('');
  });

  it('has a header of its own on a phone, two figures, and a full-screen detail', async () => {
    setupApiMock();
    const user = open(390);
    await screen.findByText('Lẩu Manwah');

    expect(button('Tìm kiếm')).toBeTruthy();
    expect(button(/^Thông báo/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Tài khoản' })).toBeNull();
    expect(button('Lọc')).toBeTruthy();
    expect(screen.getByText('Thu tháng 11')).toBeTruthy();
    expect(screen.queryByText('Chênh lệch')).toBeNull();
    expect(screen.queryByText('Số tiền')).toBeNull();

    await user.click(screen.getByText('Lẩu Manwah'));
    const detail = await screen.findByRole('dialog', {
      name: 'Chi tiết giao dịch',
    });
    for (const name of ['Quay lại', 'Sửa giao dịch', 'Sửa', 'Xóa giao dịch']) {
      expect(within(detail).getByRole('button', { name })).toBeTruthy();
    }
  });

  it.each([
    [1023, true],
    [1024, false],
  ])('covers the screen with the detail at %ipx: %s', async (width, full) => {
    setupApiMock();
    const user = open(width);
    await user.click(await screen.findByText('Lẩu Manwah'));

    const found = await screen.findByRole(full ? 'dialog' : 'region', {
      name: 'Chi tiết giao dịch',
    });
    expect(found).toBeTruthy();
  });

  it.each([1440, 390])(
    'keeps its header while the month loads at %ipx',
    async (width) => {
      setupApiMock(undefined, () => new Promise<Response>(() => {}));
      open(width);

      expect(
        await screen.findByRole('status', {
          name: 'Đang tải danh sách giao dịch',
        }),
      ).toBeTruthy();
      expect(screen.getByRole('heading', { name: 'Giao dịch' })).toBeTruthy();
      expect(button('Tìm kiếm')).toBeTruthy();
      expect(screen.queryByText('Thu tháng 11')).toBeNull();
    },
  );

  it('fails the list as one region, and reads it again', async () => {
    let fail = true;
    setupApiMock(undefined, () =>
      fail
        ? jsonResponse({ code: 'INTERNAL_ERROR', message: 'x' }, 500)
        : jsonResponse({ days: [] }),
    );
    const user = open();

    expect(await screen.findByText('Không tải được giao dịch')).toBeTruthy();
    expect(screen.queryByText('Thu tháng 11')).toBeNull();
    // Without a list card the header no longer takes search (ADR-084).
    expect(main().queryByRole('button', { name: 'Tìm kiếm' })).toBeNull();

    fail = false;
    await user.click(button('Thử lại'));
    expect(await screen.findByText('Chưa có giao dịch nào')).toBeTruthy();
    expect(main().queryByRole('button', { name: 'Tìm kiếm' })).toBeNull();
  });

  it.each([
    [1440, 'w-[min(520px,calc(100%-3rem))]'],
    [390, 'rounded-t-sheet'],
  ])('opens the form for its width at %ipx', async (width, mark) => {
    setupApiMock();
    const user = open(width);
    await screen.findByText('Lẩu Manwah');

    await user.click(
      screen.getAllByRole('button', { name: 'Thêm giao dịch' })[0]!,
    );

    const form = await screen.findByRole('dialog', { name: 'Thêm giao dịch' });
    expect(form.className.split(' ')).toContain(mark);
    expect(
      within(form).getByRole('radiogroup', { name: 'Loại giao dịch' }),
    ).toBeTruthy();
    const actions = within(form)
      .getAllByRole('button')
      .map((each) => each.textContent)
      .filter((text) => text === 'Hủy' || text === 'Lưu giao dịch');
    expect(actions).toEqual(['Hủy', 'Lưu giao dịch']);
  });
});
