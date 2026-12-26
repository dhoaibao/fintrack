import { QueryClient } from '@tanstack/react-query';
import { createMemoryHistory } from '@tanstack/react-router';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../app.js';
import { id } from '../goals/test-data.js';
import {
  BILLS,
  CATEGORIES,
  FOOD,
  SALARY,
  SHOPPING,
  WALLETS,
  WS_ID,
  json,
} from '../overview/test-data.js';
import { createAppRouter } from '../routes.js';

const useSessionMock = vi.fn();

vi.mock('../lib/features.js', () => ({
  FEATURES: {
    themeChoice: true,
    walletManagement: true,
    languageChoice: true,
  },
}));

vi.mock('../lib/auth-client.js', () => ({
  authClient: {
    useSession: () => useSessionMock(),
    signUp: { email: vi.fn() },
    signIn: { email: vi.fn() },
    signOut: vi.fn(),
    sendVerificationEmail: vi.fn(),
    updateUser: vi.fn(),
  },
}));

const base = `/api/workspaces/${WS_ID}`;
const ESSENTIALS = id(601);
const ENJOYMENT = id(604);
const SMALL = id(607);

/** A budget view as it travels. */
type Raw = Record<string, unknown> & {
  plan: { method: string; revision: number } | null;
  income: {
    total: string;
    provisionalFrom: string | null;
    transactions: Record<string, unknown>[];
  };
};

const jar = (
  bucketId: string,
  key: string | null,
  name: string,
  limit: string,
  spent: string,
  changes: Record<string, unknown> = {},
) => ({
  id: bucketId,
  parentId: null,
  key,
  role: 'group',
  name,
  shareBps: 1000,
  limit,
  spent,
  expected: '0',
  status: 'on_pace',
  ...changes,
});

const income = (
  n: number,
  title: string | null,
  amount: string,
  included = true,
  day = '2026-11-05',
) => ({
  id: id(900 + n),
  title,
  categoryId: SALARY.id,
  day,
  amount,
  included,
});

const NOVEMBER: Raw = {
  plan: { method: 'jars', revision: 1 },
  period: { start: '2026-11-01', end: '2026-11-30' },
  pace: { elapsedDays: 26, totalDays: 30 },
  income: {
    total: '32000000',
    provisionalFrom: null,
    transactions: [
      income(1, 'Lương tháng 11', '30000000'),
      income(2, null, '2000000', true, '2026-11-20'),
    ],
  },
  buckets: [
    jar(ESSENTIALS, 'essentials', 'Thiết yếu', '17600000', '12980000', {
      shareBps: 5500,
    }),
    jar(id(602), 'savings', 'Tiết kiệm', '3200000', '3200000', {
      status: null,
    }),
    jar(id(603), 'education', 'Giáo dục', '3200000', '1150000'),
    jar(ENJOYMENT, 'enjoyment', 'Hưởng thụ', '3200000', '2890000'),
    jar(id(605), 'freedom', 'Tự do tài chính', '3200000', '0', {
      status: null,
    }),
    jar(id(606), 'giving', 'Cho đi', '1600000', '0', { shareBps: 500 }),
    jar(SMALL, null, 'Ăn vặt', '800000', '100000', {
      parentId: ESSENTIALS,
      role: 'bucket',
      shareBps: null,
    }),
  ],
  mapping: [
    { categoryId: FOOD.id, bucketId: ESSENTIALS },
    { categoryId: BILLS.id, bucketId: SMALL },
  ],
  unmapped: [
    { categoryId: SHOPPING.id, name: SHOPPING.name, spent: '1600000' },
  ],
  unassigned: '0',
  spentTotal: '17440000',
  setAside: '0',
};

const OCTOBER: Raw = {
  ...NOVEMBER,
  period: { start: '2026-10-01', end: '2026-10-31' },
  pace: { elapsedDays: 31, totalDays: 31 },
  income: {
    total: '28000000',
    provisionalFrom: null,
    transactions: [income(3, 'Lương tháng 10', '28000000', true, '2026-10-05')],
  },
  spentTotal: '9000000',
};

const EMPTY_INCOME = { total: '0', provisionalFrom: null, transactions: [] };

const noPlan = (view: Raw): Raw => ({
  ...view,
  plan: null,
  buckets: [],
  mapping: [],
  unmapped: [],
});

interface Write {
  method: string;
  path: string;
  body: Record<string, unknown>;
}

function page({
  views = { '2026-11': NOVEMBER, '2026-10': OCTOBER },
  role = 'owner',
  language = 'vi',
  reply,
}: {
  /** By month; the first is the current one. */
  views?: Record<string, Raw>;
  role?: 'owner' | 'member';
  language?: 'vi' | 'en';
  reply?: (
    write: Write,
  ) => Response | undefined | Promise<Response | undefined>;
} = {}) {
  const writes: Write[] = [];
  const reads: string[] = [];
  const state = { ...views };
  useSessionMock.mockReturnValue({
    data: {
      user: { id: 'u1', name: 'Minh Anh', email: 'a@example.com', language },
    },
    isPending: false,
    isRefetching: false,
    error: null,
  });
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = input.toString();
      const method = init?.method ?? 'GET';
      if (url === '/api/workspaces') {
        return json({
          workspaces: [
            {
              id: WS_ID,
              name: 'Cá nhân',
              currency: 'VND',
              timezone: 'Asia/Ho_Chi_Minh',
              monthStartDay: 1,
              role,
            },
          ],
        });
      }
      if (url === `${base}/wallets`) return json(WALLETS);
      if (url === `${base}/categories`) return json({ categories: CATEGORIES });
      if (url.startsWith(`${base}/budget`)) {
        const month =
          new URL(url, 'http://x').searchParams.get('month') ??
          Object.keys(views)[0]!;
        if (method === 'GET') {
          reads.push(month);
          return json(state[month]);
        }
        const write = {
          method,
          path: url.slice(`${base}/budget`.length),
          body: JSON.parse(String(init?.body)) as Record<string, unknown>,
        };
        writes.push(write);
        const answered = await reply?.(write);
        if (answered) return answered;
        const ticked = /^\/income\/([^?]+)/.exec(write.path)?.[1];
        if (ticked) {
          const view = state[month]!;
          const transactions = view.income.transactions.map((each) =>
            each.id === ticked ? { ...each, ...write.body } : each,
          );
          const total = transactions
            .filter((each) => each.included)
            .reduce((sum, each) => sum + BigInt(String(each.amount)), 0n);
          state[month] = {
            ...view,
            income: { total: `${total}`, provisionalFrom: null, transactions },
          };
        }
        return json(state[month]);
      }
      return json({ code: 'NOT_FOUND', message: 'Not found' }, 404);
    }),
  );
  render(
    <App
      router={createAppRouter(
        createMemoryHistory({ initialEntries: ['/budget'] }),
      )}
      queryClient={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    />,
  );
  return { writes, reads };
}

const user = () => userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
const main = () => within(screen.getByRole('main'));
const card = (name: string) => screen.findByRole('region', { name });
const checked = (box: HTMLElement) => (box as HTMLInputElement).checked;

/** The month before, from the stepper of the header. */
async function openOctober(actions: ReturnType<typeof user>) {
  await card('Thu nhập tháng 11');
  const picker = main().getByRole('group', { name: 'Chọn tháng' });
  await actions.click(
    within(picker).getByRole('button', { name: 'Tháng trước' }),
  );
  return card('Thu nhập tháng 10');
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(new Date('2026-11-26T02:00:00Z'));
  Object.defineProperty(window, 'innerWidth', {
    value: 1440,
    writable: true,
    configurable: true,
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('the setup on one screen (AC-9)', () => {
  it('shows the income, the methods, and the split, and sends the method alone', async () => {
    const { writes } = page({ views: { '2026-11': noPlan(NOVEMBER) } });
    const actions = user();
    const incomes = await card('Thu nhập tháng 11');
    expect(within(incomes).getAllByRole('checkbox')).toHaveLength(2);
    for (const name of [
      /^6 chiếc lọ/,
      /^50\/30\/20/,
      /^Phong bì/,
      /^Zero-based/,
    ]) {
      expect(main().getByRole('button', { name })).toBeTruthy();
    }
    expect(
      main().getByRole('heading', {
        name: 'Xem trước · 6 chiếc lọ với 32.000.000 ₫',
      }),
    ).toBeTruthy();

    // A tick before the plan is saved, and the split follows it.
    await actions.click(
      within(incomes).getByRole('checkbox', { name: /2\.000\.000/ }),
    );
    expect(
      await main().findByRole('heading', {
        name: 'Xem trước · 6 chiếc lọ với 30.000.000 ₫',
      }),
    ).toBeTruthy();
    await actions.click(main().getByRole('button', { name: /^50\/30\/20/ }));
    await actions.click(
      main().getByRole('button', { name: 'Bắt đầu với 50/30/20' }),
    );
    await waitFor(() => expect(writes).toHaveLength(2));
    expect(writes[1]).toEqual({
      method: 'POST',
      path: '',
      body: { method: 'fifty_thirty_twenty' },
    });
  });

  it('starts without any income', async () => {
    const { writes } = page({
      views: { '2026-11': { ...noPlan(NOVEMBER), income: EMPTY_INCOME } },
    });
    await card('Thu nhập tháng 11');
    const start = main().getByRole('button', {
      name: 'Bắt đầu với 6 chiếc lọ',
    });
    expect(start).toHaveProperty('disabled', false);
    await user().click(start);
    await waitFor(() =>
      expect(writes).toEqual([
        { method: 'POST', path: '', body: { method: 'jars' } },
      ]),
    );
  });
});

describe('the income of the month (AC-10)', () => {
  it('names each income, and saves a tick at once', async () => {
    const { writes } = page();
    const incomes = await card('Thu nhập tháng 11');
    expect(incomes.textContent).toContain('32.000.000');
    const salary = within(incomes).getByRole('checkbox', {
      name: /Lương tháng 11.*05\/11.*30\.000\.000/,
    });
    // Without a title it is known by its category.
    const other = within(incomes).getByRole('checkbox', {
      name: /Lương.*20\/11.*2\.000\.000/,
    });
    expect([checked(salary), checked(other)]).toEqual([true, true]);

    await user().click(other);
    await waitFor(() =>
      expect(writes).toEqual([
        {
          method: 'PUT',
          path: `/income/${id(902)}`,
          body: { included: false },
        },
      ]),
    );
    await waitFor(() => expect(incomes.textContent).toContain('30.000.000₫'));
    expect(checked(other)).toBe(false);
    expect(checked(salary)).toBe(true);
  });

  it('says a failure in the card, and puts the tick back', async () => {
    page({ reply: () => json({ code: 'INTERNAL', message: 'x' }, 500) });
    const incomes = await card('Thu nhập tháng 11');
    const [salary] = within(incomes).getAllByRole('checkbox');
    await user().click(salary!);
    expect(await within(incomes).findByRole('alert')).toBeTruthy();
    expect(screen.getAllByRole('alert')).toHaveLength(1);
    expect(checked(salary!)).toBe(true);
  });

  it('saves two quick ticks in order, and keeps the failure of the first', async () => {
    let fail = () => {};
    const held = new Promise<void>((resolve) => {
      fail = resolve;
    });
    const { writes } = page({
      reply: async ({ path }) => {
        if (path !== `/income/${id(901)}`) return undefined;
        await held;
        return json({ code: 'INTERNAL', message: 'x' }, 500);
      },
    });
    const incomes = await card('Thu nhập tháng 11');
    const [salary, other] = within(incomes).getAllByRole('checkbox');
    const actions = user();
    await actions.click(salary!);
    await actions.click(other!);
    // The second waits for the first, and both stand as chosen meanwhile.
    expect(writes).toHaveLength(1);
    expect([checked(salary!), checked(other!)]).toEqual([false, false]);
    fail();
    await waitFor(() => expect(incomes.textContent).toContain('30.000.000₫'));
    expect(writes.map((write) => write.path)).toEqual([
      `/income/${id(901)}`,
      `/income/${id(902)}`,
    ]);
    expect([checked(salary!), checked(other!)]).toEqual([true, false]);
    expect(within(incomes).getByRole('alert')).toBeTruthy();
  });

  it('is only read by a member', async () => {
    const { writes } = page({ role: 'member' });
    const incomes = await card('Thu nhập tháng 11');
    for (const box of within(incomes).getAllByRole('checkbox')) {
      expect(box).toHaveProperty('disabled', true);
    }
    expect(incomes.textContent).toContain('Chỉ chủ sở hữu');
    expect(writes).toEqual([]);
  });

  it('names a provisional month, and offers a transaction in an empty one', async () => {
    page({
      views: {
        '2026-11': {
          ...NOVEMBER,
          income: {
            total: '28000000',
            provisionalFrom: '2026-10',
            transactions: [],
          },
        },
      },
    });
    const incomes = await card('Thu nhập tháng 11');
    expect(within(incomes).getByText('Tạm tính theo tháng 10')).toBeTruthy();
    expect(incomes.textContent).toContain('28.000.000');
    expect(incomes.textContent).toContain(
      'Chưa có khoản thu nào trong tháng 11.',
    );
    await user().click(
      within(incomes).getByRole('button', { name: 'Thêm giao dịch' }),
    );
    expect(
      await screen.findByRole('dialog', { name: 'Thêm giao dịch' }),
    ).toBeTruthy();
  });
});

describe('the one place of the categories (AC-11)', () => {
  const EXPENSES = CATEGORIES.filter((each) => each.kind === 'expense');
  const field = (within_: ReturnType<typeof within>, name: string) =>
    within_.findByRole('button', { name: new RegExp(`^${name}`) });

  it('holds every expense category, the unassigned ones first', async () => {
    const { writes } = page();
    const actions = user();
    const categories = await card('Xếp danh mục');
    const inside = within(categories);
    await field(inside, SHOPPING.name);
    const names = inside.getAllByRole('button').map((each) => {
      const [label] = each.getAttribute('aria-labelledby')!.split(' ');
      return document.getElementById(label!)!.textContent;
    });
    expect(names).toHaveLength(EXPENSES.length);
    const place = (name: string) => names.indexOf(name);
    // Two are assigned, one of them to an envelope inside a jar.
    expect([place(FOOD.name), place(BILLS.name)].sort()).toEqual([
      EXPENSES.length - 2,
      EXPENSES.length - 1,
    ]);
    const waiting = inside.getByRole('group', { name: 'Chưa xếp' });
    expect(waiting.textContent).toContain(`${EXPENSES.length - 2} danh mục`);
    expect(waiting.textContent).toContain('1,60 tr');
    expect(within(waiting).queryByText(FOOD.name)).toBeNull();

    await actions.click(await field(within(waiting), SHOPPING.name));
    expect(
      await screen.findByRole('option', { name: '— Ăn vặt' }),
    ).toBeTruthy();
    await actions.click(screen.getByRole('option', { name: 'Hưởng thụ' }));
    await waitFor(() =>
      expect(writes).toEqual([
        {
          method: 'PUT',
          path: `/mapping/${SHOPPING.id}`,
          body: { bucketId: ENJOYMENT },
        },
      ]),
    );
  });

  it.each(['jars', 'fifty_thirty_twenty', 'envelopes', 'zero_based'])(
    'is the only one that assigns under %s',
    async (method) => {
      page({
        views: {
          '2026-11': { ...NOVEMBER, plan: { method, revision: 1 } },
        },
      });
      const categories = await card('Xếp danh mục');
      await field(within(categories), SHOPPING.name);
      for (const { name } of EXPENSES) {
        expect(
          main().getAllByRole('button', { name: new RegExp(`^${name}`) }),
        ).toHaveLength(1);
      }
      expect(main().queryByText('Ánh xạ danh mục')).toBeNull();
      expect(main().queryByText('Chưa phân loại')).toBeNull();
    },
  );

  it('keeps the focus on a category that moves out of the unassigned', async () => {
    page({
      reply: () =>
        json({
          ...NOVEMBER,
          mapping: [
            ...(NOVEMBER.mapping as object[]),
            { categoryId: SHOPPING.id, bucketId: ENJOYMENT },
          ],
          unmapped: [],
        }),
    });
    const actions = user();
    const inside = within(await card('Xếp danh mục'));
    await actions.click(await field(inside, SHOPPING.name));
    await actions.click(
      await screen.findByRole('option', { name: 'Hưởng thụ' }),
    );
    await waitFor(() =>
      expect(
        within(inside.getByRole('group', { name: 'Chưa xếp' })).queryByText(
          SHOPPING.name,
        ),
      ).toBeNull(),
    );
    const moved = await field(inside, SHOPPING.name);
    expect(moved.textContent).toContain('Hưởng thụ');
    await waitFor(() => expect(document.activeElement).toBe(moved));
  });

  it('is only read by a member', async () => {
    page({ role: 'member' });
    const categories = await card('Xếp danh mục');
    expect(await field(within(categories), FOOD.name)).toHaveProperty(
      'disabled',
      true,
    );
    expect(categories.textContent).toContain('Chỉ chủ sở hữu');
  });

  it('is led to from the summary while unassigned spending waits', async () => {
    page();
    const categories = await card('Xếp danh mục');
    await user().click(
      main().getByRole('button', {
        name: /1 danh mục chưa xếp đã chi 1,60 tr/,
      }),
    );
    await waitFor(() =>
      expect(categories.contains(document.activeElement)).toBe(true),
    );
  });

  it('has no such line when nothing unassigned was spent', async () => {
    page({ views: { '2026-11': { ...NOVEMBER, unmapped: [] } } });
    await card('Xếp danh mục');
    expect(main().queryByText(/chưa xếp đã chi/)).toBeNull();
  });
});

describe('an earlier month (AC-12)', () => {
  it('shows its own figures, with no pace and no plan editing', async () => {
    const { reads } = page();
    const actions = user();
    await card('Thu nhập tháng 11');
    const next = () =>
      within(main().getByRole('group', { name: 'Chọn tháng' })).getByRole(
        'button',
        { name: 'Tháng sau' },
      );
    // Nothing comes after the current month.
    expect(next()).toHaveProperty('disabled', true);
    expect(main().getByText('Nhịp là gì?')).toBeTruthy();
    expect(main().getByRole('button', { name: 'Sửa hạn mức' })).toBeTruthy();
    expect(main().getAllByTestId('pace-tick').length).toBeGreaterThan(0);

    const incomes = await openOctober(actions);
    expect(reads).toContain('2026-10');
    expect(incomes.textContent).toContain('28.000.000');
    expect(main().getByText('Còn lại của tháng 10')).toBeTruthy();
    expect(main().getByText(/tính lại theo/)).toBeTruthy();
    expect(main().queryByText('Nhịp là gì?')).toBeNull();
    expect(main().queryByText(/₫\/ngày/)).toBeNull();
    expect(main().queryAllByTestId('pace-tick')).toHaveLength(0);
    expect(main().queryByRole('button', { name: 'Sửa hạn mức' })).toBeNull();
    expect(
      screen.queryByRole('region', { name: 'Cài đặt ngân sách' }),
    ).toBeNull();
    expect(main().getByRole('button', { name: '50/30/20' })).toHaveProperty(
      'disabled',
      true,
    );

    await actions.click(next());
    expect(await main().findByText('Nhịp là gì?')).toBeTruthy();
    expect(await card('Cài đặt ngân sách')).toBeTruthy();
  });

  it('offers no cover there', async () => {
    const over = (view: Raw): Raw => ({
      ...view,
      buckets: [
        jar(ESSENTIALS, 'essentials', 'Thiết yếu', '17600000', '0'),
        jar(SMALL, null, 'Ăn vặt', '800000', '900000', {
          parentId: ESSENTIALS,
          role: 'bucket',
          shareBps: null,
          status: 'over_plan',
        }),
        jar(id(608), null, 'Khác', '500000', '0', {
          parentId: ESSENTIALS,
          role: 'other',
          shareBps: null,
        }),
      ],
    });
    page({ views: { '2026-11': over(NOVEMBER), '2026-10': over(OCTOBER) } });
    await card('Thu nhập tháng 11');
    expect(main().getByRole('button', { name: 'Bù từ Khác' })).toBeTruthy();
    await openOctober(user());
    expect(main().queryByRole('button', { name: 'Bù từ Khác' })).toBeNull();
  });

  it('saves ticks and categories, and stays in that month', async () => {
    const { writes } = page();
    const actions = user();
    const incomes = await openOctober(actions);
    await actions.click(within(incomes).getByRole('checkbox'));
    await waitFor(() => expect(writes).toHaveLength(1));
    const categories = await card('Xếp danh mục');
    await actions.click(
      await within(categories).findByRole('button', {
        name: new RegExp(`^${SHOPPING.name}`),
      }),
    );
    await actions.click(
      await screen.findByRole('option', { name: 'Hưởng thụ' }),
    );
    await waitFor(() => expect(writes).toHaveLength(2));
    expect(writes).toEqual([
      {
        method: 'PUT',
        path: `/income/${id(903)}?month=2026-10`,
        body: { included: false },
      },
      {
        method: 'PUT',
        path: `/mapping/${SHOPPING.id}?month=2026-10`,
        body: { bucketId: ENJOYMENT },
      },
    ]);
    expect(await card('Thu nhập tháng 10')).toBeTruthy();
    expect(main().getByText('Còn lại của tháng 10')).toBeTruthy();
  });

  it('reads the current month again after a write in an earlier one', async () => {
    const { reads } = page();
    const actions = user();
    const incomes = await openOctober(actions);
    await actions.click(within(incomes).getByRole('checkbox'));
    await waitFor(() => expect(incomes.textContent).toContain('0₫'));
    const before = reads.filter((month) => month === '2026-11').length;
    await actions.click(
      within(main().getByRole('group', { name: 'Chọn tháng' })).getByRole(
        'button',
        { name: 'Tháng sau' },
      ),
    );
    await card('Thu nhập tháng 11');
    await waitFor(() =>
      expect(
        reads.filter((month) => month === '2026-11').length,
      ).toBeGreaterThan(before),
    );
  });
});

describe('what the budget no longer asks (AC-13)', () => {
  const GONE = {
    vi: /\bkỳ\b|chốt|chia lương|tiền thừa|tiền dư|ngày bắt đầu/i,
    en: /period|payday|leftover|close|start day/i,
  };

  it.each(['vi', 'en'] as const)(
    'says nothing of it in %s',
    async (language) => {
      page({ language });
      const heading = language === 'vi' ? 'Ngân sách' : 'Budget';
      await screen.findByRole('heading', { level: 1, name: heading });
      const settings = await card(
        language === 'vi' ? 'Cài đặt ngân sách' : 'Budget settings',
      );
      await card(language === 'vi' ? 'Thu nhập tháng 11' : 'November income');
      await card(language === 'vi' ? 'Xếp danh mục' : 'Assign categories');
      expect(
        main().getByText(
          language === 'vi' ? 'Tháng 11 · 6 chiếc lọ' : 'November · 6 jars',
        ),
      ).toBeTruthy();
      expect(screen.getByRole('main').textContent).not.toMatch(GONE[language]);
      expect(main().queryByRole('textbox')).toBeNull();
      // What is left: a limit, the six shares, and the way to the alert.
      expect(within(settings).getAllByRole('button')).toHaveLength(2);
      expect(within(settings).getAllByRole('link')).toHaveLength(1);
    },
  );

  it.each(['vi', 'en'] as const)(
    'says nothing of it in the setup in %s',
    async (language) => {
      page({ language, views: { '2026-11': noPlan(NOVEMBER) } });
      await card(language === 'vi' ? 'Thu nhập tháng 11' : 'November income');
      expect(screen.getByRole('main').textContent).not.toMatch(GONE[language]);
      expect(main().queryByRole('textbox')).toBeNull();
      expect(main().queryByRole('spinbutton')).toBeNull();
    },
  );

  it.each([
    ['vi', 'Chưa có hạn mức'],
    ['en', 'No limit yet'],
  ] as const)(
    'says that a ratio jar without income has no limit yet in %s',
    async (language, words) => {
      page({
        language,
        views: {
          '2026-11': {
            ...NOVEMBER,
            income: EMPTY_INCOME,
            buckets: [
              jar(ESSENTIALS, 'essentials', 'Thiết yếu', '0', '500000', {
                status: 'over_plan',
              }),
            ],
          },
        },
      });
      await card(language === 'vi' ? 'Thu nhập tháng 11' : 'November income');
      const jarCard = main()
        .getByRole('heading', { name: 'Thiết yếu' })
        .closest('[data-bucket-key]')!;
      expect(jarCard.textContent).toContain(words);
      expect(jarCard.textContent).not.toMatch(/Vượt kế hoạch|Over plan/);
    },
  );

  it('says what zero-based has assigned beyond the income', async () => {
    page({
      views: {
        '2026-11': {
          ...NOVEMBER,
          plan: { method: 'zero_based', revision: 1 },
          unassigned: '-500000',
        },
      },
    });
    await card('Thu nhập tháng 11');
    expect(
      main().getByText('Phân bổ vượt').parentElement!.textContent,
    ).toContain('500.000');
    expect(main().queryByText(/Bản nháp/)).toBeNull();
  });
});
