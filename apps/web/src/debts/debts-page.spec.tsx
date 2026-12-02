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

const setWidth = (width: number) =>
  Object.defineProperty(window, 'innerWidth', {
    value: width,
    writable: true,
    configurable: true,
  });

function open(
  options: Partial<Server> & {
    path?: string;
    phone?: boolean;
    width?: number;
  } = {},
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
  setWidth(options.width ?? (options.phone ? 390 : 1440));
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
const main = () => within(screen.getByRole('main'));
const user = () => userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
const namesIn = (list: HTMLElement) =>
  within(list)
    .getAllByRole('link')
    .map((link) => link.textContent);

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(new Date('2026-11-20T05:00:00Z'));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  setWidth(1024);
});

describe('S06 from 768px', () => {
  it('shows the total, the payment, the extra amount, and the strategies', async () => {
    const { server } = open();
    await debtList();

    expect(main().getByRole('heading', { level: 1, name: 'Nợ' })).toBeTruthy();
    for (const part of [
      'Trả theo chiến lược Avalanche · cập nhật số dư từ sao kê mỗi tháng',
      'Tổng dư nợ · 4 khoản',
      '30.220.000₫',
      '−3.290.000 ₫ tháng này',
      'Hết nợ dự kiến 08/2027',
      '28%/năm · ưu tiên #1',
      '12%/năm · hạn ngày 15',
      '0%/năm · linh hoạt',
      'Trả tối thiểu / tháng3.290.000 ₫',
      'Lãi còn phải trả1.456.251 ₫',
      'Thẻ tín dụng VIB đến hạn 05/12 · còn 15 ngày',
      'Trả đủ 6.420.000 ₫ để không bị tính lãi 28%/năm.',
      'Trả thêm mỗi tháng500.000₫→ hết nợ sớm 1 tháng',
      'Avalanche tiết kiệm 231.024 ₫ tiền lãi',
    ]) {
      expect(pageText()).toContain(part);
    }
    expect(
      main().getByRole('img', { name: 'Dư nợ giảm về 0 vào 08/2027' }),
    ).toBeTruthy();
    expect(
      within(main().getByRole('list', { name: 'Thứ tự trả theo Avalanche' }))
        .getAllByRole('listitem')
        .map(textOf),
    ).toEqual([
      '1. Thẻ tín dụng VIB',
      '2. Vay mua xe máy',
      '3. Trả góp laptop',
      '4. Vay anh Tuấn',
    ]);
    // Reading the screen writes nothing.
    expect(server.writes).toEqual([]);
  });

  it('holds its own header: search, no bell, and no add from 1024px', async () => {
    open();
    await debtList();

    expect(main().getByRole('button', { name: /^Tìm kiếm/ })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Thông báo/ })).toBeNull();
    expect(main().queryByRole('button', { name: 'Thêm giao dịch' })).toBeNull();
  });

  it('lists the debts as a table, in priority order', async () => {
    open();
    const list = await debtList();

    expect(pageText()).toContain('Thứ tự trả theo Avalanche');
    expect(namesIn(list)).toEqual([
      'Thẻ tín dụng VIB',
      'Vay mua xe máy',
      'Trả góp laptop',
      'Vay anh Tuấn',
    ]);
    const rows = within(list).getAllByRole('listitem').map(textOf);
    expect(rows[0]).toContain('Thẻ tín dụng · hạn mức 30 tr');
    expect(rows[0]).toContain('28%/năm');
    expect(rows[0]).toContain('Đã dùng 21% hạn mức');
    expect(rows[0]).toContain('Tối thiểu · hạn640.000 · ngày 5');
    expect(rows[1]).toContain('Trả góp · FE Credit');
    expect(rows[1]).toContain('Đã trả 40%');
    expect(rows[3]).toContain('— · Linh hoạt');
    expect(
      within(list)
        .getByRole('progressbar', { name: 'Phần đã trả của Trả góp laptop' })
        .getAttribute('aria-valuenow'),
    ).toBe('66');
  });

  it('lists rows and adds a transaction below 1024px', async () => {
    open({ width: 900 });
    const list = await debtList();

    expect(textOf(list)).toContain('28%/năm · ưu tiên #1');
    expect(pageText()).not.toContain('Tối thiểu · hạn');
    await user().click(main().getByRole('button', { name: 'Thêm giao dịch' }));
    expect(
      await screen.findByRole('dialog', { name: 'Thêm giao dịch' }),
    ).toBeTruthy();
  });
});

describe('S06 on a phone', () => {
  it('shows the header, the switch, the total, the strategy, and the rows', async () => {
    open({ phone: true });
    const list = await debtList();

    expect(main().getByRole('heading', { level: 1, name: 'Nợ' })).toBeTruthy();
    for (const name of [/^Tìm kiếm/, /^Thông báo/, /^Thêm khoản nợ$/]) {
      expect(main().getByRole('button', { name })).toBeTruthy();
    }
    expect(screen.queryByRole('button', { name: 'Tài khoản' })).toBeNull();
    const sections = main().getByRole('navigation', {
      name: 'Mục tiêu hay nợ',
    });
    const current = within(sections).getByRole('link', { current: 'page' });
    expect(current.textContent).toBe('Nợ');
    expect(current.className).toContain('after:-inset-y-1.25');
    for (const part of [
      'Tổng dư nợ · 4 khoản30.220.000₫',
      'Thẻ tín dụng VIB đến hạn 05/12 · còn 15 ngày',
      'Trả khoản lãi cao nhất trước. So với Snowball, tiết kiệm 231.024 ₫ tiền lãi.',
      'Trả thêm mỗi tháng · 500.000 ₫',
    ]) {
      expect(pageText()).toContain(part);
    }

    const strategy = main().getByRole('group', { name: 'Chiến lược' });
    expect(
      within(strategy)
        .getAllByRole('button')
        .map((button) => [
          button.textContent,
          button.getAttribute('aria-pressed'),
          (button as HTMLButtonElement).disabled,
        ]),
    ).toEqual([
      ['Avalanche', 'true', false],
      ['Snowball', 'false', false],
    ]);

    const rows = within(list).getAllByRole('listitem').map(textOf);
    expect(rows[0]).toContain('28%/năm · ưu tiên #1');
    expect(rows[3]).toContain('0%/năm · linh hoạt');
  });
});

describe('one debt', () => {
  it('opens a card with its header, summary, notes, and rows', async () => {
    const actions = user();
    const { router } = open();
    await actions.click(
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
      'Thẻ tín dụng · ưu tiên #1 theo Avalanche',
      'Dư nợ6.420.000₫',
      'Đã dùng 21% hạn mức 30.000.000 ₫28%/năm',
      'Đến hạn 05/12 · còn 15 ngày',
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
    expect(main().getByRole('button', { name: 'Sửa khoản nợ' })).toBeTruthy();
    expect(
      main().getAllByRole('button', { name: 'Ghi nhận đã trả' }),
    ).toHaveLength(2);

    await actions.click(main().getByRole('link', { name: 'Nợ' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/debts'));
  });

  it('is a sub-page on a phone, with a pay button under it', async () => {
    const { router } = open({ path: `/debts/${id(602)}`, phone: true });
    await screen.findByRole('heading', { level: 1, name: 'Vay mua xe máy' });

    await waitFor(() =>
      expect(pageText()).toContain('Đã trả 40% của 30.000.000 ₫'),
    );
    expect(pageText()).toContain('Ưu tiên số 2 theo Avalanche');
    expect(pageText()).toContain('Bên cho vayFE Credit');
    expect(pageText()).toContain('Trả kỳ trướcChưa có');
    expect(pageText()).not.toContain('Ngày sao kê');
    // The board of a phone leaves the payment note out.
    expect(pageText()).not.toContain('Đến hạn 15/12');
    expect(
      main().getAllByRole('button', { name: 'Ghi nhận đã trả' }),
    ).toHaveLength(1);

    await user().click(
      main().getByRole('button', { name: 'Quay lại danh sách nợ' }),
    );
    await waitFor(() => expect(router.state.location.pathname).toBe('/debts'));
  });

  it('says that an unknown debt is not there, with a way back', async () => {
    const { router } = open({ path: `/debts/${id(999)}` });

    await user().click(
      await screen.findByRole('button', { name: 'Về danh sách nợ' }),
    );

    await waitFor(() => expect(router.state.location.pathname).toBe('/debts'));
  });
});

describe('the states of S06', () => {
  it('keeps its header from loading to loaded', async () => {
    let release: (response: Response) => void = () => {};
    const { server } = open({
      debtsAnswer: () =>
        new Promise<Response>((resolve) => {
          release = resolve;
        }),
    });
    expect(
      await screen.findByRole('status', { name: 'Đang tải khoản nợ' }),
    ).toBeTruthy();
    const title = main().getByRole('heading', { level: 1 });
    const create = main().getByRole<HTMLButtonElement>('button', {
      name: 'Thêm khoản nợ',
    });
    expect(create.disabled).toBe(true);

    release(json(z.encode(debtsViewSchema, server.view)));
    await debtList();

    expect(title.isConnected).toBe(true);
    expect(create.isConnected).toBe(true);
    expect(create.disabled).toBe(false);
  });

  it('shows a failed read with a way to try again', async () => {
    const { server } = open({
      debtsAnswer: () => json({ code: 'BAD_REQUEST', message: 'no' }, 400),
    });
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Không tải được khoản nợ. Vui lòng thử lại.',
    );

    server.debtsAnswer = null;
    await user().click(main().getByRole('button', { name: 'Thử lại' }));

    expect(await debtList()).toBeTruthy();
  });

  it('offers the owner a debt, or one of a kind', async () => {
    open({ view: emptyView() });

    expect(
      await screen.findByRole('heading', { name: 'Không có khoản nợ nào' }),
    ).toBeTruthy();
    expect(pageText()).toContain('Chưa có khoản nợ nào');
    expect(pageText()).toContain('gợi ý thứ tự trả có lợi nhất.');
    expect(pageText()).not.toContain('Trả theo chiến lược');
    await user().click(main().getByRole('button', { name: 'Vay cá nhân' }));

    const form = await screen.findByRole('dialog', { name: 'Thêm khoản nợ' });
    expect(
      within(form)
        .getByRole('radio', { name: 'Vay cá nhân' })
        .getAttribute('aria-checked'),
    ).toBe('true');
  });

  it('offers a debt on an empty phone, without the kinds', async () => {
    open({ view: emptyView(), phone: true });

    await screen.findByRole('heading', { name: 'Không có khoản nợ nào' });
    expect(pageText()).toContain('để được nhắc hạn trả.');
    expect(main().queryByRole('button', { name: 'Vay cá nhân' })).toBeNull();
  });

  it('tells a member there is nothing yet, with no control', async () => {
    open({ view: emptyView(), role: 'member' });

    expect(
      await screen.findByText('Chủ sở hữu chưa thêm khoản nợ nào.'),
    ).toBeTruthy();
    for (const name of ['Thêm khoản nợ', 'Vay cá nhân']) {
      expect(screen.queryByRole('button', { name })).toBeNull();
    }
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
    expect(rows[3]).toContain('Vay anh Tuấn');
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
      expect(pageText()).toContain('Hết nợ dự kiến Chưa tính được');
      expect(pageText()).toContain('Lãi còn phải trả—');
    },
  );
});

describe('the shell around a debt (AC-5)', () => {
  const marked = (nav: HTMLElement, name: string) =>
    within(nav).getByRole('link', { name }).getAttribute('aria-current');

  it.each(['/debts', `/debts/${id(601)}`])(
    'marks Nợ beside the page on %s',
    async (path) => {
      open({ path });
      const side = await screen.findByRole('navigation', {
        name: 'Điều hướng',
      });

      expect(marked(side, 'Nợ')).toBe('page');
    },
  );

  it('marks Mục tiêu on the phone bar of the list', async () => {
    open({ path: '/debts', phone: true });
    const bar = await screen.findByRole('navigation', {
      name: 'Điều hướng dưới',
    });

    expect(marked(bar, 'Mục tiêu')).toBe('page');
  });

  it('hides the bottom bar on a debt only', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    open({ path: `/debts/${id(601)}`, phone: true });
    const bottom = () =>
      screen.queryByRole('navigation', { name: 'Điều hướng dưới' });
    await screen.findByRole('heading', { level: 1, name: 'Thẻ tín dụng VIB' });
    expect(bottom()).toBeNull();

    await user.click(
      screen.getByRole('button', { name: 'Quay lại danh sách nợ' }),
    );

    await debtList();
    expect(bottom()).not.toBeNull();
  });
});
