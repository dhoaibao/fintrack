import { goalsViewSchema, type GoalsView } from '@fintrack/shared';
import { QueryClient } from '@tanstack/react-query';
import { createMemoryHistory } from '@tanstack/react-router';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { App } from '../app.js';
import { createAppRouter } from '../routes.js';
import { fund, id, sinking } from './test-data.js';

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

const wallets = [
  [1, 'Vietcombank'],
  [2, 'Tiền mặt'],
  [3, 'Quỹ'],
].map(([n, name]) => ({
  id: id(n as number),
  name,
  type: 'bank',
  openingBalance: '0',
  creditLimit: null,
  balance: '0',
}));

const sample: GoalsView = {
  emergency: fund(),
  goals: [
    sinking(1),
    sinking(2, {
      name: 'Laptop mới',
      icon: 'book',
      saved: 12_000_000n,
      target: 35_000_000n,
      percent: 34,
      deadline: '2027-09',
      neededPerMonth: 2_300_000n,
      status: 'on_track',
      monthsLate: 0,
    }),
  ],
  totals: {
    saved: 82_500_000n,
    count: 3,
    autoMonthly: 6_450_000n,
    autoCount: 3,
  },
  basis: {
    periods: [{ start: '2026-10-01', end: '2026-10-31', spent: 14_500_000n }],
    average: 14_500_000n,
  },
  recent: [
    {
      transactionId: id(701),
      goalId: id(900),
      kind: 'auto',
      amount: 3_200_000n,
      otherWalletId: id(1),
      occurredAt: '2026-11-04T17:00:00.000Z',
    },
    {
      transactionId: id(702),
      goalId: id(901),
      kind: 'withdraw',
      amount: 500_000n,
      otherWalletId: id(2),
      occurredAt: '2026-11-12T03:00:00.000Z',
    },
  ],
};

const emptyView: GoalsView = {
  emergency: null,
  goals: [],
  totals: { saved: 0n, count: 0, autoMonthly: 0n, autoCount: 0 },
  basis: { periods: [], average: null },
  recent: [],
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status });

interface Server {
  view: GoalsView;
  role: string;
  /** While set, the goals read answers this instead. */
  goalsAnswer: (() => Response | Promise<Response>) | null;
  writes: string[];
  walletsFail: boolean;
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
    view: sample,
    role: 'owner',
    goalsAnswer: null,
    writes: [],
    walletsFail: false,
    ...options,
  };
  setWidth(options.width ?? (options.phone ? 390 : 1440));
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
      if (url.endsWith('/wallets')) {
        return server.walletsFail
          ? json({ code: 'INTERNAL', message: 'no' }, 500)
          : json({ wallets });
      }
      if (url.endsWith('/goals')) {
        return server.goalsAnswer
          ? server.goalsAnswer()
          : json(z.encode(goalsViewSchema, server.view));
      }
      return json({ code: 'NOT_FOUND', message: 'none' }, 404);
    }),
  );
  const router = createAppRouter(
    createMemoryHistory({ initialEntries: [options.path ?? '/goals'] }),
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

const goalList = () => screen.findByRole('list', { name: 'Mục tiêu có hạn' });
const user = () => userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
const main = () => within(screen.getByRole('main'));
const mainText = () => textOf(screen.getByRole('main'));

/** The text of an element, with the money signs kept next to their figures. */
const textOf = (element: Element) => element.textContent ?? '';

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(new Date('2026-11-20T05:00:00Z'));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  setWidth(1024);
});

describe('S05 from 768px', () => {
  it('shows the fund, the totals, the goals, the transfers and a suggestion', async () => {
    const { server } = open();
    const list = await goalList();

    expect(
      main().getByRole('heading', { level: 1, name: 'Mục tiêu & quỹ' }),
    ).toBeTruthy();
    expect(mainText()).toContain(
      'Quỹ khẩn cấp luôn ở đầu. Các mục tiêu khác tự góp vào ngày 5 hằng tháng.',
    );
    expect(
      main().getByRole('link', {
        name: 'Quỹ khẩn cấp · đủ sống 3,6 / 6 tháng',
      }),
    ).toBeTruthy();
    expect(mainText()).toContain(
      'Mục tiêu 87.000.000 ₫ = 6 tháng chi tiêu trung bình 14.500.000 ₫',
    );
    expect(mainText()).toContain('Đủ 6 tháng vào 06/2027');
    const bar = main().getByRole('progressbar');
    expect((bar.firstElementChild as HTMLElement).style.width).toBe('60%');
    expect(mainText()).toContain('82.500.000₫2 mục tiêu + quỹ khẩn cấp');
    expect(mainText()).toContain('6.450.000₫3 mục tiêu đang tự góp');
    // The fund keeps its way to its form from 768px.
    for (const name of ['Góp thêm', 'Rút ra', 'Sửa mục tiêu']) {
      expect(main().getByRole('button', { name })).toBeTruthy();
    }

    expect(list.className).toContain('grid-cols-2');
    expect(list.className).toContain('xl:grid-cols-4');
    const cards = within(list).getAllByRole('listitem');
    expect(cards).toHaveLength(2);
    expect(
      within(cards[0]!).getByRole('img', { name: 'Đạt 56%' }),
    ).toBeTruthy();
    for (const part of [
      'Cần góp thêm',
      'Tết 2027',
      '8.500.000₫',
      '/ 15.000.000 ₫',
      'Hạn01/2027',
      'Cần mỗi tháng3.250.000 ₫',
      'Tự góp 1,5 tr · ngày 5',
    ]) {
      expect(textOf(cards[0]!)).toContain(part);
    }
    expect(textOf(cards[1]!)).toContain('Đúng hạn');
    const toggle = within(cards[0]!).getByRole<HTMLButtonElement>('switch');
    expect(toggle.getAttribute('aria-checked')).toBe('true');
    expect(toggle.disabled).toBe(false);

    await waitFor(() =>
      expect(mainText()).toContain(
        'Góp vào Quỹ khẩn cấpTự góp · từ Vietcombank · 05/11+3.200.000₫',
      ),
    );
    expect(mainText()).toContain('Rút từ Tết 2027về Tiền mặt · 12/11−500.000₫');
    expect(
      main().getByRole('heading', { name: 'Tết 2027 đang chậm 3 tháng' }),
    ).toBeTruthy();
    expect(mainText()).toContain(
      'Đang tự góp 1.500.000 ₫/tháng, cần 3.250.000 ₫/tháng để đủ 15.000.000 ₫ vào 01/2027.',
    );
    expect(screen.queryByText('Tất cả')).toBeNull();
    expect(server.writes).toEqual([]);
  });

  it('holds its own header: no search, no bell, and no add from 1024px', async () => {
    open();
    await goalList();

    // Search and the bell are the side's from 768px (ADR-084).
    expect(main().queryByRole('button', { name: /^Tìm kiếm/ })).toBeNull();
    expect(main().queryByRole('button', { name: /^Thông báo/ })).toBeNull();
    expect(main().queryByRole('button', { name: 'Thêm giao dịch' })).toBeNull();
  });

  it('adds a transaction below 1024px', async () => {
    open({ width: 900 });
    await goalList();

    await user().click(main().getByRole('button', { name: 'Thêm giao dịch' }));

    expect(
      await screen.findByRole('dialog', { name: 'Thêm giao dịch' }),
    ).toBeTruthy();
  });

  it('opens a goal from its card', async () => {
    const { router } = open();

    await user().click(
      within(await goalList()).getByRole('link', { name: 'Tết 2027' }),
    );

    await waitFor(() =>
      expect(router.state.location.pathname).toBe(`/goals/${id(901)}`),
    );
  });
});

describe('S05 on a phone', () => {
  it('shows the header, the switch, the fund, the rows and the transfers', async () => {
    open({ phone: true });
    const list = await goalList();

    expect(
      main().getByRole('heading', { level: 1, name: 'Mục tiêu' }),
    ).toBeTruthy();
    for (const name of [/^Tìm kiếm/, /^Thông báo/, /^Tạo mục tiêu$/]) {
      expect(main().getByRole('button', { name })).toBeTruthy();
    }
    expect(screen.queryByRole('button', { name: 'Tài khoản' })).toBeNull();
    const nav = main().getByRole('navigation', { name: 'Kế hoạch' });
    expect(
      within(nav)
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual(['Ngân sách', 'Mục tiêu', 'Nợ']);
    const current = within(nav).getByRole('link', { current: 'page' });
    expect(current.textContent).toBe('Mục tiêu');
    // 34px, and 44px to touch.
    expect(current.className).toContain('after:-inset-y-1.25');
    expect(main().getByRole('button', { name: 'Góp thêm' })).toBeTruthy();
    expect(main().getByRole('button', { name: 'Rút ra' })).toBeTruthy();
    expect(main().queryByRole('button', { name: 'Sửa mục tiêu' })).toBeNull();

    const rows = within(list).getAllByRole('listitem');
    for (const part of [
      'Tết 2027',
      '8.500.000 / 15.000.000 ₫',
      'Hạn 01/2027',
      'Cần góp thêm',
    ]) {
      expect(textOf(rows[0]!)).toContain(part);
    }
    expect(mainText()).toContain('Góp gần đây');
    // The board of a phone has neither the totals nor the suggestion.
    expect(mainText()).not.toContain('Tổng đang để dành');
    expect(mainText()).not.toContain('đang chậm');
    expect(
      screen.getByRole('navigation', { name: 'Điều hướng dưới' }),
    ).toBeTruthy();
  });
});

describe('S05 without its figures', () => {
  it('keeps its header from loading to loaded', async () => {
    let release: (response: Response) => void = () => {};
    const { server } = open({
      goalsAnswer: () =>
        new Promise<Response>((resolve) => {
          release = resolve;
        }),
    });
    expect(
      await screen.findByRole('status', { name: 'Đang tải mục tiêu' }),
    ).toBeTruthy();
    const title = main().getByRole('heading', { level: 1 });
    const create = main().getByRole<HTMLButtonElement>('button', {
      name: 'Tạo mục tiêu',
    });
    expect(create.disabled).toBe(true);

    release(json(z.encode(goalsViewSchema, server.view)));
    await goalList();

    expect(title.isConnected).toBe(true);
    expect(create.isConnected).toBe(true);
    expect(create.disabled).toBe(false);
  });

  it('offers to read again after a failure, under the same header', async () => {
    const { server } = open({
      goalsAnswer: () => json({ code: 'BAD_REQUEST', message: 'no' }, 400),
    });
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Không tải được mục tiêu. Vui lòng thử lại.',
    );
    const title = main().getByRole('heading', { level: 1 });

    server.goalsAnswer = null;
    await user().click(main().getByRole('button', { name: 'Thử lại' }));

    expect(await goalList()).toBeTruthy();
    expect(title.isConnected).toBe(true);
  });

  it('says that the wallets failed beside the transfers, and reads again', async () => {
    const { server } = open({ walletsFail: true });
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Không tải được ví.',
    );

    server.walletsFail = false;
    await user().click(
      main().getByRole('button', { name: 'Thử lại: Không tải được ví.' }),
    );

    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
    expect(mainText()).toContain('từ Vietcombank');
  });

  it('offers the owner a fund first, with its target', async () => {
    open({
      view: { ...emptyView, basis: sample.basis },
    });

    expect(
      await screen.findByRole('heading', {
        name: 'Bắt đầu với quỹ khẩn cấp',
      }),
    ).toBeTruthy();
    expect(mainText()).toContain('Chưa có mục tiêu nào');
    expect(mainText()).toContain(
      'Với mức chi 14.500.000 ₫/tháng của bạn là 87.000.000 ₫.',
    );
    expect(
      main().getByRole('button', { name: 'Tạo quỹ khẩn cấp' }),
    ).toBeTruthy();
    expect(mainText()).not.toContain('luôn ở đầu');
  });

  it('offers a fund and another goal on an empty phone', async () => {
    open({ view: emptyView, phone: true });

    expect(
      await screen.findByText(/Nên bắt đầu với quỹ khẩn cấp: 6 tháng chi tiêu/),
    ).toBeTruthy();
    // Without an average there is no figure to claim.
    expect(mainText()).toContain(
      'Cần ít nhất một tháng chi tiêu trọn vẹn để tính số tháng.',
    );
    await user().click(
      main().getByRole('button', { name: 'Tạo mục tiêu khác' }),
    );
    expect(
      await screen.findByRole('dialog', { name: 'Tạo mục tiêu' }),
    ).toBeTruthy();
  });

  it('tells a member there is nothing yet, with no control', async () => {
    open({ view: emptyView, role: 'member' });

    expect(
      await screen.findByText('Chủ sở hữu chưa tạo mục tiêu nào.'),
    ).toBeTruthy();
    for (const name of ['Tạo mục tiêu', 'Tạo quỹ khẩn cấp']) {
      expect(screen.queryByRole('button', { name })).toBeNull();
    }
  });

  it('says why the fund has no months yet', async () => {
    open({
      view: {
        ...sample,
        emergency: fund({
          target: null,
          percent: null,
          runwayTenths: null,
          projectedMonth: null,
        }),
        basis: { periods: [], average: null },
      },
    });
    await goalList();

    expect(
      main().getByText(
        'Cần ít nhất một tháng chi tiêu trọn vẹn để tính số tháng.',
      ),
    ).toBeTruthy();
    // The bar stays, empty, and claims no number of months.
    const bar = main().getByRole('progressbar');
    expect((bar.firstElementChild as HTMLElement).style.width).toBe('0%');
    expect(bar.getAttribute('aria-valuenow')).toBeNull();
    expect(bar.getAttribute('aria-valuetext')).toBe('Chưa tính được');
    expect(mainText()).not.toContain('Đủ 6 tháng vào');
  });

  it('draws no percentage for a fund with no target', async () => {
    open({
      path: `/goals/${id(900)}`,
      view: {
        ...sample,
        emergency: fund({
          target: null,
          percent: null,
          runwayTenths: null,
          projectedMonth: null,
        }),
        basis: { periods: [], average: null },
      },
    });

    const ring = await screen.findByRole('img', {
      name: 'Chưa tính được tiến độ',
    });
    expect(ring.textContent).toBe('');
  });

  it('keeps the phone bar on the list with a trailing slash', async () => {
    open({ path: '/goals/', phone: true });
    await goalList();

    expect(screen.queryByRole('button', { name: 'Tài khoản' })).toBeNull();
    expect(
      screen.getByRole('navigation', { name: 'Điều hướng dưới' }),
    ).toBeTruthy();
  });

  it('offers a fund where only goals exist', async () => {
    open({ view: { ...sample, emergency: null } });
    await goalList();
    expect(
      main().getByRole('heading', { name: 'Bắt đầu với quỹ khẩn cấp' }),
    ).toBeTruthy();
  });

  it('says when only the fund exists', async () => {
    open({ view: { ...sample, goals: [], recent: [] } });

    expect(
      await screen.findByText('Chưa có mục tiêu nào có hạn.'),
    ).toBeTruthy();
    expect(screen.getByText('Chưa có lần góp nào.')).toBeTruthy();
  });
});

describe('one goal', () => {
  it('shows a goal behind with its ring, rows, callout and transfers', async () => {
    open({ path: `/goals/${id(901)}` });
    expect(await screen.findByRole('img', { name: 'Đạt 56%' })).toBeTruthy();

    expect(
      main().getByRole('heading', { level: 1, name: 'Tết 2027' }),
    ).toBeTruthy();
    expect(main().getByRole('link', { name: 'Mục tiêu & quỹ' })).toBeTruthy();
    for (const part of [
      'Mục tiêu có hạn',
      '8.500.000₫',
      'trên 15.000.000 ₫ · hạn 01/2027',
      'Cần góp thêm 6.500.000 ₫',
      'Tự góp1.500.000 ₫ · ngày 5',
      'Lấy từVietcombank',
      'Giữ tiền ở—',
      'Cần để kịp hạn3.250.000 ₫/tháng',
      'Cần góp thêm để kịp hạn',
      'Đang tự góp 1.500.000 ₫/tháng. Tăng lên 3.250.000 ₫/tháng hoặc lùi hạn sang 04/2027.',
      'Góp gần đây',
      'Rút ravề Tiền mặt · 12/11−500.000₫',
    ]) {
      await waitFor(() => expect(mainText()).toContain(part));
    }
    expect(mainText()).not.toContain('Chi trung bình');
    // Only this goal's transfers.
    expect(mainText()).not.toContain('+3.200.000');
    expect(main().queryByRole('button', { name: /^Tìm kiếm/ })).toBeNull();
    for (const name of [/^Sửa mục tiêu$/, /^Rút ra$/, /^Góp thêm$/]) {
      expect(main().getByRole('button', { name })).toBeTruthy();
    }
  });

  it('shows the fund with its months, wallet and the average', async () => {
    open({
      path: `/goals/${id(900)}`,
      view: {
        ...sample,
        emergency: fund({ auto: { ...fund().auto!, enabled: false } }),
        recent: [],
      },
    });
    await screen.findByRole('img', { name: 'Đạt 59%' });

    for (const part of [
      'trên 87.000.000 ₫ · 6 tháng chi tiêu',
      'Đủ sống 3,6 tháng',
      'Tự gópTắt',
      'Lấy từTắt',
      'Giữ tiền ởQuỹ',
      'Chi trung bình14.500.000 ₫/tháng',
    ]) {
      await waitFor(() => expect(mainText()).toContain(part));
    }
    // No transfer of its own, so no card for them.
    expect(mainText()).not.toContain('Góp gần đây');
  });

  it('is a sub-page on a phone, with both actions under it', async () => {
    open({ path: `/goals/${id(901)}`, phone: true });
    await screen.findByRole('img', { name: 'Đạt 56%' });

    for (const name of [
      'Quay lại mục tiêu',
      'Sửa mục tiêu',
      'Rút ra',
      'Góp thêm',
    ]) {
      expect(main().getByRole('button', { name })).toBeTruthy();
    }
    expect(main().queryByRole('button', { name: /^Tìm kiếm/ })).toBeNull();
    // The board of a phone leaves the callout out.
    expect(mainText()).not.toContain('Cần góp thêm để kịp hạn');
  });

  it('keeps its header while it loads, with the actions off', async () => {
    let release: (response: Response) => void = () => {};
    const { server } = open({
      path: `/goals/${id(901)}`,
      goalsAnswer: () =>
        new Promise<Response>((resolve) => {
          release = resolve;
        }),
    });
    await screen.findByRole('status', { name: 'Đang tải mục tiêu' });
    const add = main().getByRole<HTMLButtonElement>('button', {
      name: 'Góp thêm',
    });
    expect(add.disabled).toBe(true);

    release(json(z.encode(goalsViewSchema, server.view)));
    await screen.findByRole('img', { name: 'Đạt 56%' });

    expect(add.isConnected).toBe(true);
    expect(add.disabled).toBe(false);
  });

  it('says that an unknown goal is not there, with a way back', async () => {
    const { router } = open({ path: `/goals/${id(999)}` });

    await user().click(
      await screen.findByRole('button', { name: 'Về danh sách mục tiêu' }),
    );

    await waitFor(() => expect(router.state.location.pathname).toBe('/goals'));
  });
});

describe('the shell around S05 and S06 (AC-5)', () => {
  const marked = (nav: HTMLElement, name: string) =>
    within(nav).getByRole('link', { name }).getAttribute('aria-current');

  it.each(['/goals', '/debts'])(
    'keeps the plan tab of the phone active on %s',
    async (path) => {
      open({ path, phone: true });
      const bar = await screen.findByRole('navigation', {
        name: 'Điều hướng dưới',
      });

      expect(marked(bar, 'Kế hoạch')).toBe('page');
    },
  );

  it('keeps the goals entry of the side marked on a goal', async () => {
    open({ path: `/goals/${id(901)}` });
    const side = await screen.findByRole('navigation', { name: 'Điều hướng' });

    expect(marked(side, 'Mục tiêu')).toBe('page');
  });

  it('hides the bottom bar on a goal only', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    open({ path: `/goals/${id(901)}`, phone: true });
    const bottom = () =>
      screen.queryByRole('navigation', { name: 'Điều hướng dưới' });
    await screen.findByRole('img', { name: 'Đạt 56%' });
    expect(bottom()).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Quay lại mục tiêu' }));

    await goalList();
    expect(bottom()).not.toBeNull();
  });
});
