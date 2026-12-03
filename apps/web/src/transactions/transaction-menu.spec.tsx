import { QueryClient } from '@tanstack/react-query';
import { createMemoryHistory } from '@tanstack/react-router';
import { render, screen, waitFor, within } from '@testing-library/react';
import { userEvent, type UserEvent } from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../app.js';
import { addDaysToIsoDate, getTodayIsoDate } from '../lib/date.js';
import { createAppRouter } from '../routes.js';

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

const id = (n: number) =>
  `abcdef00-0000-4000-8000-${String(n).padStart(12, '0')}`;
const WS_ID = id(100);
const TODAY = getTodayIsoDate('Asia/Ho_Chi_Minh');
const TOMORROW = addDaysToIsoDate(TODAY, 1);

function transaction(n: number, changes: Record<string, unknown>) {
  return {
    id: id(700 + n),
    kind: 'expense',
    amount: '100000',
    walletId: id(1),
    toWalletId: null,
    categoryId: id(11),
    occurredAt: '2026-11-15T08:15:00+07:00',
    title: null,
    note: null,
    split: null,
    source: 'manual',
    ...changes,
  };
}

const SPLIT = transaction(1, {
  title: 'Ăn tối',
  note: 'Cùng bạn',
  walletId: id(2),
  split: { totalAmount: '300000', peopleCount: 3, myShare: '100000' },
});
const LATE_INCOME = transaction(2, {
  kind: 'income',
  amount: '5000000',
  categoryId: id(12),
  title: 'Tiền thưởng',
  occurredAt: '2026-11-30T09:00:00+07:00',
});
const TRANSFER = transaction(3, {
  kind: 'transfer',
  categoryId: null,
  toWalletId: id(2),
  title: 'Rút tiền',
});

const ADJUSTED_UP = transaction(4, {
  kind: 'adjustment_in',
  amount: '250000',
  categoryId: null,
  title: 'Điều chỉnh số dư',
});
const ADJUSTED_DOWN = transaction(5, {
  kind: 'adjustment_out',
  amount: '40000',
  walletId: id(2),
  categoryId: null,
  title: 'Điều chỉnh số dư',
});

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status });

function createServer(role: string) {
  const server = {
    writes: [] as { call: string; body: Record<string, unknown> }[],
    fetch: async (input: RequestInfo | URL, init?: RequestInit) => {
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
      const path = url.replace(`/api/workspaces/${WS_ID}`, '');
      const body = init?.body
        ? (JSON.parse(init.body as string) as Record<string, unknown>)
        : {};
      if (method === 'POST') {
        server.writes.push({ call: `POST ${path}`, body });
        if (path === '/transactions') {
          return json(transaction(9, body), 201);
        }
        return json(
          {
            id: id(900),
            title: null,
            note: null,
            ...body,
            nextRunOn: '2027-01-15',
            status: 'active',
            pausedAt: null,
            pauseReason: null,
          },
          201,
        );
      }
      if (path === '/wallets') {
        return json({
          wallets: [
            { id: id(1), name: 'Tiền mặt', type: 'cash' },
            { id: id(2), name: 'MoMo', type: 'ewallet' },
          ].map((wallet) => ({
            ...wallet,
            openingBalance: '0',
            creditLimit: null,
            balance: '0',
          })),
        });
      }
      if (path === '/categories') {
        return json({
          categories: [
            { id: id(11), name: 'Ăn uống', kind: 'expense', icon: 'utensils' },
            { id: id(12), name: 'Lương', kind: 'income', icon: 'briefcase' },
          ].map((category) => ({
            ...category,
            parentId: null,
            colorToken: 'blue',
          })),
        });
      }
      if (path === '/recurring-rules') return json({ rules: [] });
      if (path.startsWith('/transactions')) {
        return json({
          days: [
            {
              date: '2026-11-15',
              income: '5000000',
              expense: '100000',
              transactions: [
                SPLIT,
                LATE_INCOME,
                TRANSFER,
                ADJUSTED_UP,
                ADJUSTED_DOWN,
              ],
            },
          ],
        });
      }
      return json({ code: 'NOT_FOUND', message: 'gone' }, 404);
    },
  };
  return server;
}

function onAPhone() {
  vi.stubGlobal('innerWidth', 390);
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.startsWith('(max-width:'),
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
}

function open({ role = 'owner' } = {}) {
  const server = createServer(role);
  vi.stubGlobal('fetch', vi.fn(server.fetch));
  render(
    <App
      router={createAppRouter(
        createMemoryHistory({ initialEntries: ['/transactions'] }),
      )}
      queryClient={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    />,
  );
  return server;
}

/** The row of a transaction: the button that opens its detail. */
async function row(title: string) {
  const list = await screen.findByRole('list', {
    name: 'Danh sách giao dịch',
  });
  return within(list)
    .getAllByRole('button')
    .find((button) => button.textContent?.includes(title))!;
}

async function openRowMenu(user: UserEvent, title: string) {
  const item = (await row(title)).closest('li')!;
  await user.click(within(item).getByRole('button', { name: 'Thao tác' }));
  return screen.findByRole('menu', { name: 'Thao tác' });
}

const names = (menu: HTMLElement) =>
  within(menu)
    .getAllByRole('menuitem')
    .map((item) => item.textContent);

async function choose(user: UserEvent, title: string, item: string) {
  const menu = await openRowMenu(user, title);
  await user.click(within(menu).getByRole('menuitem', { name: item }));
}

const fieldText = (form: HTMLElement, field: RegExp) =>
  within(form).getByRole('button', { name: field }).textContent;

afterEach(() => vi.unstubAllGlobals());

describe('The menu of a row', () => {
  it('offers edit, duplicate, a rule, and delete', async () => {
    open();
    const user = userEvent.setup();

    expect(names(await openRowMenu(user, 'Ăn tối'))).toEqual([
      'Sửa',
      'Nhân bản',
      'Tạo lịch định kỳ',
      'Xóa giao dịch',
    ]);
  });

  it.each([
    ['a transfer', 'owner', 'Rút tiền'],
    ['a member', 'member', 'Ăn tối'],
  ])('offers no rule for %s', async (_case, role, title) => {
    open({ role });
    const user = userEvent.setup();

    expect(names(await openRowMenu(user, title))).toEqual([
      'Sửa',
      'Nhân bản',
      'Xóa giao dịch',
    ]);
  });

  it('is not on the rows of a phone, whose detail holds the entries', async () => {
    onAPhone();
    open();
    const user = userEvent.setup();
    const split = await row('Ăn tối');
    expect(screen.queryByRole('button', { name: 'Thao tác' })).toBeNull();

    await user.click(split);
    await user.click(
      await screen.findByRole('button', { name: 'Thao tác khác' }),
    );

    const sheet = await screen.findByRole('dialog', { name: 'Thao tác khác' });
    expect(
      within(sheet).getByRole('button', { name: 'Nhân bản' }),
    ).toBeTruthy();
    expect(
      within(sheet).getByRole('button', { name: 'Tạo lịch định kỳ' }),
    ).toBeTruthy();
  });

  it('keeps the two entries beside the buttons of the wide detail', async () => {
    open();
    const user = userEvent.setup();
    await user.click(await row('Ăn tối'));
    const detail = await screen.findByRole('region', {
      name: 'Chi tiết giao dịch',
    });

    await user.click(
      within(detail).getByRole('button', { name: 'Thao tác khác' }),
    );

    expect(
      names(await screen.findByRole('menu', { name: 'Thao tác khác' })),
    ).toEqual(['Nhân bản', 'Tạo lịch định kỳ']);
    expect(
      within(detail).getByRole('button', { name: 'Sửa', hidden: true }),
    ).toBeTruthy();
  });
});

describe('A balance adjustment', () => {
  it('is a row of its own, signed, in the text color', async () => {
    open();

    const up = await row('Điều chỉnh tăng');
    const down = await row('Điều chỉnh giảm');

    for (const [item, wallet, amount] of [
      [up, 'Tiền mặt', /\+250\.000/],
      [down, 'MoMo', /[-−]40\.000/],
    ] as const) {
      expect(item.textContent).toContain('Điều chỉnh số dư');
      expect(item.textContent).toContain(wallet);
      const money = item.querySelector('[data-money]')!;
      expect(money.textContent).toMatch(amount);
      expect(money.className.split(' ')).toContain('text-text');
      expect(item.querySelector('.lucide-scale')).not.toBeNull();
    }
  });

  it('is counted by Tất cả alone, and by no kind of the chips', async () => {
    open();
    const user = userEvent.setup();
    await row('Điều chỉnh tăng');
    const chip = (name: RegExp) =>
      screen.getByRole('button', { name }).textContent;

    expect(chip(/^Tất cả/)).toBe('Tất cả5');
    expect(chip(/^Chi\s*\d/)).toBe('Chi1');
    expect(chip(/^Thu\s*\d/)).toBe('Thu1');
    expect(chip(/^Chuyển ví/)).toBe('Chuyển ví1');
    expect(screen.getByText('Chưa tính 1 lượt chuyển ví')).toBeTruthy();

    await user.click(screen.getByRole('button', { name: /^Thu\s*\d/ }));

    expect(screen.queryByText('Điều chỉnh số dư')).toBeNull();
  });

  it('offers only delete in the menu of its row', async () => {
    open();
    const user = userEvent.setup();

    expect(names(await openRowMenu(user, 'Điều chỉnh tăng'))).toEqual([
      'Xóa giao dịch',
    ]);
  });

  it('is deleted from its wide detail, which holds no edit and no menu', async () => {
    open();
    const user = userEvent.setup();
    await user.click(await row('Điều chỉnh giảm'));
    const detail = await screen.findByRole('region', {
      name: 'Chi tiết giao dịch',
    });

    expect(
      within(detail).getByRole('button', { name: 'Xóa giao dịch' }),
    ).toBeTruthy();
    expect(within(detail).queryByRole('button', { name: 'Sửa' })).toBeNull();
    expect(
      within(detail).queryByRole('button', { name: 'Thao tác khác' }),
    ).toBeNull();
    expect(within(detail).getByText('Loại')).toBeTruthy();
    expect(within(detail).getByText('Điều chỉnh')).toBeTruthy();
  });

  it('is only deleted from the detail of a phone', async () => {
    onAPhone();
    open();
    const user = userEvent.setup();
    await user.click(await row('Điều chỉnh tăng'));
    const detail = await screen.findByRole('dialog', {
      name: 'Chi tiết giao dịch',
    });

    expect(within(detail).getByRole('button', { name: /Xóa/ })).toBeTruthy();
    expect(within(detail).queryByRole('button', { name: /Sửa/ })).toBeNull();
    expect(
      within(detail).queryByRole('button', { name: 'Thao tác khác' }),
    ).toBeNull();
  });
});

describe('Nhân bản', () => {
  it('fills the add form without the split, dated now, and saves only on Lưu', async () => {
    const server = open();
    const user = userEvent.setup();
    await choose(user, 'Ăn tối', 'Nhân bản');
    const form = await screen.findByRole('dialog', { name: 'Thêm giao dịch' });

    expect(
      within(form).getByRole<HTMLInputElement>('textbox', { name: 'Số tiền' })
        .value,
    ).toBe('100.000');
    expect(
      within(form).getByRole<HTMLInputElement>('textbox', {
        name: 'Tên giao dịch',
      }).value,
    ).toBe('Ăn tối');
    expect(
      within(form).getByRole<HTMLInputElement>('textbox', { name: 'Ghi chú' })
        .value,
    ).toBe('Cùng bạn');
    expect(fieldText(form, /^Danh mục/)).toBe('Ăn uống');
    expect(fieldText(form, /^Ví/)).toContain('MoMo');
    expect(within(form).queryByText(/chia 3 người/)).toBeNull();
    expect(server.writes).toEqual([]);

    await user.click(
      within(form).getByRole('button', { name: 'Lưu giao dịch' }),
    );

    await waitFor(() => expect(server.writes).toHaveLength(1));
    const [write] = server.writes;
    expect(write!.call).toBe('POST /transactions');
    expect(write!.body).toMatchObject({
      kind: 'expense',
      amount: '100000',
      title: 'Ăn tối',
      note: 'Cùng bạn',
      walletId: id(2),
      categoryId: id(11),
    });
    expect(write!.body).not.toHaveProperty('split');
    expect(String(write!.body.occurredAt).slice(0, 10)).toBe(TODAY);
  });

  it('copies both wallets of a transfer', async () => {
    const server = open();
    const user = userEvent.setup();
    await choose(user, 'Rút tiền', 'Nhân bản');
    const form = await screen.findByRole('dialog', { name: 'Thêm giao dịch' });

    await user.click(
      within(form).getByRole('button', { name: 'Lưu giao dịch' }),
    );

    await waitFor(() => expect(server.writes).toHaveLength(1));
    expect(server.writes[0]!.body).toMatchObject({
      kind: 'transfer',
      walletId: id(1),
      toWalletId: id(2),
    });
  });

  it('leaves the next add form empty', async () => {
    open();
    const user = userEvent.setup();
    await choose(user, 'Ăn tối', 'Nhân bản');
    const copy = await screen.findByRole('dialog', { name: 'Thêm giao dịch' });
    await user.click(within(copy).getByRole('button', { name: 'Hủy' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    await user.click(
      screen.getAllByRole('button', { name: 'Thêm giao dịch' })[0]!,
    );
    const form = await screen.findByRole('dialog', { name: 'Thêm giao dịch' });

    expect(
      within(form).getByRole<HTMLInputElement>('textbox', {
        name: 'Tên giao dịch',
      }).value,
    ).toBe('');
  });
});

describe('Tạo lịch định kỳ', () => {
  it('asks for the day of a transaction after the 28th, and saves a monthly rule', async () => {
    const server = open();
    const user = userEvent.setup();
    await choose(user, 'Tiền thưởng', 'Tạo lịch định kỳ');
    const form = await screen.findByRole('dialog', {
      name: 'Thêm lịch định kỳ',
    });

    expect(fieldText(form, /^Danh mục/)).toBe('Lương');
    expect(fieldText(form, /^Lặp lại/)).toBe('Hằng tháng');
    expect(fieldText(form, /^Ngày trong tháng/)).toBe('Chọn ngày');
    await user.click(within(form).getByRole('button', { name: 'Lưu lịch' }));
    expect(within(form).getByRole('alert')).toBeTruthy();
    expect(server.writes).toEqual([]);

    await user.click(
      within(form).getByRole('button', { name: /^Ngày trong tháng/ }),
    );
    await user.click(await screen.findByRole('option', { name: 'Ngày 28' }));
    await user.click(within(form).getByRole('button', { name: 'Lưu lịch' }));

    await waitFor(() => expect(server.writes).toHaveLength(1));
    expect(server.writes[0]).toEqual({
      call: 'POST /recurring-rules',
      body: {
        kind: 'income',
        amount: '5000000',
        walletId: id(1),
        categoryId: id(12),
        title: 'Tiền thưởng',
        rrule: 'FREQ=MONTHLY;BYMONTHDAY=28',
        startsOn: TOMORROW,
      },
    });
  });

  // A start today would record a transaction of today twice (ADR-064).
  it('takes the day of the transaction, from tomorrow', async () => {
    const server = open();
    const user = userEvent.setup();
    await choose(user, 'Ăn tối', 'Tạo lịch định kỳ');
    const form = await screen.findByRole('dialog', {
      name: 'Thêm lịch định kỳ',
    });

    expect(fieldText(form, /^Ngày trong tháng/)).toBe('Ngày 15');
    expect(fieldText(form, /^Bắt đầu từ/)).toContain(
      TOMORROW.split('-').reverse().join('/'),
    );
    await user.click(within(form).getByRole('button', { name: 'Lưu lịch' }));

    await waitFor(() => expect(server.writes).toHaveLength(1));
    expect(server.writes[0]!.body).toMatchObject({
      kind: 'expense',
      amount: '100000',
      note: 'Cùng bạn',
      rrule: 'FREQ=MONTHLY;BYMONTHDAY=15',
      startsOn: TOMORROW,
    });
  });
});
