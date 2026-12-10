import type { BudgetView } from '@fintrack/shared';
import { QueryClient } from '@tanstack/react-query';
import { createMemoryHistory } from '@tanstack/react-router';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../app.js';
import { id } from '../goals/test-data.js';
import {
  BUDGET,
  CATEGORIES,
  NO_PLAN,
  WALLETS,
  WS_ID,
  bucket,
  json,
} from '../overview/test-data.js';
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

const base = `/api/workspaces/${WS_ID}`;
const ESSENTIALS = id(601);

/** An envelope that is over its limit, and the "Khác" that can cover it. */
const ENVELOPES: BudgetView = {
  ...BUDGET,
  buckets: [
    bucket(1, 'essentials', 'Thiết yếu', 17_600_000n, 12_980_000n, {
      shareBps: 5500,
    }),
    bucket(2, 'savings', 'Tiết kiệm', 3_200_000n, 3_200_000n, {
      status: null,
    }),
    bucket(3, 'education', 'Giáo dục', 3_200_000n, 1_150_000n),
    bucket(4, 'enjoyment', 'Hưởng thụ', 3_200_000n, 2_890_000n),
    bucket(5, 'freedom', 'Tự do tài chính', 3_200_000n, 1_000_000n, {
      status: null,
    }),
    bucket(6, 'giving', 'Cho đi', 1_600_000n, 1_700_000n, {
      status: 'over_plan',
      shareBps: 500,
    }),
    bucket(7, 'coffee', 'Cà phê', 800_000n, 900_000n, {
      parentId: ESSENTIALS,
      role: 'bucket',
      shareBps: null,
      status: 'over_plan',
    }),
    bucket(8, 'other', 'Khác', 500_000n, 100_000n, {
      parentId: ESSENTIALS,
      role: 'other',
      shareBps: null,
    }),
  ],
};

interface Write {
  method: string;
  path: string;
  body: Record<string, unknown>;
}

interface Setup {
  view?: BudgetView;
  /** What a write answers; by default the view as it was. */
  reply?: (write: Write) => Response | undefined;
}

function open({ view = ENVELOPES, reply }: Setup = {}) {
  const writes: Write[] = [];
  const down = { budget: false, categories: false };
  let hold: Promise<void> | null = null;
  let release = () => {};

  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();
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
              role: 'owner',
            },
          ],
        });
      }
      if (url === `${base}/wallets`) return json(WALLETS);
      if (url === `${base}/categories`) {
        return down.categories
          ? json({ code: 'INTERNAL', message: 'x' }, 500)
          : json({ categories: CATEGORIES });
      }
      if (url === `${base}/budget/automation`) {
        return json({
          splitOnPayday: false,
          suggestLeftover: false,
          splitPeriodStart: null,
          leftover: null,
        });
      }
      if (url.startsWith(`${base}/budget`)) {
        if (method === 'GET') {
          if (hold) await hold;
          return down.budget
            ? json({ code: 'INTERNAL', message: 'x' }, 500)
            : json(view);
        }
        const write = {
          method,
          path: url.slice(`${base}/budget`.length),
          body: JSON.parse(String(init?.body)) as Record<string, unknown>,
        };
        writes.push(write);
        return reply?.(write) ?? json(view);
      }
      return json({ code: 'NOT_FOUND', message: 'Not found' }, 404);
    }),
  );

  const start = () => {
    const router = createAppRouter(
      createMemoryHistory({ initialEntries: ['/budget'] }),
    );
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    render(<App router={router} queryClient={queryClient} />);
  };

  return {
    writes,
    down,
    start,
    holdBudget() {
      hold = new Promise<void>((resolve) => {
        release = resolve;
      });
    },
    releaseBudget() {
      hold = null;
      release();
    },
  };
}

function page(setup?: Setup) {
  const state = open(setup);
  state.start();
  return state;
}

const setWidth = (width: number) =>
  Object.defineProperty(window, 'innerWidth', {
    value: width,
    writable: true,
    configurable: true,
  });

const user = () => userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
const main = () => within(screen.getByRole('main'));
const loaded = () => screen.findByText('Nhịp là gì?');
const noDialog = () =>
  waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

/** Opens one of the rows of "Thiết lập kỳ". */
async function setting(
  actions: ReturnType<typeof user>,
  row: string | RegExp,
  title: string,
) {
  await loaded();
  const card = screen.getByRole('region', { name: 'Thiết lập kỳ' });
  await actions.click(within(card).getByRole('button', { name: row }));
  return screen.findByRole('dialog', { name: title });
}

async function pick(
  actions: ReturnType<typeof user>,
  form: HTMLElement,
  field: string,
  option: string,
) {
  await actions.click(
    await within(form).findByRole('button', {
      name: new RegExp(`^${field}`),
    }),
  );
  await actions.click(await screen.findByRole('option', { name: option }));
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(new Date('2026-11-26T02:00:00Z'));
  setWidth(1440);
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
  setWidth(1024);
});

describe('the header of /budget', () => {
  it('holds the title, the period, and the switch, and leaves search to the side (AC-1)', async () => {
    page();
    await loaded();
    expect(
      main().getByRole('heading', { level: 1, name: 'Ngân sách' }),
    ).toBeTruthy();
    expect(main().getByText('Kỳ 01/11 – 30/11 · 6 chiếc lọ')).toBeTruthy();
    expect(
      main()
        .getByRole('button', { name: '6 chiếc lọ' })
        .getAttribute('aria-pressed'),
    ).toBe('true');
    expect(main().queryByRole('button', { name: /^Tìm kiếm/ })).toBeNull();
    expect(main().queryByRole('button', { name: 'Thêm giao dịch' })).toBeNull();
    // Search and the bell are the side's from 768px (ADR-084).
    expect(main().queryByRole('button', { name: /^Thông báo/ })).toBeNull();
  });

  it('adds a transaction below 1024px (AC-1)', async () => {
    setWidth(900);
    page();
    await loaded();
    await user().click(main().getByRole('button', { name: 'Thêm giao dịch' }));
    expect(
      await screen.findByRole('dialog', { name: 'Thêm giao dịch' }),
    ).toBeTruthy();
  });

  it('is the header of a phone below 768px (AC-2)', async () => {
    setWidth(390);
    page();
    await loaded();
    expect(main().getByRole('button', { name: 'Tìm kiếm' })).toBeTruthy();
    expect(main().getByRole('button', { name: /^Thông báo/ })).toBeTruthy();
    expect(main().queryByRole('button', { name: 'Thêm giao dịch' })).toBeNull();
    expect(main().queryByRole('button', { name: 'Tài khoản' })).toBeNull();
    // Every jar stands open, its envelopes with it.
    expect(main().getByText('Cà phê')).toBeTruthy();
    expect(
      screen.getByRole('navigation', { name: 'Điều hướng dưới' }),
    ).toBeTruthy();
  });

  it('lays the jars in one, two, then three columns', async () => {
    page();
    await loaded();
    const card = main()
      .getByRole('heading', { name: 'Giáo dục' })
      .closest('[data-bucket-key]')!;
    expect(card.parentElement!.className).toContain('grid-cols-1');
    expect(card.parentElement!.className).toContain('md:grid-cols-2');
    expect(card.parentElement!.className).toContain('lg:grid-cols-3');
  });

  it('stays as it is from loading to loaded (AC-6)', async () => {
    const state = open();
    state.holdBudget();
    state.start();
    const title = await screen.findByRole('heading', {
      level: 1,
      name: 'Ngân sách',
    });
    const method = main().getByRole('button', { name: '6 chiếc lọ' });
    expect((method as HTMLButtonElement).disabled).toBe(true);
    expect(
      screen.getByRole('status', { name: 'Đang tải ngân sách' }),
    ).toBeTruthy();

    state.releaseBudget();
    await loaded();
    expect(title.isConnected).toBe(true);
    expect(method.isConnected).toBe(true);
    expect((method as HTMLButtonElement).disabled).toBe(false);
  });

  it('says that the budget failed, and reads it again (AC-6)', async () => {
    const state = open();
    state.down.budget = true;
    state.start();
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Không tải được ngân sách. Vui lòng thử lại.',
    );
    const title = main().getByRole('heading', { level: 1 });
    expect(main().queryByRole('button', { name: /^Tìm kiếm/ })).toBeNull();

    state.down.budget = false;
    await user().click(main().getByRole('button', { name: 'Thử lại' }));
    await loaded();
    expect(title.isConnected).toBe(true);
  });
});

/** The sign that a money field writes before its amount. */
const signOf = (field: HTMLElement) =>
  field.parentElement!.parentElement!.firstElementChild!.textContent;

describe('the plan of S04', () => {
  it('writes the method that is pressed, and no other (AC-3)', async () => {
    const { writes } = page();
    await loaded();
    const actions = user();
    await actions.click(main().getByRole('button', { name: '6 chiếc lọ' }));
    expect(writes).toHaveLength(0);
    await actions.click(main().getByRole('button', { name: '50/30/20' }));
    await waitFor(() => expect(writes).toHaveLength(1));
    expect(writes[0]).toEqual({
      method: 'PATCH',
      path: '',
      body: { method: 'fifty_thirty_twenty' },
    });
  });

  it('saves a hand-set limit with the limit it opened with (AC-3)', async () => {
    const { writes } = page();
    await loaded();
    const actions = user();
    // The envelopes of Thiết yếu; the share jars have no limit of their own.
    const edits = main().getAllByRole('button', { name: 'Sửa hạn mức' });
    expect(edits).toHaveLength(2);
    await actions.click(edits[0]!);
    const field = main().getByRole('textbox', {
      name: 'Hạn mức của phong bì',
    });
    expect(signOf(field)).toBe('');
    await actions.clear(field);
    await actions.type(field, '1000000');
    await actions.click(main().getByRole('button', { name: 'Lưu hạn mức' }));
    await waitFor(() => expect(writes).toHaveLength(1));
    expect(writes[0]).toEqual({
      method: 'PATCH',
      path: `/buckets/${id(607)}`,
      body: { limit: '1000000', expectedLimit: '800000' },
    });
  });

  it('asks before a cover, and returns the focus on Huỷ (AC-3)', async () => {
    const { writes } = page();
    await loaded();
    const actions = user();
    const offer = main().getByRole('button', { name: 'Bù từ Khác' });
    await actions.click(offer);
    const dialog = await screen.findByRole('alertdialog', {
      name: 'Bù 100.000 ₫ cho Cà phê từ Khác?',
    });
    await actions.click(within(dialog).getByRole('button', { name: 'Huỷ' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(writes).toHaveLength(0);
    await waitFor(() => expect(document.activeElement).toBe(offer));

    await actions.click(offer);
    await actions.click(
      await screen.findByRole('button', { name: 'Xác nhận bù' }),
    );
    await waitFor(() => expect(writes).toHaveLength(1));
    expect(writes[0]).toEqual({
      method: 'POST',
      path: '/cover',
      body: {
        expectedRevision: 1,
        bucketId: id(607),
        sourceBucketId: id(608),
        periodStart: '2026-11-01',
        amount: '100000',
        expectedBucketLimit: '800000',
        expectedSourceLimit: '500000',
      },
    });
  });

  it('shows a failed write of the page in its own notice (AC-3)', async () => {
    page({ reply: () => json({ code: 'INTERNAL', message: 'x' }, 500) });
    await loaded();
    await user().click(main().getByRole('button', { name: '50/30/20' }));
    expect(await main().findByRole('alert')).toBeTruthy();
  });
});

describe('the settings of the period', () => {
  it('saves the plan income as the only change, and closes (AC-1)', async () => {
    const { writes } = page();
    const actions = user();
    const form = await setting(actions, /^Thu nhập của kỳ/, 'Thu nhập của kỳ');
    const amount = within(form).getByRole('textbox', { name: 'Số tiền' });
    const save = within(form).getByRole('button', { name: 'Lưu thu nhập' });
    // The figure it opened with is not a change.
    expect((save as HTMLButtonElement).disabled).toBe(true);
    await actions.clear(amount);
    await actions.type(amount, '35000000');
    await actions.click(save);
    await noDialog();
    expect(writes).toEqual([
      { method: 'PATCH', path: '', body: { income: '35000000' } },
    ]);
  });

  it('keeps a refused income inside its setting (AC-2)', async () => {
    page({
      reply: () => json({ code: 'CONFLICT', message: 'Close the period' }, 409),
    });
    const actions = user();
    const form = await setting(actions, /^Thu nhập của kỳ/, 'Thu nhập của kỳ');
    const amount = within(form).getByRole('textbox', { name: 'Số tiền' });
    await actions.clear(amount);
    await actions.type(amount, '35000000');
    await actions.click(
      within(form).getByRole('button', { name: 'Lưu thu nhập' }),
    );
    expect(await within(form).findByRole('alert')).toBeTruthy();
    expect(screen.getByRole('dialog', { name: 'Thu nhập của kỳ' })).toBe(form);
    // The page says nothing of it behind the layer.
    expect(screen.getAllByRole('alert')).toHaveLength(1);
  });

  it('saves the start day, closes, and shows it at once (AC-4)', async () => {
    const { writes } = page({
      reply: () =>
        json({ ...ENVELOPES, plan: { ...ENVELOPES.plan, startDay: 5 } }),
    });
    const actions = user();
    const form = await setting(
      actions,
      'Ngày bắt đầu kỳ · ngày 1',
      'Ngày bắt đầu kỳ',
    );
    expect(
      within(form).getAllByText(/Ngày mới áp dụng ngay cho kỳ đang mở/),
    ).toHaveLength(1);
    const day = within(form).getByLabelText('Ngày');
    await actions.clear(day);
    await actions.type(day, '5');
    await actions.click(within(form).getByRole('button', { name: 'Lưu ngày' }));
    await noDialog();
    expect(writes).toEqual([
      { method: 'POST', path: '/start-day', body: { startDay: 5 } },
    ]);
    expect(
      await screen.findByRole('button', { name: 'Ngày bắt đầu kỳ · ngày 5' }),
    ).toBeTruthy();
  });

  it('sends no empty, out-of-range, or unchanged start day', async () => {
    const { writes } = page();
    const actions = user();
    const form = await setting(actions, /^Ngày bắt đầu kỳ/, 'Ngày bắt đầu kỳ');
    const day = within(form).getByLabelText('Ngày');
    const save = within(form).getByRole('button', { name: 'Lưu ngày' });
    // The day that the plan already uses.
    expect(save).toHaveProperty('disabled', true);

    for (const value of ['', '0', '29', '1.5']) {
      await actions.clear(day);
      if (value) await actions.type(day, value);
      expect(save).toHaveProperty('disabled', true);
    }
    await actions.type(day, '{Enter}');
    expect(writes).toEqual([]);
  });

  it('keeps a failure inside the setting that made it (AC-4)', async () => {
    page({ reply: () => json({ code: 'INTERNAL', message: 'x' }, 500) });
    const actions = user();
    const form = await setting(actions, /^Ngày bắt đầu kỳ/, 'Ngày bắt đầu kỳ');
    const day = within(form).getByLabelText('Ngày');
    await actions.clear(day);
    await actions.type(day, '5');
    await actions.click(within(form).getByRole('button', { name: 'Lưu ngày' }));
    expect(await within(form).findByRole('alert')).toBeTruthy();
    // The page says nothing of it behind the layer.
    expect(screen.getAllByRole('alert')).toHaveLength(1);
    await actions.click(within(form).getByRole('button', { name: 'Huỷ' }));
    await noDialog();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('writes a category as it is mapped (AC-4)', async () => {
    const { writes } = page();
    const actions = user();
    const form = await setting(actions, 'Ánh xạ danh mục', 'Ánh xạ danh mục');
    await pick(actions, form, CATEGORIES[0]!.name, '— Cà phê');
    await waitFor(() => expect(writes).toHaveLength(1));
    expect(writes[0]).toEqual({
      method: 'PUT',
      path: `/mapping/${CATEGORIES[0]!.id}`,
      body: { bucketId: id(607) },
    });
    // It has no save of its own, so it stays open for the next one.
    expect(screen.getByRole('dialog', { name: 'Ánh xạ danh mục' })).toBe(form);
  });

  it('says that the categories failed, and reads them again (AC-6)', async () => {
    const state = open();
    state.down.categories = true;
    state.start();
    const actions = user();
    const form = await setting(actions, 'Ánh xạ danh mục', 'Ánh xạ danh mục');
    expect((await within(form).findByRole('alert')).textContent).toBe(
      'Không tải được danh mục.',
    );
    state.down.categories = false;
    await actions.click(within(form).getByRole('button', { name: 'Thử lại' }));
    expect(
      await within(form).findByRole('button', {
        name: new RegExp(`^${CATEGORIES[0]!.name}`),
      }),
    ).toBeTruthy();
  });

  it('adds an envelope as the Khác of a jar (AC-4)', async () => {
    const { writes } = page();
    const actions = user();
    const form = await setting(actions, 'Thêm hạn mức', 'Thêm hạn mức');
    const add = within(form).getByRole('button', { name: 'Thêm' });
    expect((add as HTMLButtonElement).disabled).toBe(true);
    await actions.type(within(form).getByLabelText('Tên'), 'Đi lại');
    const limit = within(form).getByRole('textbox', { name: 'Hạn mức' });
    expect(signOf(limit)).toBe('');
    await actions.type(limit, '700000');
    // Under a ratio method a new limit lives in a jar.
    expect((add as HTMLButtonElement).disabled).toBe(true);
    await pick(actions, form, 'Thuộc lọ', 'Giáo dục');
    await actions.click(within(form).getByRole('checkbox'));
    await actions.click(add);
    await noDialog();
    expect(writes).toEqual([
      {
        method: 'POST',
        path: '/buckets',
        body: {
          name: 'Đi lại',
          limit: '700000',
          parentId: id(603),
          role: 'other',
        },
      },
    ]);
  });

  it('saves the six shares only when they add up (AC-4)', async () => {
    const { writes } = page();
    const actions = user();
    const form = await setting(actions, 'Tỉ lệ 6 lọ', 'Tỉ lệ 6 lọ');
    const save = within(form).getByRole('button', { name: 'Lưu tỉ lệ' });
    expect((save as HTMLButtonElement).disabled).toBe(false);
    const education = within(form).getByRole('textbox', { name: 'Giáo dục' });
    await actions.clear(education);
    await actions.type(education, '9');
    expect(within(form).getByText('Tổng: 99% / 100%')).toBeTruthy();
    expect((save as HTMLButtonElement).disabled).toBe(true);
    await actions.clear(education);
    await actions.type(education, '10');
    await actions.click(save);
    await noDialog();
    expect(writes).toHaveLength(1);
    expect(writes[0]).toMatchObject({ method: 'PUT', path: '/shares' });
    expect(writes[0]!.body.shares).toHaveLength(6);
  });

  it('closes an ended period, and says so on the page (AC-4)', async () => {
    const { writes } = page();
    const actions = user();
    const form = await setting(
      actions,
      'Chốt kỳ đã kết thúc',
      'Chốt kỳ đã kết thúc',
    );
    await actions.click(
      within(form).getByRole('button', { name: /^Ngày trong kỳ/ }),
    );
    await actions.click(
      await screen.findByRole('button', { name: /(^|\D)10\/11\/2026/ }),
    );
    await actions.click(within(form).getByRole('button', { name: 'Chốt kỳ' }));
    await noDialog();
    expect(writes).toEqual([
      { method: 'POST', path: '/close', body: { periodStart: '2026-11-10' } },
    ]);
    expect(
      main().getByText('Đã chốt kỳ. Kế hoạch đang mở vẫn là kỳ hiện tại.'),
    ).toBeTruthy();
  });

  it('says what a setting does in the sheet of a phone (AC-4)', async () => {
    setWidth(390);
    page();
    const actions = user();
    const form = await setting(
      actions,
      'Chốt kỳ đã kết thúc',
      'Chốt kỳ đã kết thúc',
    );
    expect(
      within(form).getByText(/Chốt kỳ sẽ giữ nguyên kế hoạch/),
    ).toBeTruthy();
  });
});

describe('the setup of S08', () => {
  it('sends the method, the income, and the start day (AC-5)', async () => {
    const { writes } = page({ view: NO_PLAN });
    const actions = user();
    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: 'Thiết lập ngân sách',
      }),
    ).toBeTruthy();
    expect(main().getByText('Khuyên dùng')).toBeTruthy();
    expect(main().queryByRole('group', { name: 'Phương pháp' })).toBeNull();
    const start = main().getByRole('button', {
      name: 'Bắt đầu với 6 chiếc lọ',
    });
    expect((start as HTMLButtonElement).disabled).toBe(true);

    await actions.type(
      main().getByRole('textbox', { name: 'Số tiền' }),
      '32000000',
    );
    expect(
      main().getByRole('heading', {
        name: 'Xem trước · 6 chiếc lọ với 32.000.000 ₫',
      }),
    ).toBeTruthy();

    const day = main().getByLabelText('Ngày bắt đầu kỳ');
    await actions.clear(day);
    await actions.type(day, '29');
    expect(main().getByRole('alert').textContent).toContain('từ 1 đến 28');
    expect((start as HTMLButtonElement).disabled).toBe(true);
    await actions.clear(day);
    await actions.type(day, '5');
    await actions.click(start);
    await waitFor(() => expect(writes).toHaveLength(1));
    expect(writes[0]).toEqual({
      method: 'POST',
      path: '',
      body: { method: 'jars', income: '32000000', startDay: 5 },
    });
  });

  it('puts the start action under the screen on a phone (AC-5)', async () => {
    setWidth(390);
    page({ view: NO_PLAN });
    await screen.findByRole('heading', { name: 'Thiết lập ngân sách' });
    expect(main().getByText('Chọn cách chia thu nhập')).toBeTruthy();
    const start = main().getByRole('button', {
      name: 'Bắt đầu với 6 chiếc lọ',
    });
    expect(start.closest('header')).toBeNull();
    expect(start.parentElement!.className).toContain('sticky');
    await user().click(main().getByRole('button', { name: /^50\/30\/20/ }));
    expect(main().getByRole('button', { name: 'Bắt đầu với 50/30/20' })).toBe(
      start,
    );
  });
});
