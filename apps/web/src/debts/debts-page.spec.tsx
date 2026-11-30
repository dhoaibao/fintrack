import { debtsViewSchema, type DebtsView } from '@fintrack/shared';
import { QueryClient } from '@tanstack/react-query';
import { createMemoryHistory } from '@tanstack/react-router';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { App } from '../app.js';
import { createAppRouter } from '../routes.js';
import { card, debt, emptyView, id, sampleView } from './test-data.js';

vi.mock('../lib/auth-client.js', () => ({
  authClient: {
    useSession: () => ({
      data: { user: { id: 'u1', name: 'Minh Anh', email: 'a@example.com' } },
      isPending: false,
      isRefetching: false,
      error: null,
    }),
    signUp: { email: vi.fn() },
    signIn: { email: vi.fn() },
    signOut: vi.fn(),
    sendVerificationEmail: vi.fn(),
  },
}));

const WS_ID = id(100);

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status });

interface Server {
  view: DebtsView;
  role: string;
  /** While set, the debts read answers this instead. */
  debtsAnswer: (() => Response | Promise<Response>) | null;
  writes: string[];
}

function open(
  options: Partial<Server> & { path?: string; phone?: boolean } = {},
) {
  const server: Server = {
    view: sampleView(),
    role: 'owner',
    debtsAnswer: null,
    writes: [],
    ...options,
  };
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = input.toString();
      const method = init?.method ?? 'GET';
      if (method !== 'GET') server.writes.push(`${method} ${url}`);
      if (url === '/api/workspaces') {
        return json({
          workspaces: [
            {
              id: WS_ID,
              name: 'Cá nhân',
              currency: 'VND',
              timezone: 'Asia/Ho_Chi_Minh',
              monthStartDay: 1,
              role: server.role,
            },
          ],
        });
      }
      if (url.endsWith('/debts')) {
        return server.debtsAnswer
          ? server.debtsAnswer()
          : json(z.encode(debtsViewSchema, server.view));
      }
      return json({ code: 'NOT_FOUND', message: 'none' }, 404);
    }),
  );
  if (options.phone) {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query === '(max-width: 1023px)',
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
  }
  const router = createAppRouter(
    createMemoryHistory({ initialEntries: [options.path ?? '/debts'] }),
  );
  render(
    <App
      router={router}
      queryClient={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    />,
  );
  return { server, router };
}

const debtList = () => screen.findByRole('list', { name: 'Các khoản nợ' });

/** The text of an element, with the money signs kept next to their figures. */
const textOf = (element: Element) => element.textContent ?? '';
const pageText = () => textOf(document.querySelector('main')!);
const namesIn = (list: HTMLElement) =>
  within(list)
    .getAllByRole('link')
    .map((link) => link.textContent);
const classes = (element: Element) => element.className.split(' ');

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(new Date('2026-11-20T05:00:00Z'));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('S06 on a wide screen (AC-1)', () => {
  it('shows the total, the forecast, the due and extra cards, and the strategies', async () => {
    const { server } = open();
    await debtList();

    expect(screen.getByRole('heading', { level: 1, name: 'Nợ' })).toBeTruthy();
    for (const part of [
      'Trả theo chiến lược Avalanche · cập nhật số dư từ sao kê mỗi tháng',
      'Tổng dư nợ · 4 khoản',
      '30.220.000₫',
      '−3.290.000 ₫ tháng này',
      'Trả tối thiểu / tháng3.290.000 ₫',
      'Lãi còn phải trả1.456.251 ₫',
      '08/2027 · còn 9 tháng',
      'Thẻ tín dụng VIB đến hạn 05/12',
      'Trả đủ 6.420.000 ₫ để không bị tính lãi 28%/năm.',
      'Trả thêm mỗi tháng500.000₫',
      'Thêm 500.000 ₫ → hết nợ sớm 1 tháng',
      'Avalanche tiết kiệm 231.024 ₫ lãi',
    ]) {
      expect(pageText()).toContain(part);
    }
    expect(
      screen.getByRole('img', { name: 'Dư nợ giảm về 0 vào 08/2027' }),
    ).toBeTruthy();
    expect(
      within(screen.getByRole('list', { name: 'Thứ tự trả theo Avalanche' }))
        .getAllByRole('listitem')
        .map(textOf),
    ).toEqual([
      'Thẻ tín dụng VIB 28%',
      'Vay mua xe máy 12%',
      'Trả góp laptop',
      'Vay anh Tuấn',
    ]);
    expect(
      screen.getByRole('list', { name: 'Thứ tự trả theo Snowball' }),
    ).toBeTruthy();
    // Nothing on the screen writes yet.
    expect(server.writes).toEqual([]);
    expect(screen.queryByRole('button', { name: /Thêm khoản nợ/ })).toBeNull();
    expect(
      screen.queryByRole('button', { name: 'Ghi nhận đã trả' }),
    ).toBeNull();
  });

  it('lists the debts in priority order, with the tag on the first', async () => {
    open();
    const list = await debtList();

    expect(pageText()).toContain('Các khoản nợ · thứ tự trả theo Avalanche');
    expect(namesIn(list)).toEqual([
      'Thẻ tín dụng VIB',
      'Vay mua xe máy',
      'Trả góp laptop',
      'Vay anh Tuấn',
    ]);
    const rows = within(list).getAllByRole('listitem').map(textOf);
    expect(rows[0]).toContain('Trả trước · lãi cao nhất');
    expect(rows[0]).toContain('Hạn mức 30 tr');
    expect(rows[0]).toContain('28%/năm');
    expect(rows[0]).toContain('Đã dùng 21% hạn mức');
    expect(rows[0]).toContain('640.000 ₫ · 05/12');
    expect(rows[1]).not.toContain('Trả trước');
    expect(rows[1]).toContain('FE Credit');
    expect(rows[1]).toContain('Đã trả 40%');
    expect(rows[3]).toContain('Vay cá nhân');
    expect(rows[3]).toContain('— · Linh hoạt');
    expect(
      within(list)
        .getByRole('progressbar', { name: 'Phần đã trả của Trả góp laptop' })
        .getAttribute('aria-valuenow'),
    ).toBe('66');
  });
});

describe('S06 on a phone (AC-2)', () => {
  it('shows the switch, the total, the strategy, and the rows', async () => {
    open({ phone: true });
    const list = await debtList();

    expect(
      screen.getByRole('heading', { level: 1, name: 'Mục tiêu' }),
    ).toBeTruthy();
    const sections = screen.getByRole('navigation', {
      name: 'Mục tiêu hay nợ',
    });
    expect(
      within(sections)
        .getByRole('link', { name: 'Nợ' })
        .getAttribute('aria-current'),
    ).toBe('page');
    for (const part of [
      'Tổng dư nợ30.220.000₫',
      'Hết nợ dự kiến08/2027',
      'Trả khoản lãi cao nhất trước. So với Snowball, tiết kiệm 231.024 ₫ tiền lãi.',
    ]) {
      expect(pageText()).toContain(part);
    }
    expect(
      screen.getByRole('img', { name: 'Dư nợ giảm về 0 vào 08/2027' }),
    ).toBeTruthy();

    const strategy = screen.getByRole('group', { name: 'Chiến lược' });
    const buttons = within(strategy).getAllByRole('button');
    expect(
      buttons.map((button) => [
        button.textContent,
        button.getAttribute('aria-pressed'),
        (button as HTMLButtonElement).disabled,
      ]),
    ).toEqual([
      ['Avalanche', 'true', true],
      ['Snowball', 'false', true],
    ]);

    const rows = within(list).getAllByRole('listitem').map(textOf);
    expect(rows[0]).toContain('Ưu tiên #128%/năm · hạn 05/12');
    expect(rows[1]).not.toContain('Ưu tiên');
    expect(rows[3]).toContain('0%/năm · hạn Linh hoạt');
  });
});

describe('one debt (AC-3)', () => {
  it('opens a card with its priority and rows', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const { router } = open();
    await user.click(
      within(await debtList()).getByRole('link', { name: 'Thẻ tín dụng VIB' }),
    );

    await waitFor(() =>
      expect(router.state.location.pathname).toBe(`/debts/${id(601)}`),
    );
    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: 'Thẻ tín dụng VIB',
      }),
    ).toBeTruthy();
    for (const part of [
      'Dư nợ · hạn 05/12',
      '28%/năm',
      '6.420.000₫',
      'Đã dùng 21% hạn mức 30.000.000 ₫',
      'Ưu tiên số 1 theo Avalanche',
      'Lãi cao nhất. Trả đủ trước 05/12 để không mất 149.800 ₫ tiền lãi.',
      'Trả tối thiểu640.000 ₫',
      'Ngày đến hạnngày 5 hằng tháng',
      'Ngày sao kêngày 20 hằng tháng',
      'Trả kỳ trước5.800.000 ₫ · 04/11',
    ]) {
      expect(pageText()).toContain(part);
    }
    expect(pageText()).not.toContain('Bên cho vay');

    await user.click(
      screen.getByRole('button', { name: 'Quay lại danh sách nợ' }),
    );
    await waitFor(() => expect(router.state.location.pathname).toBe('/debts'));
  });

  it('shows a loan with its lender and paid share', async () => {
    open({ path: `/debts/${id(602)}`, phone: true });
    await screen.findByRole('heading', { level: 1, name: 'Vay mua xe máy' });

    await waitFor(() =>
      expect(pageText()).toContain('Đã trả 40% của 30.000.000 ₫'),
    );
    expect(pageText()).toContain('Ưu tiên số 2 theo Avalanche');
    expect(pageText()).toContain('Bên cho vayFE Credit');
    expect(pageText()).toContain('Trả kỳ trướcChưa có');
    expect(pageText()).not.toContain('Ngày sao kê');
  });

  it('says that an unknown debt is not there, with a way back', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const { router } = open({ path: `/debts/${id(999)}` });

    await user.click(
      await screen.findByRole('button', { name: 'Về danh sách nợ' }),
    );

    await waitFor(() => expect(router.state.location.pathname).toBe('/debts'));
  });
});

describe('the states of S06 (AC-4)', () => {
  it('shows a labelled skeleton while the debts load', async () => {
    open({ debtsAnswer: () => new Promise<Response>(() => {}) });

    expect(
      await screen.findByRole('status', { name: 'Đang tải khoản nợ' }),
    ).toBeTruthy();
  });

  it('shows a failed read with a way to try again', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const { server } = open({
      debtsAnswer: () => json({ code: 'INTERNAL', message: 'no' }, 500),
    });
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Không tải được khoản nợ. Vui lòng thử lại.',
    );

    server.debtsAnswer = null;
    await user.click(screen.getByRole('button', { name: 'Thử lại' }));

    expect(await debtList()).toBeTruthy();
  });

  it.each([
    [
      'owner',
      'Danh sách nợ cho biết nên trả khoản nào trước và khi nào hết nợ.',
    ],
    ['member', 'Chủ sở hữu chưa thêm khoản nợ nào.'],
  ])('shows an empty screen to the %s', async (role, words) => {
    open({ role, view: emptyView() });

    expect(await screen.findByText('Chưa có khoản nợ nào')).toBeTruthy();
    expect(screen.getByText(words)).toBeTruthy();
    expect(pageText()).not.toContain('Trả theo chiến lược');
  });

  it('lists a paid debt last, without a rank or a priority', async () => {
    const done = debt(5, {
      name: 'Đã xong rồi',
      owed: 0n,
      percent: 100,
      rank: null,
    });
    open({
      view: sampleView({ debts: [...sampleView().debts, done] }),
      path: '/debts',
    });
    const list = await debtList();

    const rows = within(list).getAllByRole('listitem').map(textOf);
    expect(rows).toHaveLength(5);
    expect(rows[4]).toContain('Đã trả xong');
    expect(rows[4]!.startsWith('Đã xong rồi')).toBe(true);
    expect(rows[4]).not.toContain('Tối thiểu · hạn');
    expect(pageText()).toContain('Tổng dư nợ · 4 khoản');
  });

  it('says so when nothing is owed any more', async () => {
    const paid = card({ owed: 0n, percent: 0, rank: null });
    open({
      view: {
        ...emptyView(),
        debts: [paid],
      },
    });
    await debtList();

    expect(pageText()).toContain('Bạn không còn khoản nợ nào.');
    expect(screen.queryByRole('img', { name: /Dư nợ giảm/ })).toBeNull();
    expect(pageText()).not.toContain('đến hạn');
  });

  it('draws no due card when every due debt is paid for its cycle', async () => {
    open({
      view: sampleView({
        debts: sampleView().debts.map((each) => ({
          ...each,
          paidThisCycle: true,
        })),
      }),
    });
    await debtList();

    expect(pageText()).not.toContain('đến hạn');
    expect(pageText()).toContain('Trả thêm mỗi tháng');
  });

  it.each([false, true])(
    'says when no debt-free month exists (phone: %s)',
    async (phone) => {
      const endless = {
        order: sampleView().strategies.avalanche.order,
        debtFreeMonth: null,
        months: null,
        totalInterest: null,
      };
      open({
        phone,
        view: sampleView({
          strategies: { avalanche: endless, snowball: endless },
          monthsWithoutExtra: null,
        }),
      });
      await debtList();

      expect(pageText()).toContain(
        'Với số tiền trả hiện tại, nợ chưa trả hết được.',
      );
      expect(screen.queryByRole('img', { name: /Dư nợ giảm/ })).toBeNull();
      expect(pageText()).not.toContain('tiết kiệm');
      expect(pageText()).toContain(
        phone ? 'Hết nợ dự kiếnChưa tính được' : 'Lãi còn phải trả—',
      );
    },
  );
});

describe('the shell around a debt (AC-5)', () => {
  it.each(['/debts', `/debts/${id(601)}`])(
    'marks Nợ on a wide screen and Mục tiêu on the phone bar on %s',
    async (path) => {
      open({ path });
      const desktop = await screen.findByRole('navigation', {
        name: 'Điều hướng',
      });
      const bar = screen.getByRole('navigation', { name: 'Điều hướng dưới' });

      expect(
        classes(within(desktop).getByRole('link', { name: 'Nợ' })),
      ).toContain('bg-ink-900');
      expect(
        classes(within(bar).getByRole('link', { name: 'Mục tiêu' })),
      ).toContain('bg-ink-900');
    },
  );

  it('hides the phone header and bottom bar on a debt only', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    open({ path: `/debts/${id(601)}`, phone: true });
    const header = () => screen.getByText('Xin chào').closest('header')!;
    const bottom = () =>
      screen.getByRole('navigation', { name: 'Điều hướng dưới' })
        .parentElement!;
    await screen.findByRole('heading', { level: 1, name: 'Thẻ tín dụng VIB' });
    expect(classes(header())).toContain('hidden');
    expect(classes(bottom())).toContain('hidden');

    await user.click(
      screen.getByRole('button', { name: 'Quay lại danh sách nợ' }),
    );

    await debtList();
    expect(classes(header())).not.toContain('hidden');
    expect(classes(bottom())).not.toContain('hidden');
  });
});
