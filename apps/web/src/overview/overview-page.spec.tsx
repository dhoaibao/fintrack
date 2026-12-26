import type { OverviewInsights } from '@fintrack/shared';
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
import { profile } from '../ai-providers/test-api.js';
import { sampleView } from '../debts/test-data.js';
import { createAppRouter } from '../routes.js';
import { layoutStorageKey } from './layout-store.js';
import {
  BUDGET,
  CASH_ID,
  DEBT_ID,
  EARLIER,
  INSIGHTS,
  NOW,
  NO_GOALS,
  NO_PLAN,
  OVERVIEW,
  WALLETS,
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

const BUDGET_TITLE = 'Ngân sách tháng 11';

/** Waits until every block of a desktop has its figures. */
async function loaded() {
  await region(BUDGET_TITLE);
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
  it('draws its own header, with no row of the shell above it', async () => {
    open();
    await loaded();

    expect(
      screen.getByRole('heading', {
        level: 1,
        name: 'Chào buổi sáng, Minh Anh',
      }),
    ).toBeTruthy();
    expect(screen.getByText('Thứ Năm, 26/11/2026')).toBeTruthy();
    expect(screen.getByText('Tháng 11, 2026')).toBeTruthy();
    const header = within(
      screen.getByRole('heading', { level: 1 }).closest('header')!,
    );
    for (const name of ['Tùy chỉnh', 'Nhập AI', 'Thêm giao dịch']) {
      expect(header.getByRole('button', { name })).toBeTruthy();
    }
    // Search and the bell are the side's from 768px (ADR-084).
    expect(header.queryByRole('button', { name: /^Tìm kiếm/ })).toBeNull();
    expect(header.queryByRole('button', { name: /^Thông báo/ })).toBeNull();
    expect(screen.getAllByRole('button', { name: 'Tìm kiếm' })).toHaveLength(1);
    expect(screen.getAllByRole('button', { name: /^Thông báo/ })).toHaveLength(
      1,
    );
    expect(screen.getByRole('main').className.split(' ')).not.toContain('px-4');
  });

  it('shows the total, a card for each wallet, and four figures', async () => {
    open();
    await loaded();

    expect(screen.getByText('Tổng tài sản · 2 ví')).toBeTruthy();
    const cards = within(screen.getByRole('list', { name: 'Ví' })).getAllByRole(
      'listitem',
    );
    expect(cards.map((card) => card.textContent)).toEqual([
      'TTiền mặtTiền mặt1.000.000₫−782k tháng này',
      'VVietcombankNgân hàng185.400.000₫+12,4 tr tháng này',
    ]);
    expect(cards[0]!.className.split(' ')).toContain('bg-wallet-teal');
    expect(cards[1]!.className.split(' ')).toContain('bg-wallet-indigo');

    expect((await region('Thu tháng 11')).textContent).toContain(
      'Tăng 16%so với T10',
    );
    expect((await region('Chi tháng 11')).textContent).toContain(
      'Giảm 6%so với T10',
    );
    expect((await region('Ngân sách còn lại')).textContent).toContain('/ngày');
    await waitFor(async () =>
      expect((await region('Nợ còn lại')).textContent).toContain('30.220.000'),
    );

    // Every rendered money amount places ₫ in its own separate span.
    const amounts = Array.from(document.querySelectorAll('[data-money]'));
    expect(amounts.length).toBeGreaterThanOrEqual(10);
    for (const node of amounts) {
      expect(node.querySelector('span')?.textContent).toBe('₫');
    }
  });

  it('gives a card the color and digits of its wallet, and counts the counted', async () => {
    const [cash, bank] = WALLETS.wallets;
    open({
      wallets: {
        wallets: [
          { ...cash!, includeInNetWorth: false },
          { ...bank!, color: 'pink', last4: '2048' },
        ],
      },
    });
    await loaded();

    expect(screen.getByText('Tổng tài sản · 1 ví')).toBeTruthy();
    const cards = within(screen.getByRole('list', { name: 'Ví' })).getAllByRole(
      'listitem',
    );
    expect(cards[1]!.textContent).toBe(
      'VVietcombankNgân hàng185.400.000₫•••• 2048+12,4 tr tháng này',
    );
    expect(cards[1]!.className.split(' ')).toContain('bg-wallet-pink');
  });

  it('leads to the wallets beside the total, and adds one there', async () => {
    open();
    await loaded();

    expect(
      screen.getByRole('link', { name: 'Quản lý ví' }).getAttribute('href'),
    ).toBe('/wallets');
    await user().click(screen.getByRole('button', { name: 'Thêm ví' }));

    expect(await screen.findByRole('dialog', { name: 'Thêm ví' })).toBeTruthy();
  });

  it('shows the chart, the latest rows, and the goals in the main column', async () => {
    open();
    await loaded();

    const flow = await region('Dòng tiền');
    expect(
      within(flow)
        .getByRole('radio', { name: '6T' })
        .getAttribute('aria-checked'),
    ).toBe('true');

    const recent = await region('Giao dịch gần đây');
    const days = within(recent)
      .getAllByRole('heading', { level: 3 })
      .map((each) => each.textContent);
    expect(days).toHaveLength(2);
    expect(days[0]).toMatch(/^Hôm nay · 26\/11 · \d+ giao dịch$/);
    expect(days[1]).toMatch(/^Hôm qua · 25\/11 · \d+ giao dịch$/);
    // Today's row is `/overview`'s: the list's copy of it is not drawn again.
    expect(within(recent).getAllByText('Highlands Coffee')).toHaveLength(1);
    expect(within(recent).getByText('AI')).toBeTruthy();
    expect(within(recent).getByText('Định kỳ')).toBeTruthy();
    expect(
      within(recent)
        .getByRole('link', { name: 'Xem tất cả' })
        .getAttribute('href'),
    ).toBe('/transactions');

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
    expect(block('main')!.contains(goals)).toBe(true);
  });

  it('narrows the loaded rows by kind', async () => {
    open();
    await loaded();
    const recent = await region('Giao dịch gần đây');
    const chip = (name: string) =>
      within(recent).getByRole('button', { name, pressed: false });
    const actions = user();

    await actions.click(chip('Thu'));
    expect(within(recent).getByText('Lương tháng 11')).toBeTruthy();
    expect(within(recent).queryByText('Highlands Coffee')).toBeNull();
    expect(
      within(recent).getByText('1 giao dịch trong 1 ngày gần nhất'),
    ).toBeTruthy();

    await actions.click(chip('Chuyển ví'));
    expect(
      within(recent).getByText('Không có giao dịch thuộc nhóm này'),
    ).toBeTruthy();

    await actions.click(chip('Tất cả'));
    expect(within(recent).getByText('Highlands Coffee')).toBeTruthy();
  });

  it('puts the suggestion, upcoming, the budget, and categories aside', async () => {
    open();
    await loaded();

    const suggestion = await region('Gợi ý');
    expect(within(suggestion).getByText('Thẻ VIB đến hạn 28/11')).toBeTruthy();
    expect(
      within(suggestion)
        .getByRole('link', { name: 'Xem khoản nợ' })
        .getAttribute('href'),
    ).toBe(`/debts/${DEBT_ID}`);

    const upcoming = await region('Sắp đến hạn');
    expect(within(upcoming).getByText('Tổng 2 khoản sắp tới')).toBeTruthy();
    expect(upcoming.textContent).toContain('6.680.000₫');
    expect(within(upcoming).getByText('Tự trừ 02/12')).toBeTruthy();
    expect(within(upcoming).getByText('Hạn 05/12 · còn 9 ngày')).toBeTruthy();
    expect(upcoming.textContent).toContain('02TH 12');
    expect(
      within(upcoming)
        .getAllByRole('link')
        .map((each) => each.getAttribute('href')),
    ).toEqual(['/transactions/recurring', `/debts/${DEBT_ID}`]);

    // Six jars; the envelope under a jar is not one of them.
    const budget = await region(BUDGET_TITLE);
    expect(within(budget).getByText('6 chiếc lọ')).toBeTruthy();
    const jars = within(budget).getAllByRole('listitem');
    expect(jars).toHaveLength(6);
    expect(jars[0]!.textContent).toContain('Thiết yếu');
    expect(jars[1]!.textContent).toContain('đã để dành đủ');
    expect(jars[4]!.textContent).toContain('để dành · chưa đủ');
    expect(jars[5]!.textContent).toContain('Vượt kế hoạch');
    // A jar to set aside has no pace, so no mark.
    expect(within(jars[1]!).queryByTestId('pace-mark')).toBeNull();
    expect(within(jars[0]!).getByTestId('pace-mark')).toBeTruthy();
    expect(budget.textContent).toContain('Đã chi tháng này');
    expect(
      within(budget)
        .getByRole('link', { name: 'Xem ngân sách' })
        .getAttribute('href'),
    ).toBe('/budget');

    const categories = await region('Chi theo danh mục');
    expect(categories.textContent).toContain('Tháng 11 · 17.440.000 ₫');
    expect(within(categories).getByText('\u22126% so với T10')).toBeTruthy();

    for (const each of [suggestion, upcoming, budget, categories]) {
      expect(block('side')!.contains(each)).toBe(true);
    }
  });

  it('shows no part that has no data behind it', async () => {
    open();
    await loaded();

    for (const text of ['Lịch', 'Chi tiết', 'Góp mục tiêu']) {
      expect(screen.queryByText(text)).toBeNull();
    }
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

    await screen.findByText('Rút tiền');
    const recent = await region('Giao dịch gần đây');
    expect(within(recent).getByText('Rút tiền')).toBeTruthy();
    expect(
      within(recent).getByText('Hôm nay chưa có giao dịch nào.'),
    ).toBeTruthy();
    expect(screen.queryByText('Chưa có giao dịch nào')).toBeNull();
  });

  it('draws an adjustment among the latest rows, under no kind', async () => {
    open({
      transactions: {
        days: [
          {
            date: '2026-11-25',
            income: 0n,
            expense: 0n,
            transactions: [
              row(3, {
                kind: 'adjustment_out',
                amount: 40_000n,
                categoryId: null,
                title: 'Điều chỉnh số dư',
                source: 'manual',
              }),
            ],
          },
        ],
      },
    });

    const title = await screen.findByText('Điều chỉnh số dư');
    const item = title.closest('li')!;
    const recent = await region('Giao dịch gần đây');
    expect(recent.contains(item)).toBe(true);
    expect(item.textContent).toContain('Điều chỉnh giảm');
    const money = item.querySelector('[data-money]')!;
    expect(money.textContent).toMatch(/[-−]40\.000/);
    expect(money.className.split(' ')).toContain('text-text');

    await user().click(within(recent).getByRole('button', { name: /^Chi$/ }));

    expect(screen.queryByText('Điều chỉnh số dư')).toBeNull();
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

    await screen.findByText('Hôm qua thật');
    const recent = await region('Giao dịch gần đây');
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

    await screen.findByText('Qua 6');
    const recent = await region('Giao dịch gần đây');
    expect(within(recent).queryByText('Qua 7')).toBeNull();
    expect(within(recent).getByText('Nay 4')).toBeTruthy();
  });
});

describe('S01 on a phone', () => {
  beforeEach(() => vi.stubGlobal('matchMedia', phoneMedia()));

  it('opens the transfer form from "Chuyển ví" of the band', async () => {
    open();
    const actions = user();
    await actions.click(
      await screen.findByRole('button', { name: 'Chuyển ví' }),
    );
    await screen.findByRole('dialog', { name: 'Thêm giao dịch' });
    expect(
      screen
        .getByRole('radio', { name: 'Chuyển ví' })
        .getAttribute('aria-checked'),
    ).toBe('true');
  });

  it('holds the account, search, the bell, and quick actions in its band', async () => {
    const { reads } = open();
    const actions = user();
    const band = (await screen.findByRole('heading', { level: 1 })).closest(
      'header',
    )!;

    expect(
      within(band).getByRole('button', { name: /^Thông báo/ }),
    ).toBeTruthy();
    expect(
      within(band).getByRole('link', { name: 'Định kỳ' }).getAttribute('href'),
    ).toBe('/transactions/recurring');
    expect(screen.getAllByRole('button', { name: 'Tìm kiếm' })).toHaveLength(1);

    await actions.click(within(band).getByRole('button', { name: 'Tìm kiếm' }));
    await screen.findByRole('dialog', { name: 'Tìm nhanh' });
    await actions.keyboard('{Escape}');

    await actions.click(
      within(band).getByRole('button', { name: 'Tài khoản' }),
    );
    await screen.findByRole('dialog', { name: 'Tài khoản' });
    await actions.keyboard('{Escape}');

    await actions.click(within(band).getByRole('button', { name: 'Nhập AI' }));
    await screen.findByRole('dialog', { name: 'Nhập nhanh bằng AI' });
    expect(reads('debts')).toBe(0);
  });

  it('shows the phone order, with rows that open in place (AC-2)', async () => {
    const { reads } = open();
    const actions = user();

    const jars = await region(BUDGET_TITLE);
    expect(within(jars).getByRole('link', { name: 'Cả 6 lọ' })).toBeTruthy();
    expect(within(jars).getAllByRole('listitem')).toHaveLength(6);

    const cards = await screen.findByRole('list', { name: 'Ví' });
    expect(cards.className.split(' ')).toContain('overflow-x-auto');
    expect(screen.getByTestId('wallet-dots').children).toHaveLength(2);

    expect(await screen.findByText('Tổng tài sản · 2 ví')).toBeTruthy();
    expect(await region('Thu tháng 11')).toBeTruthy();
    expect(await region('Chi tháng 11')).toBeTruthy();
    noRegion('Nợ còn lại');
    // The phone draws no chart.
    expect(screen.queryByRole('radio', { name: '1N' })).toBeNull();
    noRegion('Dòng tiền');
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(
      'Chào buổi sáng, Minh Anh',
    );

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
      wallets: pending,
    });

    expect(await screen.findByLabelText('Đang tải tổng quan')).toBeTruthy();
    expect(screen.getByLabelText('Đang tải ví trên tổng quan')).toBeTruthy();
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

describe('an income that is an estimate (AC-14)', () => {
  const budget = (provisionalFrom: string | null) => ({
    ...BUDGET,
    plan: { method: 'jars', revision: 1 },
    income: { total: '32000000', provisionalFrom, transactions: [] },
  });

  it('is marked in the budget of the month', async () => {
    open({ budget: budget('2026-10') });
    const jars = await region(BUDGET_TITLE);
    expect(jars.textContent).toContain('Thu nhập tạm tính theo tháng 10');
  });

  it('is not marked once the month has its own', async () => {
    open({ budget: budget(null) });
    const jars = await region(BUDGET_TITLE);
    expect(jars.textContent).not.toContain('tạm tính');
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
    expect(
      JSON.parse(window.localStorage.getItem(layoutStorageKey('u1', WS_ID))!),
    ).toEqual({ hidden: ['upcoming'], dismissed: [] });
    first.unmount();

    const second = open();
    await screen.findByText('Laptop mới');
    noRegion('Sắp đến hạn');
    await flip('Sắp đến hạn');
    await region('Sắp đến hạn');
    second.unmount();
  });

  it('restores every block and keeps that', async () => {
    const first = open();
    await loaded();
    await flip('Gợi ý');
    await flip('Mục tiêu & quỹ');
    const actions = user();
    await actions.click(screen.getByRole('button', { name: 'Tùy chỉnh' }));
    const dialog = await screen.findByRole('dialog', {
      name: 'Tùy chỉnh Tổng quan',
    });
    await actions.click(
      within(dialog).getByRole('button', { name: 'Khôi phục mặc định' }),
    );
    expect(
      within(dialog)
        .getAllByRole('switch')
        .map((each) => each.getAttribute('aria-checked')),
    ).toEqual(Array(6).fill('true'));
    first.unmount();

    open();
    await region('Gợi ý');
    await region('Mục tiêu & quỹ');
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

  it('gives the whole width to the main column when nothing is beside it', async () => {
    open({ insights: { ...INSIGHTS, suggestions: [] } });
    await loaded();
    expect(block('main')!.parentElement!.className).toContain('352px');
    await flip('Chi theo danh mục');
    await flip('Sắp đến hạn');
    await flip('Ngân sách');

    expect(block('side')).toBeNull();
    expect(block('main')!.parentElement!.className).not.toContain('352px');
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
        // Nothing of last month to compare with, anywhere.
        income: { ...INSIGHTS.income, previousTotal: 0n },
        trends: { debt: INSIGHTS.trends.debt.slice(-1), budget: [] },
        spending: { total: 0n, previousTotal: 0n, categories: [] },
        upcoming: { payments: [], total: 0n },
        suggestions: [],
      },
    });

    expect((await region('Ngân sách còn lại')).textContent).toContain(
      'Ngân sách còn lại',
    );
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
    await waitFor(async () =>
      expect((await region('Ngân sách còn lại')).textContent).toContain(
        'Chưa có kế hoạch',
      ),
    );
    noRegion('Gợi ý');
  });

  it('sets one suggestion aside and shows the next (AC-4)', async () => {
    const actions = user();
    const first = open();
    await screen.findByText('Thẻ VIB đến hạn 28/11');
    await actions.click(screen.getByRole('button', { name: 'Để sau' }));
    expect(screen.queryByText('Thẻ VIB đến hạn 28/11')).toBeNull();
    expect(screen.getByText('Cà phê tháng này nhiều hơn 37%')).toBeTruthy();
    first.unmount();

    open();
    await screen.findByText('Cà phê tháng này nhiều hơn 37%');
    expect(screen.queryByText('Thẻ VIB đến hạn 28/11')).toBeNull();
    await actions.click(screen.getByRole('button', { name: 'Để sau' }));
    noRegion('Gợi ý');
  });

  it('keeps the wallet row between the total and the figures while they load', async () => {
    open({ overview: pending });

    const total = await screen.findByLabelText('Đang tải tổng quan');
    const wallets = await screen.findByRole('list', { name: 'Ví' });
    const figures = screen.getByTestId('figures-loading');
    const follows = Node.DOCUMENT_POSITION_FOLLOWING;
    expect(total.compareDocumentPosition(wallets) & follows).toBeTruthy();
    expect(wallets.compareDocumentPosition(figures) & follows).toBeTruthy();
  });

  it('holds the total of a phone in its band while it loads', async () => {
    vi.stubGlobal('matchMedia', phoneMedia());
    open({ overview: pending });

    const total = await screen.findByTestId('band-total-loading');
    const wallets = await screen.findByRole('list', { name: 'Ví' });
    const figures = screen.getByTestId('figures-loading');
    const follows = Node.DOCUMENT_POSITION_FOLLOWING;

    expect(total.closest('header')).not.toBeNull();
    expect(total.compareDocumentPosition(wallets) & follows).toBeTruthy();
    expect(wallets.compareDocumentPosition(figures) & follows).toBeTruthy();
  });

  it.each([false, true])(
    'holds the places in the loaded order while the workspace is read (phone: %s)',
    async (phone) => {
      if (phone) vi.stubGlobal('matchMedia', phoneMedia());
      const answers = overviewFetch();
      vi.stubGlobal(
        'fetch',
        vi.fn((input: RequestInfo | URL) =>
          String(input) === '/api/workspaces' ? pending() : answers(input),
        ),
      );
      render(
        <App
          router={createAppRouter(
            createMemoryHistory({ initialEntries: ['/'] }),
          )}
          queryClient={new QueryClient()}
        />,
      );

      const wallets = await screen.findByLabelText(
        'Đang tải ví trên tổng quan',
      );
      const figures = screen.getByTestId('figures-loading');
      const total = phone
        ? screen.getByTestId('band-total-loading')
        : screen.getByLabelText('Đang tải tổng quan').querySelector('span')!;
      const follows = Node.DOCUMENT_POSITION_FOLLOWING;

      expect(total.compareDocumentPosition(wallets) & follows).toBeTruthy();
      expect(wallets.compareDocumentPosition(figures) & follows).toBeTruthy();
    },
  );

  it('shows the chart and the earlier days loading (AC-4)', async () => {
    open({ insights: pending, transactions: pending });

    expect(
      await screen.findByLabelText('Đang tải biểu đồ dòng tiền'),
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
          await screen.findAllByRole('button', { name: `Thử lại: ${message}` }),
        ).not.toHaveLength(0);
      }
      // The budget read also feeds the figure of what is left.
      expect(screen.getAllByRole('button', { name: /^Thử lại/ })).toHaveLength(
        answer === 'budget' ? 2 : messages.length,
      );
      expect(screen.getByText('Tổng tài sản · 2 ví')).toBeTruthy();
      expect(await screen.findByText('Highlands Coffee')).toBeTruthy();

      const paths = ['budget', 'goals', 'transactions', 'overview/insights'];
      const before = paths.map(reads);
      await user().click(
        screen.getAllByRole('button', { name: `Thử lại: ${messages[0]}` })[0]!,
      );
      await waitFor(() =>
        expect(reads(path)).toBeGreaterThan(before[paths.indexOf(path)]!),
      );
      paths.forEach((other, index) => {
        if (other !== path) expect(reads(other)).toBe(before[index]);
      });
    },
  );

  it.each([false, true])(
    'fails the wallet cards alone, and reads the wallets again (phone: %s)',
    async (phone) => {
      if (phone) vi.stubGlobal('matchMedia', phoneMedia());
      const { reads } = open({
        wallets: broken,
        overview: { ...OVERVIEW, todayTransactions: [] },
      });
      const wallets = await region('Ví');
      const retry = await within(wallets).findByRole('button', {
        name: 'Thử lại: Không tải được ví.',
      });
      const before = [reads('wallets'), reads('overview'), reads('budget')];

      await user().click(retry);

      await waitFor(() => expect(reads('wallets')).toBeGreaterThan(before[0]!));
      expect([reads('overview'), reads('budget')]).toEqual(before.slice(1));
    },
  );

  it('fails the figure of the debts alone, and reads the debts again', async () => {
    const { reads } = open({ debts: broken });
    const owed = await region('Nợ còn lại');
    const retry = await within(owed).findByRole('button', {
      name: 'Thử lại: Không tải được khoản nợ.',
    });
    const before = [reads('debts'), reads('overview')];

    await user().click(retry);

    await waitFor(() => expect(reads('debts')).toBeGreaterThan(before[0]!));
    expect(reads('overview')).toBe(before[1]);
    expect(screen.getByText('Tổng tài sản · 2 ví')).toBeTruthy();
  });

  it('keeps the other blocks when `/overview` fails (AC-4)', async () => {
    let fail = true;
    open({ overview: () => (fail ? broken() : json(OVERVIEW)) });

    // The total, "Thu", "Chi", and today's rows are of that read, and nothing
    // else is.
    await waitFor(() =>
      expect(screen.getAllByRole('button', { name: /^Thử lại/ })).toHaveLength(
        4,
      ),
    );
    const why = 'Hệ thống đang gặp sự cố. Vui lòng thử lại sau.';
    for (const name of ['Thu tháng 11', 'Chi tháng 11']) {
      const card = await region(name);
      expect(within(card).getByRole('alert').textContent).toBe(why);
      expect(
        within(card).getByRole('button', { name: `Thử lại: ${why}` }),
      ).toBeTruthy();
    }
    // The budget left and the debts have reads of their own.
    const left = await region('Ngân sách còn lại');
    await waitFor(() => expect(left.textContent).toContain('₫'));
    expect(within(left).queryByRole('alert')).toBeNull();
    const owed = await region('Nợ còn lại');
    await waitFor(() => expect(owed.textContent).toContain('khoản nợ'));
    expect(within(owed).queryByRole('alert')).toBeNull();
    await region(BUDGET_TITLE);
    await screen.findByText('Netflix');
    // The wallets are of a read of their own.
    expect(await screen.findByRole('list', { name: 'Ví' })).toBeTruthy();
    expect(screen.queryByText('Tổng tài sản · 2 ví')).toBeNull();

    fail = false;
    await user().click(screen.getAllByRole('button', { name: /^Thử lại/ })[0]!);
    expect(await screen.findByText('Tổng tài sản · 2 ví')).toBeTruthy();
  });
});

describe('the changes of S01', () => {
  const changed = (total: OverviewInsights['changes']['total']) => ({
    ...INSIGHTS,
    changes: { ...INSIGHTS.changes, total },
  });

  it('says how the total moved since the same day last month', async () => {
    open();
    await loaded();

    const change = await screen.findByTestId('total-change');
    expect(change.textContent).toMatch(/^3,4%\+6\.150\.000\s₫ so với 26\/10$/);
    expect(change.firstElementChild!.className.split(' ')).toContain(
      'bg-success-soft',
    );
    // The month's net beside the total is gone.
    expect(change.parentElement!.textContent).not.toContain('tháng này');
  });

  it('draws a fall plain, and no percent of nothing', async () => {
    open({
      insights: changed({ day: '2026-10-26', previous: 200n, amount: -3n }),
    });
    const fallen = await screen.findByTestId('total-change');
    expect(fallen.textContent).toMatch(/^1,5%−3\s₫ so với 26\/10$/);
    expect(fallen.firstElementChild!.className.split(' ')).toContain(
      'bg-surface-2',
    );
  });

  it('leaves out the pill where nothing was held', async () => {
    open({
      insights: changed({ day: '2026-10-26', previous: 0n, amount: 0n }),
    });

    expect((await screen.findByTestId('total-change')).textContent).toMatch(
      /^0\s₫ so với 26\/10$/,
    );
  });

  it('says nothing of a total that had no earlier day', async () => {
    open({ insights: changed(null) });
    await loaded();
    await screen.findByText('+12,4 tr tháng này');

    expect(screen.queryByTestId('total-change')).toBeNull();
    expect(screen.queryByText(/so với 26\/10/)).toBeNull();
  });

  it('draws the total and the cards of a phone in its band', async () => {
    vi.stubGlobal('matchMedia', phoneMedia());
    open();

    const change = await screen.findByTestId('total-change');
    expect(change.firstElementChild!.className.split(' ')).toContain(
      'bg-band-good-soft',
    );
    expect(change.textContent).toContain('so với 26/10');
    expect(await screen.findByText('−782k tháng này')).toBeTruthy();
    // The chips stand on a phone; no line does.
    expect((await region('Thu tháng 11')).textContent).toContain(
      'Tăng 16%so với T10',
    );
    expect((await region('Chi tháng 11')).textContent).toContain(
      'Giảm 6%so với T10',
    );
    expect(screen.queryAllByTestId('trend-line')).toHaveLength(0);
  });
});

describe('the lines and chips of the figure cards', () => {
  const lineOf = (card: HTMLElement) =>
    within(card).queryByTestId('trend-line');
  const four = async () => ({
    income: await region('Thu tháng 11'),
    spent: await region('Chi tháng 11'),
    budget: await region('Ngân sách còn lại'),
    debt: await region('Nợ còn lại'),
  });

  it('draws a line on each of four cards, and a chip on three', async () => {
    open();
    await loaded();
    const cards = await four();
    await waitFor(() =>
      expect(screen.getAllByTestId('trend-line')).toHaveLength(4),
    );

    expect(lineOf(cards.income)!.getAttribute('class')).toContain(
      'text-success',
    );
    for (const card of [cards.spent, cards.budget, cards.debt]) {
      expect(lineOf(card)!.getAttribute('class')).toContain('text-primary');
    }
    expect(cards.debt.textContent).toContain('Giảm 4,8 trso với T10');
    expect(cards.debt.textContent).toContain('khoản nợ');
    // Less owed and less spent are good news; so is more income.
    for (const card of [cards.income, cards.spent, cards.debt]) {
      expect(
        within(card).getByText(/^(Tăng|Giảm)$/).parentElement!.className,
      ).toContain('bg-success-soft');
    }
    expect(cards.budget.textContent).not.toContain('so với');
  });

  it('draws worse news plain, and under 1% as near', async () => {
    open({
      insights: {
        ...INSIGHTS,
        income: { ...INSIGHTS.income, previousTotal: 40_000_000n },
        spending: { ...INSIGHTS.spending, previousTotal: 17_430_000n },
        trends: {
          debt: [
            { month: '2026-10', owed: 5n },
            { month: '2026-11', owed: 5n },
          ],
          budget: INSIGHTS.trends.budget.slice(-2),
        },
        cashFlow: INSIGHTS.cashFlow.slice(-2),
      },
    });
    await loaded();
    const cards = await four();
    await waitFor(() =>
      expect(screen.getAllByTestId('trend-line')).toHaveLength(4),
    );

    expect(cards.income.textContent).toContain('Giảm 20%so với T10');
    expect(
      within(cards.income).getByText('Giảm').parentElement!.className,
    ).toContain('bg-surface-2');
    expect(cards.spent.textContent).toContain('Gần bằng T10');
    expect(cards.debt.textContent).toContain('Không đổi so với T10');
  });

  it('keeps the lines of the cards without anything to compare', async () => {
    open({
      insights: {
        ...INSIGHTS,
        income: { ...INSIGHTS.income, previousTotal: 0n },
        spending: { ...INSIGHTS.spending, previousTotal: 0n },
        trends: { debt: INSIGHTS.trends.debt.slice(-1), budget: [] },
        cashFlow: INSIGHTS.cashFlow.slice(-1),
      },
    });
    await loaded();
    const cards = await four();

    expect(cards.income.textContent).toContain(
      'Lương 28 tr · Freelance 2,5 tr · khác 1,5 tr',
    );
    await waitFor(() =>
      expect(cards.spent.textContent).toContain('còn 4 ngày'),
    );
    expect(cards.spent.textContent).toContain('54%thu nhập');
    expect(cards.debt.textContent).not.toContain('so với');
    expect(screen.queryAllByTestId('trend-line')).toHaveLength(0);
  });

  it('draws nothing of the past of a workspace without a debt', async () => {
    open({ debts: sampleView({ debts: [] }) });
    await loaded();
    const cards = await four();
    await waitFor(() =>
      expect(screen.getAllByTestId('trend-line')).toHaveLength(3),
    );

    expect(lineOf(cards.debt)).toBeNull();
    expect(cards.debt.textContent).toContain('Không còn khoản nợ');
    expect(cards.debt.textContent).not.toContain('so với');
  });

  it('keeps the day of the cash flow inside the month that was read', async () => {
    open({
      insights: {
        ...INSIGHTS,
        month: '2026-10',
        cashFlow: INSIGHTS.cashFlow.slice(0, -1),
      },
    });
    const flow = await region('Dòng tiền');
    await within(flow).findByRole('radiogroup');

    expect(flow.textContent).toContain('Tháng 10 · đến 31/10');
  });
});

describe('the charts of S01', () => {
  const months = (flow: HTMLElement) =>
    within(flow).getAllByRole('button', { name: /^Tháng \d+\/\d{4}:/ });

  it('draws the cash flow of 6, 3, and 12 months, each with its sums', async () => {
    open();
    const flow = await region('Dòng tiền');
    await within(flow).findByRole('radiogroup');
    const total = screen.getByText(/^Tổng tài sản · /);
    expect(
      total.compareDocumentPosition(flow) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(screen.queryByRole('img', { name: /^Tổng tài sản/ })).toBeNull();

    expect(flow.textContent).toContain('Thu và chi 6 tháng gần nhất');
    expect(flow.textContent).toMatch(/Thu 6 tháng180\.000\.000\s₫/);
    expect(flow.textContent).toMatch(/Chi 6 tháng120\.000\.000\s₫/);
    expect(flow.textContent).toContain('Tỉ lệ tiết kiệm33,3%');
    expect(flow.textContent).toMatch(
      /Tháng 11 · đến 26\/11Thu 32 tr · Chi 17,44 tr/,
    );
    expect(months(flow)).toHaveLength(6);
    for (const month of months(flow)) {
      expect(month.querySelectorAll('[data-bar]')).toHaveLength(2);
    }
    const [income, expense] = Array.from(
      months(flow).at(-1)!.querySelectorAll<HTMLElement>('[data-bar]'),
    );
    expect(income!.className).toContain('bg-primary');
    expect(expense!.className).toContain('bg-warning');
    // The highest bar of the range is the full one.
    expect(income!.style.height).toBe('100%');
    expect(expense!.style.height).toBe('54.5%');
    expect(income!.className).not.toContain('opacity-55');
    expect(months(flow)[0]!.querySelector('[data-bar]')!.className).toContain(
      'opacity-55',
    );

    await user().click(within(flow).getByRole('radio', { name: '3T' }));
    expect(months(flow)).toHaveLength(3);
    expect(flow.textContent).toMatch(/Thu 3 tháng93\.000\.000\s₫/);
    expect(flow.textContent).toContain('Tỉ lệ tiết kiệm35,4%');

    await user().click(within(flow).getByRole('radio', { name: '1N' }));
    expect(months(flow).map((month) => month.textContent)).toEqual(
      [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((month) => `T${month}`),
    );
    expect(flow.textContent).toContain('Tỉ lệ tiết kiệm36,3%');
  });

  it('floats the figures of a pointed, focused, or tapped month', async () => {
    open();
    const flow = await region('Dòng tiền');
    const august = await within(flow).findByRole('button', {
      name: 'Tháng 8/2026: Thu 30.000.000 ₫, Chi 19.000.000 ₫',
    });
    expect(screen.queryByTestId('chart-tooltip')).toBeNull();

    fireEvent.mouseEnter(august);
    const pill = screen.getByTestId('chart-tooltip');
    expect(pill.className).toContain('shadow-popover');
    expect(pill.textContent).toMatch(
      /^Tháng 8\/2026Thu 30\.000\.000\s₫Chi 19\.000\.000\s₫$/,
    );
    fireEvent.mouseLeave(august.parentElement!.parentElement!);
    expect(screen.queryByTestId('chart-tooltip')).toBeNull();

    fireEvent.focus(august);
    expect(screen.getByTestId('chart-tooltip')).toBeTruthy();
    fireEvent.blur(august);
    expect(screen.queryByTestId('chart-tooltip')).toBeNull();
    fireEvent.click(august);
    expect(screen.getByTestId('chart-tooltip')).toBeTruthy();

    // A new range starts without a pointed month.
    await user().click(within(flow).getByRole('radio', { name: '3T' }));
    expect(screen.queryByTestId('chart-tooltip')).toBeNull();
  });

  it('shows the months there are, and says a loss without a green rate', async () => {
    open({
      insights: {
        ...INSIGHTS,
        cashFlow: [{ month: '2026-11', income: 100n, expense: 150n }],
      },
    });
    const flow = await region('Dòng tiền');
    await within(flow).findByRole('radiogroup');

    expect(flow.textContent).toContain('Thu và chi 1 tháng gần nhất');
    expect(months(flow)).toHaveLength(1);
    expect(within(flow).getByText('−50,0%').className).toContain(
      'text-warning',
    );
  });

  it('says nothing of a rate without income', async () => {
    open({
      insights: {
        ...INSIGHTS,
        cashFlow: [{ month: '2026-11', income: 0n, expense: 150n }],
      },
    });
    const flow = await region('Dòng tiền');
    await within(flow).findByRole('radiogroup');

    expect(flow.textContent).not.toContain('Tỉ lệ tiết kiệm');
  });

  it('says that months without a figure hold none, and keeps the ranges', async () => {
    open({
      insights: {
        ...INSIGHTS,
        cashFlow: INSIGHTS.cashFlow.map((each, index) => ({
          ...each,
          // An entry before the range is not in it.
          income: index === 0 ? 5n : 0n,
          expense: 0n,
        })),
      },
    });
    const flow = await region('Dòng tiền');

    expect(
      await within(flow).findByText('Chưa có khoản thu hay chi nào.'),
    ).toBeTruthy();
    expect(
      within(flow).queryAllByRole('button', { name: /^Tháng/ }),
    ).toHaveLength(0);
    await user().click(within(flow).getByRole('radio', { name: '1N' }));
    expect(months(flow)).toHaveLength(12);
  });

  const remark = 'Hóa đơn tăng 29% so với cùng kỳ T10';

  it('names under the categories the one that rose the most', async () => {
    open();
    const categories = await region('Chi theo danh mục');
    await within(categories).findByRole('img');

    expect(categories.textContent?.endsWith(remark)).toBe(true);
    expect(within(categories).getByText('−6% so với T10')).toBeTruthy();
  });

  it('says nothing under categories that did not rise', async () => {
    open({
      insights: {
        ...INSIGHTS,
        spending: {
          ...INSIGHTS.spending,
          categories: INSIGHTS.spending.categories.map((each) => ({
            ...each,
            previous: each.amount,
          })),
        },
      },
    });
    const categories = await region('Chi theo danh mục');
    await within(categories).findByRole('img');

    expect(categories.textContent).not.toContain('so với cùng kỳ');
  });

  it('ends the opened row of a phone with the same remark', async () => {
    vi.stubGlobal('matchMedia', phoneMedia());
    open();

    await user().click(
      await screen.findByRole('button', { name: /^Chi theo danh mục/ }),
    );

    expect(
      await screen.findByText(
        (_, node) => node?.tagName === 'P' && node.textContent === remark,
      ),
    ).toBeTruthy();
    noRegion('Dòng tiền');
  });

  it('names every part of the spending, in the tints of its categories', async () => {
    open();
    const categories = await region('Chi theo danh mục');
    const bar = await within(categories).findByRole('img');

    expect(bar.getAttribute('aria-label')).toBe(
      'Chi theo danh mục: Ăn uống 30%, Hóa đơn 18%, Mua sắm 14%, Giải trí 11%, Di chuyển 9%, Học tập 7%, Khác 12%',
    );
    const segments = Array.from(bar.children) as HTMLElement[];
    for (const each of segments.slice(0, -1)) {
      expect(each.className).toMatch(/bg-tint-\w+-fg/);
    }
    expect(segments.at(-1)!.className).toContain('bg-text-muted');

    const rows = within(categories).getAllByRole('listitem');
    expect(rows).toHaveLength(7);
    for (const [index, each] of rows.entries()) {
      expect(each.textContent).toContain(segments[index]!.dataset.segment);
    }
    expect(rows[0]!.textContent).toContain('30%5.200.000₫');
    expect(rows[6]!.textContent).toContain('2.090.000₫');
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

describe('the getting-started card (ADR-083)', () => {
  const CARD = 'Bắt đầu với FinTrack';
  const NEW_WORKSPACE: Answers = {
    gettingStarted: { transaction: false },
    budget: NO_PLAN,
    aiProviders: { providers: [] },
  };
  const card = () => region(CARD);
  const stepRows = (scope: HTMLElement) =>
    within(scope)
      .getAllByRole('listitem')
      .map((item) => item.textContent);

  it.each([false, true])(
    'shows the true state of the four steps (AC-2, phone %s)',
    async (phone) => {
      if (phone) vi.stubGlobal('matchMedia', phoneMedia());
      open(NEW_WORKSPACE);
      const scope = await card();

      expect(scope.textContent).toContain('Đã xong 1/3 bước cần thiết');
      const rows = stepRows(scope);
      expect(rows).toHaveLength(4);
      expect(rows[0]).toContain('Tạo ví');
      expect(rows[0]).toContain('Đã xong');
      for (const index of [1, 2, 3])
        expect(rows[index]).not.toContain('Đã xong');
      expect(rows[3]).toContain('Không bắt buộc');
    },
  );

  it('counts only wallets that are not archived, and only enabled providers (AC-2)', async () => {
    open({
      ...NEW_WORKSPACE,
      wallets: {
        wallets: WALLETS.wallets.map((wallet) => ({
          ...wallet,
          archivedAt: '2026-11-01T00:00:00.000Z',
        })),
      },
      aiProviders: { providers: [profile(1, { enabled: false })] },
    });
    const scope = await card();

    expect(scope.textContent).toContain('Đã xong 0/3 bước cần thiết');
    const rows = stepRows(scope);
    expect(rows[0]).not.toContain('Đã xong');
    expect(rows[3]).not.toContain('Đã xong');
  });

  it('leaves no empty wrapper on a phone once the required steps are done (R1-1)', async () => {
    vi.stubGlobal('matchMedia', phoneMedia());
    const { reads } = open();
    await screen.findByText('Tháng này');
    await waitFor(() =>
      expect(reads('overview/getting-started')).toBeGreaterThan(0),
    );
    await waitFor(() => expect(reads('ai-providers')).toBeGreaterThan(0));
    await waitFor(() =>
      expect(document.querySelectorAll('main div.px-4:empty')).toHaveLength(0),
    );
    noRegion(CARD);
  });

  it('marks the AI step done with an enabled provider', async () => {
    open({ ...NEW_WORKSPACE, aiProviders: { providers: [profile(1)] } });
    const rows = stepRows(await card());
    expect(rows[3]).toContain('Đã xong');
  });

  it.each([
    ['without AI', { providers: [] }],
    ['with AI', { providers: [profile(1)] }],
  ])(
    'is gone once the three required steps are done, %s (AC-3)',
    async (_label, providers) => {
      const { reads } = open({ aiProviders: providers });
      await loaded();
      await waitFor(() => expect(reads('ai-providers')).toBeGreaterThan(0));
      await waitFor(() =>
        expect(reads('overview/getting-started')).toBeGreaterThan(0),
      );
      noRegion(CARD);
    },
  );

  it.each([
    ['loading', pending],
    ['failed', broken],
  ])(
    'stays away while its read is %s, and the other blocks stand (AC-3)',
    async (_label, answer) => {
      open({ ...NEW_WORKSPACE, gettingStarted: answer });
      await region(BUDGET_TITLE).catch(() => undefined);
      await screen.findByText('Lương tháng 11');
      noRegion(CARD);
    },
  );

  it('is not among the blocks of Tùy chỉnh (AC-3)', async () => {
    open(NEW_WORKSPACE);
    const scope = await card();
    // Its only button is the transaction step: nothing closes or hides it.
    expect(
      within(scope)
        .getAllByRole('button')
        .map((each) => each.textContent),
    ).toEqual([expect.stringMatching(/^Ghi giao dịch đầu tiên/)]);
    const actions = user();
    await actions.click(screen.getByRole('button', { name: 'Tùy chỉnh' }));
    const dialog = await screen.findByRole('dialog', {
      name: 'Tùy chỉnh Tổng quan',
    });
    expect(within(dialog).queryByText(/Bắt đầu/)).toBeNull();
  });

  it.each([
    ['Chọn phương pháp ngân sách', '/budget'],
    ['Kết nối AI', '/settings/ai-providers'],
  ])('leads %s to %s (AC-4)', async (name, path) => {
    const { router } = open(NEW_WORKSPACE);
    const scope = await card();
    await user().click(within(scope).getByRole('link', { name }));
    await waitFor(() => expect(router.state.location.pathname).toBe(path));
  });

  it('names an open step by its title alone, and describes it by its line (ADR-083)', async () => {
    open({ ...NEW_WORKSPACE, wallets: { wallets: [] } });
    const scope = await card();
    const steps = [
      ['link', 'Tạo ví', 'Ví mặc định cũng được tính.'],
      [
        'button',
        'Ghi giao dịch đầu tiên',
        'Một khoản thu, chi hoặc chuyển ví.',
      ],
      [
        'link',
        'Chọn phương pháp ngân sách',
        'Chia thu nhập theo cách hợp với bạn.',
      ],
      ['link', 'Kết nối AI', 'Nhập nhanh bằng câu tự nhiên. Không bắt buộc'],
    ] as const;
    for (const [role, name, description] of steps) {
      expect(within(scope).getByRole(role, { name, description })).toBeTruthy();
    }
  });

  it('leads an undone wallet step to the wallets (AC-4)', async () => {
    const { router } = open({ ...NEW_WORKSPACE, wallets: { wallets: [] } });
    const scope = await card();
    await user().click(within(scope).getByRole('link', { name: 'Tạo ví' }));
    await waitFor(() =>
      expect(router.state.location.pathname).toBe('/wallets'),
    );
  });

  it('opens the add form from the transaction step, and a done step has no action (AC-4)', async () => {
    open(NEW_WORKSPACE);
    const scope = await card();
    expect(within(scope).queryByRole('link', { name: 'Tạo ví' })).toBeNull();
    await user().click(
      within(scope).getByRole('button', { name: 'Ghi giao dịch đầu tiên' }),
    );
    expect(
      await screen.findByRole('dialog', { name: 'Thêm giao dịch' }),
    ).toBeTruthy();
  });

  it('reads the step again after a save, without a reload (AC-5)', async () => {
    let saved = false;
    const inner = overviewFetch({
      ...NEW_WORKSPACE,
      gettingStarted: () => json({ transaction: saved }),
    });
    const fetchMock = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        if (
          init?.method === 'POST' &&
          String(input) === `/api/workspaces/${WS_ID}/transactions`
        ) {
          saved = true;
          return json(row(90, { title: 'Bữa trưa' }), 201);
        }
        return inner(input);
      },
    );
    vi.stubGlobal('fetch', fetchMock);
    const router = createAppRouter(
      createMemoryHistory({ initialEntries: ['/'] }),
    );
    render(
      <App
        router={router}
        queryClient={
          new QueryClient({ defaultOptions: { queries: { retry: false } } })
        }
      />,
    );
    const scope = await card();
    const actions = user();
    await actions.click(
      within(scope).getByRole('button', { name: 'Ghi giao dịch đầu tiên' }),
    );
    await screen.findByRole('dialog', { name: 'Thêm giao dịch' });
    await actions.type(screen.getByRole('textbox', { name: 'Số tiền' }), '52k');
    await actions.type(
      screen.getByRole('textbox', { name: 'Tên giao dịch' }),
      'Bữa trưa',
    );
    await actions.click(screen.getByRole('button', { name: 'Lưu giao dịch' }));

    await waitFor(() =>
      expect(stepRows(screen.getByRole('region', { name: CARD }))[1]).toContain(
        'Đã xong',
      ),
    );
    expect(screen.getByRole('region', { name: CARD }).textContent).toContain(
      'Đã xong 2/3 bước cần thiết',
    );
  });
});
