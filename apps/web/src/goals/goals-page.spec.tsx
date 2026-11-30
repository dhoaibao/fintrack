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
}

function open(
  options: Partial<Server> & { path?: string; phone?: boolean } = {},
) {
  const server: Server = {
    view: sample,
    role: 'owner',
    goalsAnswer: null,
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
      if (url.endsWith('/wallets')) return json({ wallets });
      if (url.endsWith('/goals')) {
        return server.goalsAnswer
          ? server.goalsAnswer()
          : json(z.encode(goalsViewSchema, server.view));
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

/** The text of an element, with the money signs kept next to their figures. */
const textOf = (element: Element) => element.textContent ?? '';

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(new Date('2026-11-20T05:00:00Z'));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('S05 on a wide screen (AC-1)', () => {
  it('shows the fund, the totals, the goals, the transfers and a suggestion', async () => {
    const { server } = open();
    const list = await goalList();
    const page = document.querySelector('main')!;

    expect(
      screen.getByRole('heading', { level: 1, name: 'Mục tiêu & quỹ' }),
    ).toBeTruthy();
    expect(textOf(page)).toContain(
      'Quỹ khẩn cấp luôn ở đầu. Các mục tiêu khác tự góp vào ngày 5 hằng tháng.',
    );
    expect(
      screen.getByRole('link', { name: 'Quỹ khẩn cấp · đủ sống 3,6 tháng' }),
    ).toBeTruthy();
    expect(textOf(page)).toContain(
      'Mục tiêu 6 tháng chi tiêu = 87.000.000 ₫ · chi trung bình 14.500.000 ₫/tháng',
    );
    expect(textOf(page)).toContain('Đủ 6 tháng vào 06/2027');
    const bar = screen.getByRole('progressbar');
    expect((bar.firstElementChild as HTMLElement).style.width).toBe('60%');
    // One tick between each two of the 6 months, and a label for each.
    expect(bar.children).toHaveLength(6);
    expect(textOf(bar.parentElement!)).toContain(
      '0 th1 th2 th3 th4 th5 th6 th',
    );
    expect(textOf(page)).toContain('82.500.000₫3 mục tiêu');
    expect(textOf(page)).toContain('6.450.000₫3 mục tiêu đang tự góp');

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
      'Tự góp ngày 5',
    ]) {
      expect(textOf(cards[0]!)).toContain(part);
    }
    expect(textOf(cards[1]!)).toContain('Đúng hạn');
    const toggle = within(cards[0]!).getByRole<HTMLButtonElement>('switch');
    expect(toggle.getAttribute('aria-checked')).toBe('true');
    expect(toggle.disabled).toBe(false);

    expect(textOf(page)).toContain('Góp gần đây');
    expect(textOf(page)).toContain(
      'Quỹ khẩn cấpTự góp · từ Vietcombank · 05/11+3.200.000₫',
    );
    expect(textOf(page)).toContain(
      'Tết 2027Rút ra · về Tiền mặt · 12/11−500.000₫',
    );
    expect(
      screen.getByRole('heading', { name: 'Tết 2027 đang chậm 3 tháng' }),
    ).toBeTruthy();
    expect(textOf(page)).toContain(
      'Còn thiếu 6.500.000 ₫ trong 2 tháng. Tăng tự góp từ 1.500.000 lên 3.250.000 ₫?',
    );
    expect(screen.queryByText('Tất cả')).toBeNull();
    expect(server.writes).toEqual([]);
  });

  it('opens a goal from its card', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const { router } = open();

    await user.click(
      within(await goalList()).getByRole('link', { name: 'Tết 2027' }),
    );

    await waitFor(() =>
      expect(router.state.location.pathname).toBe(`/goals/${id(901)}`),
    );
  });
});

describe('S05 on a phone (AC-2)', () => {
  it('shows the switch, the compact fund and the compact rows', async () => {
    open({ phone: true });
    const list = await goalList();
    const page = document.querySelector('main')!;

    expect(
      screen.getByRole('heading', { level: 1, name: 'Mục tiêu' }),
    ).toBeTruthy();
    const nav = screen.getByRole('navigation', { name: 'Mục tiêu hay nợ' });
    expect(within(nav).getByRole('link', { current: 'page' }).textContent).toBe(
      'Mục tiêu & quỹ',
    );
    expect(
      screen.getByRole('link', { name: 'Quỹ khẩn cấp · 3,6 / 6 tháng' }),
    ).toBeTruthy();
    const rows = within(list).getAllByRole('listitem');
    for (const part of [
      'Tết 2027Cần góp thêm',
      '8.500.000 ₫ / 15 tr',
      'Hạn 01/2027 · 3.250.000 ₫/tháng',
    ]) {
      expect(textOf(rows[0]!)).toContain(part);
    }
    // The phone artboard has neither the totals, the list nor the suggestion.
    expect(textOf(page)).not.toContain('Tổng đang để dành');
    expect(textOf(page)).not.toContain('Góp gần đây');
    expect(textOf(page)).not.toContain('đang chậm');
  });
});

describe('S05 without its figures (AC-3)', () => {
  it('shows a labelled skeleton while it reads', async () => {
    open({ goalsAnswer: () => new Promise<Response>(() => {}) });

    expect(
      await screen.findByRole('status', { name: 'Đang tải mục tiêu' }),
    ).toBeTruthy();
  });

  it('offers to read again after a failure', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const { server } = open({
      goalsAnswer: () => json({ code: 'BAD_REQUEST', message: 'no' }, 400),
    });
    expect(
      await screen.findByText('Không tải được mục tiêu. Vui lòng thử lại.'),
    ).toBeTruthy();

    server.goalsAnswer = null;
    await user.click(screen.getByRole('button', { name: 'Thử lại' }));

    expect(await goalList()).toBeTruthy();
  });

  it.each([
    [
      'owner',
      'Quỹ khẩn cấp và các mục tiêu cho biết mỗi tháng cần để dành bao nhiêu.',
    ],
    ['member', 'Chủ sở hữu chưa tạo mục tiêu nào.'],
  ])('says there is nothing yet to the %s', async (role, words) => {
    open({ view: emptyView, role });

    expect(await screen.findByText('Chưa có mục tiêu nào')).toBeTruthy();
    expect(screen.getByText(words)).toBeTruthy();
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
      screen.getByText(
        'Cần ít nhất một kỳ chi tiêu trọn vẹn để tính số tháng.',
      ),
    ).toBeTruthy();
    // The bar stays, empty, and claims no number of months.
    const bar = screen.getByRole('progressbar');
    expect((bar.firstElementChild as HTMLElement).style.width).toBe('0%');
    expect(bar.getAttribute('aria-valuenow')).toBeNull();
    expect(bar.getAttribute('aria-valuetext')).toBe('Chưa tính được');
    expect(document.body.textContent).not.toContain('Đủ 6 tháng vào');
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

  it('puts no subtitle over an empty screen', async () => {
    open({ view: emptyView });
    await screen.findByText('Chưa có mục tiêu nào');

    expect(document.body.textContent).not.toContain('luôn ở đầu');
  });

  it('keeps the phone shell on the list with a trailing slash', async () => {
    open({ path: '/goals/', phone: true });
    await goalList();

    expect(
      screen.getByText('Xin chào').closest('header')!.className.split(' '),
    ).not.toContain('hidden');
  });

  it('holds a place for a missing fund and for missing goals', async () => {
    open({ view: { ...sample, emergency: null } });
    await goalList();
    expect(screen.getByText('Chưa có quỹ khẩn cấp')).toBeTruthy();
  });

  it('says when only the fund exists', async () => {
    open({ view: { ...sample, goals: [], recent: [] } });

    expect(
      await screen.findByText('Chưa có mục tiêu nào có hạn.'),
    ).toBeTruthy();
    expect(screen.getByText('Chưa có lần góp nào.')).toBeTruthy();
  });
});

describe('one goal (AC-4)', () => {
  it('shows a deadline goal with its ring, standing and rows', async () => {
    open({ path: `/goals/${id(901)}` });
    expect(await screen.findByRole('img', { name: 'Đạt 56%' })).toBeTruthy();
    const page = textOf(document.querySelector('main')!);

    for (const part of [
      '8.500.000₫',
      'trên 15.000.000 ₫ · hạn 01/2027',
      'Cần góp thêm 6.500.000 ₫',
      'Tự góp1.500.000 ₫ · ngày 5',
      'Lấy từVietcombank',
      'Cần để kịp hạn3.250.000 ₫/tháng',
    ]) {
      await waitFor(() =>
        expect(textOf(document.querySelector('main')!)).toContain(part),
      );
    }
    expect(page).not.toContain('Chi trung bình');
  });

  it('shows the fund with its months and the average', async () => {
    open({
      path: `/goals/${id(900)}`,
      view: {
        ...sample,
        emergency: fund({ auto: { ...fund().auto!, enabled: false } }),
      },
    });
    await screen.findByRole('img', { name: 'Đạt 59%' });
    const page = textOf(document.querySelector('main')!);

    for (const part of [
      'trên 87.000.000 ₫ · 6 tháng chi tiêu',
      'Đủ sống 3,6 tháng',
      'Tự gópTắt',
      'Lấy từTắt',
      'Chi trung bình14.500.000 ₫/tháng',
    ]) {
      expect(page).toContain(part);
    }
  });

  it('says that an unknown goal is not there, with a way back', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const { router } = open({ path: `/goals/${id(999)}` });

    await user.click(
      await screen.findByRole('button', { name: 'Về danh sách mục tiêu' }),
    );

    await waitFor(() => expect(router.state.location.pathname).toBe('/goals'));
  });
});

describe('the shell around S05 and S06 (AC-5)', () => {
  const classes = (element: Element) => element.className.split(' ');

  it.each(['/goals', `/goals/${id(901)}`, '/debts'])(
    'keeps the goals tab of the phone active on %s',
    async (path) => {
      open({ path, phone: true });
      const bar = await screen.findByRole('navigation', {
        name: 'Điều hướng dưới',
      });

      expect(
        classes(within(bar).getByRole('link', { name: 'Mục tiêu' })),
      ).toContain('bg-ink-900');
    },
  );

  it('keeps the goals tab of the desktop bar styled on a goal', async () => {
    open({ path: `/goals/${id(901)}` });
    const bar = await screen.findByRole('navigation', { name: 'Điều hướng' });

    expect(
      classes(within(bar).getByRole('link', { name: 'Mục tiêu' })),
    ).toContain('bg-ink-900');
  });

  it('hides the phone header and bottom bar on a goal only', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    open({ path: `/goals/${id(901)}`, phone: true });
    const header = () => screen.getByText('Xin chào').closest('header')!;
    const bottom = () =>
      screen.getByRole('navigation', { name: 'Điều hướng dưới' })
        .parentElement!;
    await screen.findByRole('img', { name: 'Đạt 56%' });
    expect(classes(header())).toContain('hidden');
    expect(classes(bottom())).toContain('hidden');

    await user.click(screen.getByRole('button', { name: 'Quay lại mục tiêu' }));

    await goalList();
    expect(classes(header())).not.toContain('hidden');
    expect(classes(bottom())).not.toContain('hidden');
  });
});
