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

  it('holds its own header: no search, no bell, and no add from 1024px', async () => {
    open();
    await debtList();

    // Search and the bell are the side's from 768px (ADR-084).
    expect(main().queryByRole('button', { name: /^Tìm kiếm/ })).toBeNull();
    expect(main().queryByRole('button', { name: /^Thông báo/ })).toBeNull();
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
    const sections = main().getByRole('navigation', { name: 'Kế hoạch' });
    expect(
      within(sections)
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual(['Ngân sách', 'Mục tiêu', 'Nợ']);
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

  it('marks Kế hoạch on the phone bar of the list', async () => {
    open({ path: '/debts', phone: true });
    const bar = await screen.findByRole('navigation', {
      name: 'Điều hướng dưới',
    });

    expect(marked(bar, 'Kế hoạch')).toBe('page');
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

describe('the payment schedule (ADR-074, AC-7)', () => {
  const rows = [
    { dueOn: '2027-01-10', amount: 941_700n, left: 941_700n },
    { dueOn: '2027-02-10', amount: 100_000n, left: 100_000n },
    { dueOn: '2027-03-10', amount: 116_919n, left: 116_919n },
  ];
  // A card at 0% whose bills skip December, as a SPayLater account does.
  const spay = (changes: Partial<ReturnType<typeof card>> = {}) =>
    card({
      name: 'Shopee SPayLater',
      aprBps: 0,
      owed: 1_158_619n,
      minPayment: 941_700n,
      dueDay: 10,
      nextDueOn: '2027-01-10',
      schedule: rows,
      percent: 4,
      lastPayment: null,
      ...changes,
    });
  const viewOf = (...debts: ReturnType<typeof card>[]) => sampleView({ debts });

  it('shows the next row on the list and the due card, not a due day', async () => {
    open({ view: viewOf(spay()) });
    const list = await debtList();

    expect(textOf(within(list).getAllByRole('listitem')[0]!)).toContain(
      'Tối thiểu · hạn941.700 · Kỳ tới 10/01',
    );
    expect(pageText()).toContain(
      'Shopee SPayLater đến hạn 10/01 · còn 51 ngày',
    );
    expect(pageText()).toContain('Trả 941.700 ₫ theo lịch trả.');
    expect(pageText()).not.toContain('Trả đủ');
  });

  it('says so on a row of a phone that is not first in the order', async () => {
    open({
      phone: true,
      view: viewOf(
        card({ name: 'Thẻ chính', aprBps: 2800 }),
        spay({ rank: 2 }),
      ),
    });
    const list = await debtList();

    expect(textOf(within(list).getAllByRole('listitem')[1]!)).toContain(
      '0%/năm · Kỳ tới 10/01',
    );
  });

  it('lists the rows on the page of the debt, with the next one marked', async () => {
    open({ path: `/debts/${id(601)}`, view: viewOf(spay()) });
    await screen.findByRole('heading', { level: 1, name: 'Shopee SPayLater' });

    const card = (await screen.findByRole('heading', { name: 'Lịch trả' }))
      .parentElement!.parentElement!;
    const items = within(card).getAllByRole('listitem');
    expect(items.map(textOf)).toEqual([
      '10/01/2027941.700₫Còn 941.700 ₫',
      '10/02/2027100.000₫Còn 100.000 ₫',
      '10/03/2027116.919₫Còn 116.919 ₫',
    ]);
    expect(items.map((item) => item.getAttribute('aria-current'))).toEqual([
      'step',
      null,
      null,
    ]);
    expect(pageText()).toContain('Ngày đến hạn10/01/2027');
    expect(pageText()).toContain('Trả 941.700 ₫ theo lịch trả.');
    // 0% interest: no "highest rate" to give as the reason of its place.
    expect(pageText()).toContain('Ưu tiên số 1 theo Avalanche');
    expect(pageText()).not.toContain('Lãi cao nhất.');
  });

  it('marks a covered row paid and the next one with its rest', async () => {
    open({
      path: `/debts/${id(601)}`,
      view: viewOf(
        spay({
          schedule: [
            { dueOn: '2027-01-10', amount: 941_700n, left: 0n },
            { dueOn: '2027-02-10', amount: 100_000n, left: 40_000n },
          ],
          nextDueOn: '2027-02-10',
        }),
      ),
    });
    const card = (await screen.findByRole('heading', { name: 'Lịch trả' }))
      .parentElement!.parentElement!;
    const items = within(card).getAllByRole('listitem');

    expect(items.map(textOf)).toEqual([
      '10/01/2027941.700₫Đã trả đủ',
      '10/02/2027100.000₫Còn 40.000 ₫',
    ]);
    expect(items[1]!.getAttribute('aria-current')).toBe('step');
  });

  it('calls a past row overdue, in the due card and on its row', async () => {
    open({
      path: `/debts/${id(601)}`,
      view: viewOf(
        spay({
          nextDueOn: '2026-11-10',
          schedule: [{ dueOn: '2026-11-10', amount: 941_700n, left: 941_700n }],
        }),
      ),
    });
    await screen.findByRole('heading', { level: 1, name: 'Shopee SPayLater' });

    expect(pageText()).toContain('Quá hạn 10/11');
    expect(pageText()).toContain('10/11/2026941.700₫Quá hạn');
  });

  const overdue = () =>
    viewOf(
      card({ name: 'Thẻ chính', aprBps: 2800 }),
      spay({
        rank: 2,
        nextDueOn: '2026-11-10',
        schedule: [{ dueOn: '2026-11-10', amount: 941_700n, left: 941_700n }],
      }),
    );
  /** Where "Quá hạn 10/11" is drawn, and whether in danger. */
  const overdueWords = () =>
    screen
      .getAllByText('Quá hạn 10/11')
      .map((each) => [
        each.closest('table, ul')?.getAttribute('aria-label') ?? null,
        each.classList.contains('text-danger'),
      ]);

  it('says only the overdue words in danger, in the table and the total card', async () => {
    open({ view: overdue() });
    const list = await debtList();

    expect(textOf(within(list).getAllByRole('listitem')[1]!)).toContain(
      '941.700 · Quá hạn 10/11',
    );
    // The total card's tile, then the row of the table.
    expect(overdueWords()).toEqual([
      [null, true],
      ['Các khoản nợ', true],
    ]);
    // The rest of the line keeps its color.
    expect(
      screen
        .getAllByText(/941\.700 ·/)
        .some((each) => each.classList.contains('text-danger')),
    ).toBe(false);
  });

  it('says the overdue words in danger on a row of a phone', async () => {
    open({ phone: true, view: overdue() });
    const list = await debtList();

    expect(textOf(within(list).getAllByRole('listitem')[1]!)).toContain(
      '0%/năm · Quá hạn 10/11',
    );
    expect(overdueWords()).toEqual([['Các khoản nợ', true]]);
  });

  it('gives the next row the weight of the others', async () => {
    open({ path: `/debts/${id(601)}`, view: viewOf(spay()) });
    const card = (await screen.findByRole('heading', { name: 'Lịch trả' }))
      .parentElement!.parentElement!;
    const date = within(card).getByText('10/01/2027');

    expect(date.classList.contains('font-medium')).toBe(true);
    expect(date.classList.contains('font-semibold')).toBe(false);
  });

  it('falls back to the day of the month when every row is covered', async () => {
    open({
      path: `/debts/${id(601)}`,
      view: viewOf(
        spay({
          nextDueOn: '2026-12-10',
          schedule: rows.map((row) => ({ ...row, left: 0n })),
        }),
      ),
    });
    await screen.findByRole('heading', { level: 1, name: 'Shopee SPayLater' });

    expect(pageText()).toContain('Ngày đến hạnngày 10 hằng tháng');
    expect(pageText()).toContain('Đến hạn 10/12');
    expect(pageText()).not.toContain('theo lịch trả');
  });

  it('says there is none for a debt without a schedule', async () => {
    open({ path: `/debts/${id(601)}` });
    await screen.findByRole('heading', { level: 1, name: 'Thẻ tín dụng VIB' });

    // The owner has the button between the title and the line.
    expect(pageText()).toContain('Lịch trảSửa lịchChưa có lịch trả');
  });

  it('gives the edit to the owner of a debt that owes something only', async () => {
    const owner = open({ path: `/debts/${id(601)}`, view: viewOf(spay()) });
    expect(
      await screen.findByRole('button', { name: 'Sửa lịch' }),
    ).toBeTruthy();
    expect(owner.server.writes).toEqual([]);
  });

  it('leaves a member to read it, with no edit', async () => {
    open({
      path: `/debts/${id(601)}`,
      role: 'member',
      view: viewOf(spay()),
    });
    await screen.findByRole('heading', { level: 1, name: 'Shopee SPayLater' });

    expect(pageText()).toContain('10/02/2027');
    expect(screen.queryByRole('button', { name: 'Sửa lịch' })).toBeNull();
  });

  it('offers no edit once nothing is owed', async () => {
    open({
      path: `/debts/${id(601)}`,
      view: viewOf(
        spay({
          owed: 0n,
          rank: null,
          schedule: rows.map((row) => ({ ...row, left: 0n })),
        }),
      ),
    });
    await screen.findByRole('heading', { level: 1, name: 'Shopee SPayLater' });

    expect(pageText()).toContain('Đã trả đủ');
    expect(screen.queryByRole('button', { name: 'Sửa lịch' })).toBeNull();
  });

  it('keeps the edit on a Trả sau that owes nothing (ADR-099)', async () => {
    open({
      path: `/debts/${id(601)}`,
      view: viewOf(
        spay({ kind: 'pay_later', owed: 0n, rank: null, schedule: [] }),
      ),
    });

    expect(
      await screen.findByRole('button', { name: 'Sửa lịch' }),
    ).toBeTruthy();
  });
});

describe('a Trả sau with no limit (ADR-076)', () => {
  const later = card({
    id: id(699),
    kind: 'pay_later',
    name: 'Shopee SPayLater',
    walletId: id(9),
    creditLimit: null,
    owed: 1_158_619n,
    aprBps: 0,
    minPayment: null,
    statementDay: null,
    dueDay: null,
    nextDueOn: null,
    percent: 0,
    rank: 1,
    lastPayment: null,
  });

  it('names its kind and draws no bar on its page', async () => {
    open({
      path: `/debts/${id(699)}`,
      view: sampleView({ debts: [later] }),
    });
    await screen.findByRole('heading', { level: 1, name: 'Shopee SPayLater' });

    expect(pageText()).toContain('Trả sau · ưu tiên #1 theo Avalanche');
    expect(
      screen.queryByRole('progressbar', { name: /Shopee SPayLater/ }),
    ).toBeNull();
    expect(pageText()).not.toContain('hạn mức');
  });

  it('draws no bar in the list, while a card keeps its own', async () => {
    open({ view: sampleView({ debts: [later, card()] }) });
    const list = await debtList();

    expect(
      screen.queryByRole('progressbar', { name: /Shopee SPayLater/ }),
    ).toBeNull();
    expect(
      screen.getAllByRole('progressbar', { name: /Thẻ tín dụng VIB/ }).length,
    ).toBeGreaterThan(0);
    expect(within(list).getAllByRole('listitem')).toHaveLength(2);
  });
});
