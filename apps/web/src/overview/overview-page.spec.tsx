import { QueryClient } from '@tanstack/react-query';
import { createMemoryHistory } from '@tanstack/react-router';
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../app.js';
import { createAppRouter } from '../routes.js';
import { layoutStorageKey } from './layout-store.js';
import {
  CASH_ID,
  DEBT_ID,
  EARLIER,
  INSIGHTS,
  NOW,
  NO_GOALS,
  NO_PLAN,
  OVERVIEW,
  WS_ID,
  json,
  overviewFetch,
  phoneMedia,
  row,
  type Answers,
} from './test-data.js';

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

function signedIn(userId: string) {
  useSessionMock.mockReturnValue({
    data: {
      user: { id: userId, name: 'Minh Anh', email: 'anh@example.com' },
    },
    isPending: false,
    isRefetching: false,
    error: null,
  });
}

function open(answers: Answers = {}) {
  const fetchMock = overviewFetch(answers);
  vi.stubGlobal('fetch', fetchMock);
  const router = createAppRouter(
    createMemoryHistory({ initialEntries: ['/'] }),
  );
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const view = render(<App router={router} queryClient={queryClient} />);
  const reads = (path: string) =>
    fetchMock.mock.calls.filter(([input]) =>
      String(input).startsWith(`/api/workspaces/${WS_ID}/${path}`),
    ).length;
  return { ...view, router, reads };
}

const user = () => userEvent.setup({ advanceTimers: vi.advanceTimersByTime });

const region = (name: string) => screen.findByRole('region', { name });
const noRegion = (name: string) =>
  expect(screen.queryByRole('region', { name })).toBeNull();
const block = (name: string) =>
  document.querySelector(`[data-block="${name}"]`);

/** Waits until every block of a desktop has its figures. */
async function loaded() {
  await region('Ngân sách tháng 11 · 6 chiếc lọ');
  await screen.findByText('Lương tháng 11');
  await screen.findByText('Laptop mới');
  await screen.findByText('Netflix');
}

const pending = () => new Promise<Response>(() => {});
const broken = () => json({ code: 'INTERNAL', message: 'Lỗi máy chủ.' }, 500);

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(NOW);
  signedIn('u1');
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('S01 on a desktop', () => {
  it('shows every block of the artboard with the figures (AC-1)', async () => {
    open();
    await loaded();

    expect(
      screen.getByRole('heading', { name: 'Chào buổi sáng, Minh Anh' }),
    ).toBeTruthy();
    expect(screen.getByText('Thứ Năm, 26/11/2026')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Tùy chỉnh' })).toBeTruthy();
    expect(screen.getByText('Tháng 11, 2026')).toBeTruthy();

    // The hero: total, the change of the month, and the chart with its range.
    expect(screen.getByText('Tổng tài sản')).toBeTruthy();
    expect(
      screen.getByRole('img', {
        name: 'Tổng tài sản tăng 31% trong 12 tháng',
      }),
    ).toBeTruthy();
    expect(
      screen.getByRole('button', { name: '1N' }).getAttribute('aria-pressed'),
    ).toBe('true');
    expect(screen.getByRole('button', { name: '6T' })).toBeTruthy();

    expect(
      screen.getByText('Lương 28 tr · Freelance 2,5 tr · khác 1,5 tr'),
    ).toBeTruthy();
    expect(screen.getByText('54% thu nhập · còn 4 ngày')).toBeTruthy();

    // Six tiles; the envelope under a jar is not one of them.
    const jars = await region('Ngân sách tháng 11 · 6 chiếc lọ');
    const tiles = within(jars).getAllByRole('listitem');
    expect(tiles).toHaveLength(6);
    expect(tiles[0]!.textContent).toContain('Thiết yếu');
    expect(tiles[0]!.textContent).toContain('73%');
    expect(tiles[0]!.textContent).toContain('4.620.000');
    expect(tiles[0]!.textContent).toContain('còn lại để tiêu');
    expect(tiles[1]!.textContent).toContain('đã để dành đủ');
    expect(tiles[3]!.textContent).toContain('sắp hết · 4 ngày');
    expect(tiles[4]!.textContent).toContain('để dành · chưa đủ');
    expect(tiles[5]!.textContent).toContain('vượt kế hoạch');
    expect(
      within(jars)
        .getByRole('link', { name: 'Xem ngân sách' })
        .getAttribute('href'),
    ).toBe('/budget');

    const recent = await region('Giao dịch gần đây');
    expect(
      within(recent)
        .getAllByRole('heading', { level: 3 })
        .map((each) => each.textContent),
    ).toEqual(['Hôm nay', 'Hôm qua']);
    // Today's row is `/overview`'s: the list's copy of it is not drawn again.
    expect(within(recent).getAllByText('Highlands Coffee')).toHaveLength(1);
    expect(within(recent).getByText('AI')).toBeTruthy();
    expect(within(recent).getByText('Định kỳ')).toBeTruthy();
    expect(
      within(recent)
        .getByRole('link', { name: 'Xem tất cả' })
        .getAttribute('href'),
    ).toBe('/transactions');

    const categories = await region('Chi theo danh mục');
    expect(
      within(categories).getByText('Chi theo danh mục · tháng 11'),
    ).toBeTruthy();
    expect(within(categories).getByText('\u22126% so với T10')).toBeTruthy();

    const suggestion = await region('Gợi ý');
    expect(within(suggestion).getByText('Thẻ VIB đến hạn 28/11')).toBeTruthy();
    expect(
      within(suggestion)
        .getByRole('link', { name: 'Xem khoản nợ' })
        .getAttribute('href'),
    ).toBe(`/debts/${DEBT_ID}`);

    // The fund first, and only three of the four.
    const goals = await region('Mục tiêu & quỹ');
    const goalRows = within(goals).getAllByRole('listitem');
    expect(goalRows).toHaveLength(3);
    expect(goalRows[0]!.textContent).toContain('Đủ 6 tháng vào 06/2027');
    expect(goalRows[1]!.textContent).toContain('Cần góp thêm');
    expect(goalRows[1]!.textContent).toContain('Cần 3.250.000 ₫ mỗi tháng');
    expect(goalRows[2]!.textContent).toContain('Đúng hạn');
    expect(goalRows[2]!.textContent).toContain('Hạn 09/2027');
    expect(
      within(goals)
        .getByRole('link', { name: 'Tất cả mục tiêu' })
        .getAttribute('href'),
    ).toBe('/goals');

    const upcoming = await region('Sắp đến hạn');
    expect(within(upcoming).getByText('2 khoản · 6.680.000 ₫')).toBeTruthy();
    expect(within(upcoming).getByText('Tự trừ 02/12')).toBeTruthy();
    expect(within(upcoming).getByText('Hạn 05/12 · còn 9 ngày')).toBeTruthy();
    expect(
      within(upcoming)
        .getAllByRole('link')
        .map((each) => each.getAttribute('href')),
    ).toEqual(['/transactions/recurring', `/debts/${DEBT_ID}`]);

    // The cards of a row stand in one stretched grid row.
    for (const [first, second] of [
      ['transactions', 'side'],
      ['goals', 'upcoming'],
    ] as const) {
      expect(block(first)!.parentElement).toBe(block(second)!.parentElement);
      expect(block(first)!.parentElement!.className).toContain('items-stretch');
      expect(block(first)!.className).toContain('col-span-7');
      expect(block(second)!.className).toContain('col-span-5');
    }

    // Every rendered money amount places ₫ in its own separate span.
    const amounts = Array.from(document.querySelectorAll('[data-money]'));
    expect(amounts.length).toBeGreaterThanOrEqual(10);
    for (const node of amounts) {
      expect(node.querySelector('span')?.textContent).toBe('₫');
    }
  });

  it('opens the transfer form from "Chuyển"', async () => {
    open();
    const actions = user();
    await actions.click(await screen.findByRole('button', { name: 'Chuyển' }));
    await screen.findByRole('dialog', { name: 'Thêm giao dịch' });
    expect(
      screen
        .getByRole('radio', { name: 'Chuyển ví' })
        .getAttribute('aria-checked'),
    ).toBe('true');
    await waitFor(() =>
      expect(screen.getByRole('combobox', { name: 'Đến ví' })).toBeTruthy(),
    );
  });

  it('offers the first transaction in a month with none', async () => {
    open({
      overview: {
        ...OVERVIEW,
        totalAssets: 0n,
        monthIncome: 0n,
        monthExpense: 0n,
        todayTransactions: [],
      },
      transactions: { days: [] },
    });

    expect(await screen.findByText('Chưa có giao dịch nào')).toBeTruthy();
    noRegion('Giao dịch gần đây');
  });

  it('keeps the card for a month that holds transfers only', async () => {
    open({
      overview: {
        ...OVERVIEW,
        monthIncome: 0n,
        monthExpense: 0n,
        todayTransactions: [],
      },
      transactions: {
        days: [
          {
            date: '2026-11-25',
            income: 0n,
            expense: 0n,
            transactions: [
              row(3, {
                kind: 'transfer',
                toWalletId: CASH_ID,
                categoryId: null,
                title: 'Rút tiền',
                source: 'manual',
              }),
            ],
          },
        ],
      },
    });

    const recent = await region('Giao dịch gần đây');
    expect(await within(recent).findByText('Rút tiền')).toBeTruthy();
    expect(
      within(recent).getByText('Hôm nay chưa có giao dịch nào.'),
    ).toBeTruthy();
    expect(screen.queryByText('Chưa có giao dịch nào')).toBeNull();
  });

  it('shows a row once when the list still holds it under a past day', async () => {
    // A list read before a write, or a screen left open past midnight.
    open({
      transactions: {
        days: [
          {
            date: '2026-11-25',
            income: 0n,
            expense: 70_000n,
            transactions: [row(1), row(9, { title: 'Hôm qua thật' })],
          },
        ],
      },
    });

    const recent = await region('Giao dịch gần đây');
    expect(await within(recent).findByText('Hôm qua thật')).toBeTruthy();
    expect(within(recent).getAllByText('Highlands Coffee')).toHaveLength(1);
  });

  it('holds six rows, the earlier days filling what today leaves', async () => {
    const todays = [1, 2, 3, 4].map((n) => row(n, { title: `Nay ${n}` }));
    open({
      overview: { ...OVERVIEW, todayTransactions: todays },
      transactions: {
        days: [
          {
            date: '2026-11-25',
            income: 0n,
            expense: 105_000n,
            transactions: [5, 6, 7].map((n) => row(n, { title: `Qua ${n}` })),
          },
        ],
      },
    });

    const recent = await region('Giao dịch gần đây');
    await within(recent).findByText('Qua 6');
    expect(within(recent).queryByText('Qua 7')).toBeNull();
    expect(within(recent).getByText('Nay 4')).toBeTruthy();
  });
});

describe('S01 on a phone', () => {
  beforeEach(() => vi.stubGlobal('matchMedia', phoneMedia()));

  it('shows the phone order, with rows that open in place (AC-2)', async () => {
    const { reads } = open();
    const actions = user();

    const jars = await region('Ngân sách · 6 chiếc lọ');
    expect(within(jars).getByRole('link', { name: 'Cả 6 lọ' })).toBeTruthy();
    expect(within(jars).getAllByRole('listitem')).toHaveLength(6);
    expect(within(jars).getByRole('list').className).toContain(
      'overflow-x-auto',
    );
    expect(screen.getByTestId('jar-dots').children).toHaveLength(3);

    expect(screen.getByText('Tổng tài sản')).toBeTruthy();
    expect(screen.getByText('Thu T11')).toBeTruthy();
    expect(screen.getByText('Chi T11')).toBeTruthy();
    // The phone artboard draws no chart.
    expect(screen.queryByRole('button', { name: '1N' })).toBeNull();
    expect(
      screen.getByRole('heading', { name: 'Chào buổi sáng, Minh Anh' })
        .className,
    ).toContain('sr-only');

    expect(screen.getAllByRole('region', { name: 'Gợi ý' })).toHaveLength(1);

    const todays = await region('Giao dịch hôm nay');
    expect(await within(todays).findByText('Highlands Coffee')).toBeTruthy();
    expect(
      within(todays).getByRole('link', { name: 'Tất cả' }).getAttribute('href'),
    ).toBe('/transactions');
    expect(screen.queryByText('Lương tháng 11')).toBeNull();
    expect(reads('transactions')).toBe(0);

    const more = await region('Xem thêm');
    const categories = await within(more).findByRole('button', {
      name: /Chi theo danh mục.*Ăn uống nhiều nhất · 30%.*17,44 tr/,
    });
    const goals = within(more).getByRole('button', {
      name: /Mục tiêu & quỹ.*4 mục tiêu · 2 cần góp thêm.*82,5 tr/,
    });
    const upcoming = within(more).getByRole('button', {
      name: /Sắp đến hạn.*Netflix · 02\/12.*6,68 tr/,
    });
    for (const each of [categories, goals, upcoming]) {
      expect(each.getAttribute('aria-expanded')).toBe('false');
    }
    expect(
      screen.queryByRole('img', { name: /^Chi theo danh mục:/ }),
    ).toBeNull();

    await actions.click(categories);
    expect(categories.getAttribute('aria-expanded')).toBe('true');
    expect(
      screen.getByRole('img', { name: /^Chi theo danh mục:/ }),
    ).toBeTruthy();
    await actions.click(goals);
    expect(within(more).getByText('Laptop mới')).toBeTruthy();
    await actions.click(upcoming);
    expect(within(more).getByText('Tự trừ 02/12')).toBeTruthy();
    await actions.click(categories);
    expect(
      screen.queryByRole('img', { name: /^Chi theo danh mục:/ }),
    ).toBeNull();

    await actions.click(
      screen.getByRole('button', { name: 'Chọn mục hiện trên Tổng quan' }),
    );
    const sheet = await screen.findByRole('dialog', {
      name: 'Tùy chỉnh Tổng quan',
    });
    expect(within(sheet).getAllByRole('switch')).toHaveLength(6);
    await actions.click(
      within(sheet).getByRole('switch', { name: 'Chi theo danh mục' }),
    );
    await actions.click(within(sheet).getByRole('button', { name: 'Xong' }));
    expect(
      within(more).queryByRole('button', { name: /Chi theo danh mục/ }),
    ).toBeNull();
  });

  it('shows the empty today state and the empty month state', async () => {
    const first = open({
      overview: { ...OVERVIEW, todayTransactions: [] },
    });
    expect(
      await screen.findByText('Hôm nay chưa có giao dịch nào.'),
    ).toBeTruthy();
    first.unmount();

    open({
      overview: {
        ...OVERVIEW,
        monthIncome: 0n,
        monthExpense: 0n,
        todayTransactions: [],
      },
    });
    expect(await screen.findByText('Chưa có giao dịch nào')).toBeTruthy();
  });

  it('shows a loading state in each block (AC-4)', async () => {
    open({
      overview: pending,
      insights: pending,
      budget: pending,
      goals: pending,
    });

    expect(await screen.findByLabelText('Đang tải tổng quan')).toBeTruthy();
    expect(
      await screen.findByLabelText('Đang tải ngân sách trên tổng quan'),
    ).toBeTruthy();
    expect(
      screen.getByLabelText('Đang tải giao dịch trên tổng quan'),
    ).toBeTruthy();
    const more = await region('Xem thêm');
    expect(within(more).getAllByText('Đang tải')).toHaveLength(3);
    await user().click(
      within(more).getByRole('button', { name: /Chi theo danh mục/ }),
    );
    expect(screen.getByLabelText('Đang tải chi theo danh mục')).toBeTruthy();
  });

  it('opens a failed row so that "Thử lại" is in reach (AC-4)', async () => {
    const { reads } = open({ goals: broken });
    const more = await region('Xem thêm');
    const retry = await within(more).findByRole('button', {
      name: 'Thử lại: Không tải được mục tiêu.',
    });
    const before = { goals: reads('goals'), overview: reads('overview') };
    await user().click(retry);
    await waitFor(() => expect(reads('goals')).toBe(before.goals + 1));
    expect(reads('overview')).toBe(before.overview);
  });
});

describe('the layout of S01', () => {
  async function flip(name: string) {
    const actions = user();
    await actions.click(screen.getByRole('button', { name: 'Tùy chỉnh' }));
    const dialog = await screen.findByRole('dialog', {
      name: 'Tùy chỉnh Tổng quan',
    });
    await actions.click(within(dialog).getByRole('switch', { name }));
    await actions.click(within(dialog).getByRole('button', { name: 'Xong' }));
  }

  it('hides a block, keeps the choice, and brings it back (AC-3)', async () => {
    const first = open();
    await loaded();
    await flip('Sắp đến hạn');

    noRegion('Sắp đến hạn');
    expect(block('goals')!.className).toContain('col-span-12');
    expect(
      JSON.parse(window.localStorage.getItem(layoutStorageKey('u1', WS_ID))!),
    ).toEqual({ hidden: ['upcoming'], dismissed: [] });
    first.unmount();

    const second = open();
    await screen.findByText('Laptop mới');
    noRegion('Sắp đến hạn');
    expect(block('goals')!.className).toContain('col-span-12');
    await flip('Sắp đến hạn');
    await region('Sắp đến hạn');
    expect(block('goals')!.className).toContain('col-span-7');
    second.unmount();
  });

  it('keeps the choice of one user from another (AC-3)', async () => {
    window.localStorage.setItem(
      layoutStorageKey('u1', WS_ID),
      JSON.stringify({ hidden: ['goals', 'jars'], dismissed: [] }),
    );
    signedIn('u2');
    open();
    await loaded();
    expect(block('goals')).toBeTruthy();
  });

  it.each([
    ['transactions', 'Giao dịch', 'side'],
    ['goals', 'Mục tiêu & quỹ', 'upcoming'],
  ])(
    'gives the whole row to the card beside a hidden %s (AC-3)',
    async (hidden, label, left) => {
      open();
      await loaded();
      await flip(label);
      expect(block(hidden)).toBeNull();
      expect(block(left)!.className).toContain('col-span-12');
    },
  );

  it('widens the rows when the side column has nothing (AC-3)', async () => {
    open({ insights: { ...INSIGHTS, suggestions: [] } });
    await screen.findByText('Lương tháng 11');
    await flip('Chi theo danh mục');
    expect(block('side')).toBeNull();
    expect(block('transactions')!.className).toContain('col-span-12');
  });

  it('works while the browser refuses storage', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    open();
    await loaded();
    await flip('Sắp đến hạn');
    noRegion('Sắp đến hạn');
    await flip('Mục tiêu & quỹ');
    noRegion('Sắp đến hạn');
    noRegion('Mục tiêu & quỹ');
  });
});

describe('the states of S01', () => {
  it('says what each block lacks (AC-4)', async () => {
    open({
      budget: NO_PLAN,
      goals: NO_GOALS,
      insights: {
        ...INSIGHTS,
        spending: { total: 0n, previousTotal: 0n, categories: [] },
        upcoming: { payments: [], total: 0n },
        suggestions: [],
      },
    });

    const jars = await region('Ngân sách');
    expect(
      await within(jars).findByText('Chưa có kế hoạch ngân sách'),
    ).toBeTruthy();
    expect(
      within(jars)
        .getByRole('link', { name: 'Thiết lập ngân sách' })
        .getAttribute('href'),
    ).toBe('/budget');
    expect(await screen.findByText('Chưa có mục tiêu nào.')).toBeTruthy();
    expect(
      await screen.findByText('Không có khoản nào đến hạn trong 14 ngày tới.'),
    ).toBeTruthy();
    expect(screen.getByText('Tháng này chưa chi khoản nào.')).toBeTruthy();
    expect(screen.queryByText(/so với T10/)).toBeNull();
    noRegion('Gợi ý');
  });

  it('sets one suggestion aside and shows the next (AC-4)', async () => {
    const actions = user();
    const first = open();
    await screen.findByText('Thẻ VIB đến hạn 28/11');
    await actions.click(screen.getByRole('button', { name: 'Để sau' }));
    expect(screen.queryByText('Thẻ VIB đến hạn 28/11')).toBeNull();
    expect(screen.getByText('Cà phê kỳ này nhiều hơn 37%')).toBeTruthy();
    first.unmount();

    open();
    await screen.findByText('Cà phê kỳ này nhiều hơn 37%');
    expect(screen.queryByText('Thẻ VIB đến hạn 28/11')).toBeNull();
    await actions.click(screen.getByRole('button', { name: 'Để sau' }));
    noRegion('Gợi ý');
  });

  it('shows the chart and the earlier days loading (AC-4)', async () => {
    open({ insights: pending, transactions: pending });

    expect(
      await screen.findByLabelText('Đang tải biểu đồ tổng tài sản'),
    ).toBeTruthy();
    expect(screen.getByLabelText('Đang tải chi theo danh mục')).toBeTruthy();
    expect(screen.getByLabelText('Đang tải khoản sắp đến hạn')).toBeTruthy();
    // Today's rows come from `/overview`, so they do not wait for the list.
    const recent = await region('Giao dịch gần đây');
    expect(await within(recent).findByText('Highlands Coffee')).toBeTruthy();
    expect(
      within(recent).getByLabelText('Đang tải giao dịch trên tổng quan'),
    ).toBeTruthy();
    noRegion('Gợi ý');
  });

  it.each([
    ['budget', 'budget', ['Không tải được ngân sách.']],
    ['goals', 'goals', ['Không tải được mục tiêu.']],
    ['transactions', 'transactions', ['Không tải được những ngày trước.']],
    [
      'insights',
      'overview/insights',
      [
        'Không tải được biểu đồ.',
        'Không tải được chi theo danh mục.',
        'Không tải được gợi ý.',
        'Không tải được khoản sắp đến hạn.',
      ],
    ],
  ] as const)(
    'fails the blocks of the %s read alone, and reads only it again (AC-4)',
    async (answer, path, messages) => {
      const { reads } = open({ [answer]: broken });

      for (const message of messages) {
        expect(
          await screen.findByRole('button', { name: `Thử lại: ${message}` }),
        ).toBeTruthy();
      }
      expect(screen.getAllByRole('button', { name: /^Thử lại/ })).toHaveLength(
        messages.length,
      );
      expect(screen.getByText('Tổng tài sản')).toBeTruthy();
      expect(await screen.findByText('Highlands Coffee')).toBeTruthy();

      const paths = ['budget', 'goals', 'transactions', 'overview/insights'];
      const before = paths.map(reads);
      await user().click(
        screen.getByRole('button', { name: `Thử lại: ${messages[0]}` }),
      );
      await waitFor(() =>
        expect(reads(path)).toBeGreaterThan(before[paths.indexOf(path)]!),
      );
      paths.forEach((other, index) => {
        if (other !== path) expect(reads(other)).toBe(before[index]);
      });
    },
  );

  it('keeps the other blocks when `/overview` fails (AC-4)', async () => {
    let fail = true;
    open({ overview: () => (fail ? broken() : json(OVERVIEW)) });

    // The figures and today's rows are of that read, and nothing else is.
    await waitFor(() =>
      expect(screen.getAllByRole('button', { name: /^Thử lại/ })).toHaveLength(
        2,
      ),
    );
    await region('Ngân sách tháng 11 · 6 chiếc lọ');
    await screen.findByText('Netflix');
    expect(screen.queryByText('Tổng tài sản')).toBeNull();

    fail = false;
    await user().click(screen.getAllByRole('button', { name: /^Thử lại/ })[0]!);
    expect(await screen.findByText('Tổng tài sản')).toBeTruthy();
  });
});

describe('the charts of S01', () => {
  it('puts the key number first and a dark pill on a month (AC-5)', async () => {
    open();
    const chart = await screen.findByRole('img', {
      name: 'Tổng tài sản tăng 31% trong 12 tháng',
    });
    const total = screen.getByText('Tổng tài sản');
    expect(
      total.compareDocumentPosition(chart) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(screen.queryByTestId('chart-tooltip')).toBeNull();

    const august = screen.getByRole('button', {
      name: 'Tháng 8/2026: 171.500.000 ₫',
    });
    fireEvent.mouseEnter(august);
    const pill = screen.getByTestId('chart-tooltip');
    expect(pill.className).toContain('bg-ink-900');
    expect(pill.textContent).toBe('Tháng 8/2026171.500.000 ₫');
    // A high point leaves the pill the lower half, and a low one the upper.
    expect(pill.className.split(' ')).toContain('bottom-0');
    fireEvent.mouseEnter(
      screen.getByRole('button', { name: 'Tháng 12/2025: 142.000.000 ₫' }),
    );
    expect(screen.getByTestId('chart-tooltip').className.split(' ')).toContain(
      'top-0',
    );
    fireEvent.mouseLeave(august.parentElement!);
    expect(screen.queryByTestId('chart-tooltip')).toBeNull();

    fireEvent.focus(august);
    expect(screen.getByTestId('chart-tooltip')).toBeTruthy();
    fireEvent.blur(august);
    expect(screen.queryByTestId('chart-tooltip')).toBeNull();
    fireEvent.click(august);
    expect(screen.getByTestId('chart-tooltip')).toBeTruthy();

    const labels = () =>
      Array.from(
        august.parentElement!.nextElementSibling!.children,
        (each) => each.textContent,
      );
    expect(labels()).toEqual(['Th12', 'Th3', 'Th6', 'Th9', 'Nay']);

    await user().click(screen.getByRole('button', { name: '6T' }));
    expect(
      screen.getAllByRole('button', { name: /^Tháng \d+\/\d{4}:/ }),
    ).toHaveLength(6);
    expect(
      screen.getByRole('img', {
        name: 'Tổng tài sản tăng 14% trong 6 tháng',
      }),
    ).toBeTruthy();
    expect(screen.queryByTestId('chart-tooltip')).toBeNull();
  });

  it('draws a flat line for one month of history', async () => {
    open({
      insights: { ...INSIGHTS, assets: INSIGHTS.assets.slice(-1) },
    });
    const chart = await screen.findByRole('img', {
      name: 'Tổng tài sản của tháng này',
    });
    expect(chart.querySelectorAll('path')[1]!.getAttribute('d')).toMatch(
      /^M0,[\d.]+L400\.0,[\d.]+$/,
    );
    expect(screen.getByText('Nay')).toBeTruthy();
  });

  it('binds the category colors and names every segment (AC-5)', async () => {
    open();
    const categories = await region('Chi theo danh mục');
    const bar = await within(categories).findByRole('img');

    expect(bar.getAttribute('aria-label')).toBe(
      'Chi theo danh mục: Ăn uống 30%, Hóa đơn 18%, Mua sắm 14%, Giải trí 11%, Di chuyển 9%, Học tập 7%, Khác 12%',
    );
    expect(bar.className.split(' ')).toEqual(
      expect.arrayContaining(['h-7', 'gap-1']),
    );
    const segments = Array.from(bar.children) as HTMLElement[];
    expect(
      segments.map((each) => [
        each.dataset.segment,
        /bg-chart-\w+/.exec(each.className)![0],
      ]),
    ).toEqual([
      ['Ăn uống', 'bg-chart-1'],
      ['Hóa đơn', 'bg-chart-4'],
      ['Mua sắm', 'bg-chart-3'],
      ['Giải trí', 'bg-chart-5'],
      ['Di chuyển', 'bg-chart-2'],
      ['Học tập', 'bg-chart-6'],
      // "Sức khỏe" and "Khác" are past the six segments.
      ['Khác', 'bg-chart-other'],
    ]);
    // `rounded-xs` is the 6px radius of the tokens.
    for (const each of segments) expect(each.className).toContain('rounded-xs');

    const total = within(categories).getByText(
      (_, node) =>
        node?.hasAttribute('data-money') === true &&
        node.textContent === '17.440.000₫',
    );
    expect(
      total.compareDocumentPosition(bar) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    const legend = within(categories).getAllByRole('button');
    expect(legend).toHaveLength(7);
    for (const [index, each] of legend.entries()) {
      expect(each.textContent).toContain(segments[index]!.dataset.segment);
    }
    expect(legend[6]!.textContent).toContain('2,09 tr');

    // The dark pill above the bar follows the part that is picked.
    expect(within(categories).getByText('5.200.000 ₫ · 30%')).toBeTruthy();
    await user().click(legend[1]!);
    expect(within(categories).getByText('3.100.000 ₫ · 18%')).toBeTruthy();
    expect(legend[1]!.getAttribute('aria-pressed')).toBe('true');
  });
});

describe('S01 after a write elsewhere', () => {
  it('shows a skeleton, not an older read, while it reads again', async () => {
    let reads = 0;
    const { router } = open({
      overview: () => (++reads === 1 ? json(OVERVIEW) : pending()),
      transactions: EARLIER,
    });
    await screen.findByText('Highlands Coffee');
    const actions = user();
    await actions.click(screen.getAllByRole('link', { name: 'Giao dịch' })[0]!);
    await waitFor(() =>
      expect(router.state.location.pathname).toBe('/transactions'),
    );
    await actions.click(screen.getAllByRole('link', { name: 'Tổng quan' })[0]!);

    expect(await screen.findByLabelText('Đang tải tổng quan')).toBeTruthy();
    expect(screen.queryByText('Highlands Coffee')).toBeNull();
  });
});
