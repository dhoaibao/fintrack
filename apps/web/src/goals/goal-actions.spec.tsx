import { goalsViewSchema, type Goal, type GoalsView } from '@fintrack/shared';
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
  [1, 'Vietcombank', 'bank'],
  [2, 'Tiền mặt', 'cash'],
  [3, 'Ví quỹ', 'bank'],
  [4, 'Ví Tết', 'bank'],
  [5, 'Thẻ tín dụng', 'credit'],
].map(([n, name, type]) => ({
  id: id(n as number),
  name,
  type,
  openingBalance: '0',
  creditLimit: type === 'credit' ? '10000000' : null,
  balance: '0',
}));

const viewOf = (emergency: Goal | null, goals: Goal[]): GoalsView => ({
  emergency,
  goals,
  totals: { saved: 0n, count: goals.length, autoMonthly: 0n, autoCount: 0 },
  basis: { periods: [], average: 14_500_000n },
  recent: [],
});

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status });

interface Sent {
  call: string;
  body: unknown;
}

const setWidth = (width: number) =>
  Object.defineProperty(window, 'innerWidth', {
    value: width,
    writable: true,
    configurable: true,
  });

function open(
  options: {
    view?: GoalsView;
    path?: string;
    role?: string;
    phone?: boolean;
    walletsFail?: boolean;
  } = {},
) {
  const server = {
    view: options.view ?? viewOf(fund(), [sinking(1)]),
    writes: [] as Sent[],
    /** Answers the next write instead of accepting it. */
    refusal: null as Response | null,
    /** What the goals look like after the next accepted write. */
    after: null as GoalsView | null,
    /** Answers the next write once it is released, whatever it is. */
    hold: null as (() => Promise<Response>) | null,
  };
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
              role: options.role ?? 'owner',
            },
          ],
        });
      }
      if (url.endsWith('/wallets')) {
        return options.walletsFail
          ? json({ code: 'INTERNAL', message: 'no' }, 500)
          : json({ wallets });
      }
      const path = url.replace(`/api/workspaces/${WS_ID}`, '');
      if (method === 'GET') {
        return path === '/goals'
          ? json(z.encode(goalsViewSchema, server.view))
          : json({ code: 'NOT_FOUND', message: 'none' }, 404);
      }
      server.writes.push({
        call: `${method} ${path}`,
        body: init?.body ? JSON.parse(init.body as string) : undefined,
      });
      if (server.hold) {
        const hold = server.hold;
        server.hold = null;
        return hold();
      }
      if (server.refusal) {
        const refusal = server.refusal;
        server.refusal = null;
        return refusal;
      }
      if (server.after) server.view = server.after;
      return method === 'DELETE'
        ? new Response(null, { status: 204 })
        : json(z.encode(goalsViewSchema, server.view));
    }),
  );
  setWidth(options.phone ? 390 : 1440);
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
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
  return { server, router, user };
}

const dialog = async (name: string) =>
  within(await screen.findByRole('dialog', { name }));

type Form = Awaited<ReturnType<typeof dialog>>;
type User = ReturnType<typeof userEvent.setup>;

/** The button that stands for a dropdown, named by its field and its choice. */
const field = (form: Form, label: string) =>
  form.getByRole<HTMLButtonElement>('button', {
    name: new RegExp(`^${label} `),
  });

/** The name of an option; a wallet's balance follows its name. */
const nameOf = (option: HTMLElement) =>
  option.textContent!.replace(/[\d.]+\s?₫$/, '').trim();

/** Opens a dropdown and picks the option of that name. */
async function pick(user: User, form: Form, label: string, option: string) {
  await user.click(field(form, label));
  const found = (await screen.findAllByRole('option')).find(
    (each) => nameOf(each) === option,
  );
  expect(found, option).toBeTruthy();
  await user.click(found!);
}

/** The names a dropdown offers. */
async function optionsOf(user: User, form: Form, label: string) {
  await user.click(field(form, label));
  const names = (await screen.findAllByRole('option')).map(nameOf);
  await user.keyboard('{Escape}');
  return names;
}

/** A button that can be pressed: a header holds its own off until the read. */
async function button(name: string) {
  const found = await screen.findByRole<HTMLButtonElement>('button', { name });
  await waitFor(() => expect(found.disabled).toBe(false));
  return found;
}

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(new Date('2026-11-20T05:00:00Z'));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('creating and editing a goal (AC-1)', () => {
  it('creates a goal with a new wallet', async () => {
    const { server, user } = open();
    await user.click(await button('Tạo mục tiêu'));
    const form = await dialog('Tạo mục tiêu');

    await user.type(form.getByLabelText('Tên'), ' Xe máy ');
    await user.click(form.getByRole('radio', { name: 'Du lịch' }));
    await user.type(form.getByLabelText('Số tiền mục tiêu'), '30tr');
    await pick(user, form, 'Tháng hạn', 'Tháng 6');
    await pick(user, form, 'Năm hạn', '2027');
    await user.type(form.getByLabelText('Tên ví mới'), 'Tiết kiệm xe');
    await user.type(form.getByLabelText('Số đã có'), '2tr');
    await user.click(form.getByRole('button', { name: 'Lưu' }));

    expect(await screen.findByText('Đã tạo mục tiêu')).toBeTruthy();
    expect(server.writes).toEqual([
      {
        call: 'POST /goals',
        body: {
          kind: 'sinking',
          name: 'Xe máy',
          icon: 'plane',
          target: '30000000',
          deadline: '2027-06',
          newWallet: {
            name: 'Tiết kiệm xe',
            type: 'bank',
            openingBalance: '2000000',
          },
        },
      },
    ]);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('offers only free wallets that are not cards', async () => {
    const { user } = open();
    await user.click(await button('Tạo mục tiêu'));
    const form = await dialog('Tạo mục tiêu');

    expect(await optionsOf(user, form, 'Giữ tiền ở')).toEqual([
      'Ví mới',
      'Vietcombank',
      'Tiền mặt',
    ]);
    await pick(user, form, 'Giữ tiền ở', 'Vietcombank');
    expect(form.queryByLabelText('Tên ví mới')).toBeNull();
    await user.click(form.getByRole('switch', { name: 'Tự góp' }));
    // The goal's own wallet cannot pay for it, and neither can a card.
    expect(await optionsOf(user, form, 'Lấy từ ví')).toEqual([
      'Tiền mặt',
      'Ví quỹ',
      'Ví Tết',
    ]);
  });

  it('sends only what changed, and keeps the wallet', async () => {
    const { server, user } = open({ path: `/goals/${id(901)}` });
    await user.click(await button('Sửa mục tiêu'));
    const form = await dialog('Sửa mục tiêu');

    // The goal keeps its wallet.
    expect(field(form, 'Giữ tiền ở').disabled).toBe(true);
    expect(field(form, 'Giữ tiền ở').textContent).toContain('Ví Tết');
    await user.clear(form.getByLabelText('Tên'));
    await user.type(form.getByLabelText('Tên'), 'Tết to');
    await user.click(form.getByRole('button', { name: 'Lưu' }));

    expect(await screen.findByText('Đã lưu mục tiêu')).toBeTruthy();
    expect(server.writes).toEqual([
      { call: `PATCH /goals/${id(901)}`, body: { name: 'Tết to' } },
    ]);
  });

  it('closes without a request when nothing changed', async () => {
    const { server, user } = open({ path: `/goals/${id(901)}` });
    await user.click(await button('Sửa mục tiêu'));
    const form = await dialog('Sửa mục tiêu');

    await user.click(form.getByRole('button', { name: 'Lưu' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(server.writes).toEqual([]);
  });

  it.each([
    ['turning it off keeps what was set', true],
    ['changing the amount sends all of it', false],
  ])('edits auto-contribution: %s', async (_case, off) => {
    const { server, user } = open({ path: `/goals/${id(901)}` });
    await user.click(await button('Sửa mục tiêu'));
    const form = await dialog('Sửa mục tiêu');

    if (off) {
      await user.click(form.getByRole('switch', { name: 'Tự góp' }));
    } else {
      await user.clear(form.getByLabelText('Mỗi tháng'));
      await user.type(form.getByLabelText('Mỗi tháng'), '2tr');
    }
    await user.click(form.getByRole('button', { name: 'Lưu' }));

    await screen.findByText('Đã lưu mục tiêu');
    expect(server.writes[0]!.body).toEqual({
      auto: {
        enabled: !off,
        amount: off ? '1500000' : '2000000',
        day: 5,
        walletId: id(1),
      },
    });
  });
});

describe('the emergency fund (AC-2)', () => {
  it('sets the fund up from the empty screen', async () => {
    const { server, user } = open({ view: viewOf(null, []) });
    await user.click(await button('Tạo quỹ khẩn cấp'));
    const form = await dialog('Tạo quỹ khẩn cấp');

    expect(form.queryByLabelText('Tên')).toBeNull();
    await pick(user, form, 'Số tháng chi tiêu', '3 tháng');
    await pick(user, form, 'Giữ tiền ở', 'Vietcombank');
    await user.click(form.getByRole('switch', { name: 'Tự góp' }));
    await user.type(form.getByLabelText('Mỗi tháng'), '1tr5');
    await pick(user, form, 'Ngày', 'Ngày 10');
    await pick(user, form, 'Lấy từ ví', 'Tiền mặt');
    server.after = viewOf(fund({ months: 3, runwayTenths: 12 }), []);
    await user.click(form.getByRole('button', { name: 'Lưu' }));

    expect(
      await screen.findByRole('link', {
        name: 'Quỹ khẩn cấp · đủ sống 1,2 / 3 tháng',
      }),
    ).toBeTruthy();
    expect(server.writes[0]!.body).toEqual({
      kind: 'emergency',
      months: 3,
      walletId: id(1),
      auto: { enabled: true, amount: '1500000', day: 10, walletId: id(2) },
    });
  });

  it('changes the months from the fund card', async () => {
    const { server, user } = open();
    await user.click(await button('Sửa mục tiêu'));
    const form = await dialog('Sửa quỹ khẩn cấp');

    await pick(user, form, 'Số tháng chi tiêu', '9 tháng');
    await user.click(form.getByRole('button', { name: 'Lưu' }));

    await screen.findByText('Đã lưu mục tiêu');
    expect(server.writes).toEqual([
      { call: `PATCH /goals/${id(900)}`, body: { months: 9 } },
    ]);
  });
});

describe('what is refused (AC-3)', () => {
  it('names each wrong field and sends nothing', async () => {
    const { server, user } = open();
    await user.click(await button('Tạo mục tiêu'));
    const form = await dialog('Tạo mục tiêu');

    await pick(user, form, 'Tháng hạn', 'Tháng 1');
    await pick(user, form, 'Năm hạn', '2026');
    await user.type(form.getByLabelText('Tên ví mới'), 'a,b');
    await user.type(form.getByLabelText('Số đã có'), 'nhiều');
    await user.click(form.getByRole('switch', { name: 'Tự góp' }));
    await user.click(form.getByRole('button', { name: 'Lưu' }));

    for (const message of [
      'Nhập tên mục tiêu, tối đa 100 ký tự.',
      'Nhập số tiền mục tiêu lớn hơn 0.',
      'Hạn không được trước tháng này.',
      'Nhập tên ví, không có dấu phẩy.',
      'Số đã có không hợp lệ.',
      'Nhập số tiền tự góp lớn hơn 0.',
    ]) {
      expect(form.getByText(message)).toBeTruthy();
    }
    expect(server.writes).toEqual([]);
  });

  it.each([
    [
      'a refused field',
      400,
      {
        code: 'VALIDATION_FAILED',
        message: 'no',
        details: [{ path: ['auto', 'walletId'], message: 'no' }],
      },
      'Chọn ví để lấy tiền, khác ví giữ tiền.',
    ],
    [
      'a taken wallet',
      409,
      { code: 'CONFLICT', message: 'no' },
      'Ví này đã dùng cho mục tiêu khác, hoặc quỹ đã có.',
    ],
    [
      'a member who was the owner',
      403,
      { code: 'FORBIDDEN', message: 'no' },
      'Bạn không có quyền thực hiện thao tác này.',
    ],
  ])(
    'shows %s and keeps what was typed',
    async (_case, status, body, words) => {
      const { server, user } = open({ path: `/goals/${id(901)}` });
      await user.click(await button('Sửa mục tiêu'));
      const form = await dialog('Sửa mục tiêu');
      await user.clear(form.getByLabelText('Mỗi tháng'));
      await user.type(form.getByLabelText('Mỗi tháng'), '2tr');
      server.refusal = json(body, status);

      await user.click(form.getByRole('button', { name: 'Lưu' }));

      expect(await form.findByText(words)).toBeTruthy();
      expect(form.getByLabelText<HTMLInputElement>('Mỗi tháng').value).toBe(
        '2tr',
      );
    },
  );
});

describe('one-click changes (AC-4)', () => {
  it('turns auto-contribution off from a card', async () => {
    const { server, user } = open();

    await user.click(
      await screen.findByRole('switch', { name: 'Tự góp cho Tết 2027' }),
    );

    expect(await screen.findByText('Đã tắt tự góp')).toBeTruthy();
    expect(server.writes).toEqual([
      {
        call: `PATCH /goals/${id(901)}`,
        body: {
          auto: {
            enabled: false,
            amount: '1500000',
            day: 5,
            walletId: id(1),
          },
        },
      },
    ]);
  });

  it('gives the switch of a card 44px to touch below 1024px', async () => {
    open();

    const toggle = await screen.findByRole('switch', {
      name: 'Tự góp cho Tết 2027',
    });

    expect(toggle.className.split(' ')).toEqual(
      expect.arrayContaining([
        'max-lg:after:absolute',
        'max-lg:after:-inset-x-1',
        'max-lg:after:-inset-y-3',
      ]),
    );
  });

  it('opens the form when nothing is set yet', async () => {
    const { server, user } = open({
      view: viewOf(null, [sinking(1, { auto: null, monthsLate: null })]),
    });

    await user.click(
      await screen.findByRole('switch', { name: 'Tự góp cho Tết 2027' }),
    );

    const form = await dialog('Sửa mục tiêu');
    expect(
      form.getByRole('switch', { name: 'Tự góp' }).getAttribute('aria-checked'),
    ).toBe('true');
    expect(form.getByLabelText<HTMLInputElement>('Mỗi tháng').value).toBe(
      '3.250.000',
    );
    expect(server.writes).toEqual([]);
  });

  it.each([
    [
      'Tăng tự góp',
      'Đã tăng tự góp',
      {
        auto: { enabled: true, amount: '3250000', day: 5, walletId: id(1) },
      },
    ],
    ['Lùi hạn', 'Đã lùi hạn', { deadline: '2027-04' }],
  ])('acts on the suggestion: %s', async (name, notice, body) => {
    const { server, user } = open();

    await user.click(await button(name));

    expect(await screen.findByText(notice)).toBeTruthy();
    expect(server.writes).toEqual([{ call: `PATCH /goals/${id(901)}`, body }]);
  });

  it('offers no later deadline without auto-contribution', async () => {
    open({
      view: viewOf(null, [
        sinking(1, { auto: null, monthsLate: null, projectedMonth: null }),
      ]),
    });

    expect(await button('Tăng tự góp')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Lùi hạn' })).toBeNull();
  });

  it('gives a member no control to write with', async () => {
    const { server } = open({ role: 'member' });
    const toggle = await screen.findByRole<HTMLButtonElement>('switch', {
      name: 'Tự góp cho Tết 2027',
    });

    expect(toggle.disabled).toBe(true);
    for (const name of [
      'Tạo mục tiêu',
      'Góp thêm',
      'Sửa mục tiêu',
      'Tăng tự góp',
      'Lùi hạn',
    ]) {
      expect(screen.queryByRole('button', { name })).toBeNull();
    }
    expect(server.writes).toEqual([]);
  });

  it('gives a member no control on a goal either', async () => {
    open({ role: 'member', path: `/goals/${id(901)}` });
    await screen.findByRole('img', { name: 'Đạt 56%' });

    for (const name of ['Góp thêm', 'Rút ra', 'Sửa mục tiêu']) {
      expect(screen.queryByRole('button', { name })).toBeNull();
    }
  });
});

describe('adding and withdrawing (AC-5)', () => {
  it('adds from the auto wallet by default', async () => {
    const { server, user } = open({ path: `/goals/${id(901)}` });
    await user.click(await button('Góp thêm'));
    const form = await dialog('Góp thêm vào Tết 2027');

    expect(await optionsOf(user, form, 'Từ ví')).not.toContain('Thẻ tín dụng');
    // The goal's own wallet is the other side, and is not a choice.
    expect(field(form, 'Về ví').disabled).toBe(true);
    await user.type(form.getByLabelText('Số tiền'), '1tr');
    await user.click(form.getByRole('button', { name: 'Góp' }));

    expect(await screen.findByText('Đã góp 1.000.000 ₫')).toBeTruthy();
    expect(server.writes).toEqual([
      {
        call: `POST /goals/${id(901)}/contributions`,
        body: { direction: 'in', amount: '1000000', walletId: id(1) },
      },
    ]);
  });

  it('refuses to withdraw more than is saved, without a request', async () => {
    const { server, user } = open({ path: `/goals/${id(901)}` });
    await user.click(await button('Rút ra'));
    const form = await dialog('Rút ra từ Tết 2027');
    // Money may go to a card.
    expect(await optionsOf(user, form, 'Về ví')).toContain('Thẻ tín dụng');

    await user.type(form.getByLabelText('Số tiền'), '8500001');
    await user.click(form.getByRole('button', { name: 'Rút' }));

    expect(form.getByText('Chỉ rút được tối đa 8.500.000 ₫.')).toBeTruthy();
    expect(server.writes).toEqual([]);

    await user.clear(form.getByLabelText('Số tiền'));
    await user.type(form.getByLabelText('Số tiền'), '8500000');
    await user.click(form.getByRole('button', { name: 'Rút' }));
    expect(await screen.findByText('Đã rút 8.500.000 ₫')).toBeTruthy();
  });

  it('cannot withdraw from an empty goal', async () => {
    const { user } = open({
      view: viewOf(null, [sinking(1, { saved: 0n, percent: 0 })]),
      path: `/goals/${id(901)}`,
    });
    await user.click(await button('Rút ra'));
    const form = await dialog('Rút ra từ Tết 2027');

    expect(form.getByText('Mục tiêu chưa có tiền để rút.')).toBeTruthy();
    expect(
      form.getByRole<HTMLButtonElement>('button', { name: 'Rút' }).disabled,
    ).toBe(true);
  });
});

describe('the segment and the hint of the forms (ADR-052)', () => {
  it('turns from adding to withdrawing, and keeps the amount', async () => {
    const { server, user } = open({ path: `/goals/${id(901)}` });
    await user.click(await button('Góp thêm'));
    let form = await dialog('Góp thêm vào Tết 2027');
    await user.type(form.getByLabelText('Số tiền'), '9tr');

    await user.click(form.getByRole('radio', { name: 'Rút ra' }));
    form = await dialog('Rút ra từ Tết 2027');
    await user.click(form.getByRole('button', { name: 'Rút' }));
    expect(form.getByText('Chỉ rút được tối đa 8.500.000 ₫.')).toBeTruthy();
    expect(server.writes).toEqual([]);

    // What one direction was told does not stand for the other.
    await user.click(form.getByRole('radio', { name: 'Góp thêm' }));
    form = await dialog('Góp thêm vào Tết 2027');
    expect(form.queryByText('Chỉ rút được tối đa 8.500.000 ₫.')).toBeNull();
    await user.click(form.getByRole('button', { name: 'Góp' }));
    await waitFor(() => expect(server.writes).toHaveLength(1));
    expect(server.writes[0]!.body).toEqual({
      direction: 'in',
      amount: '9000000',
      walletId: id(1),
    });
  });

  it('shows the default wallet of a direction after each turn', async () => {
    const { user } = open({ path: `/goals/${id(901)}` });
    await user.click(await button('Góp thêm'));
    let form = await dialog('Góp thêm vào Tết 2027');
    await pick(user, form, 'Từ ví', 'Tiền mặt');

    await user.click(form.getByRole('radio', { name: 'Rút ra' }));
    form = await dialog('Rút ra từ Tết 2027');
    expect(field(form, 'Về ví').textContent).toContain('Vietcombank');
    await pick(user, form, 'Về ví', 'Thẻ tín dụng');

    await user.click(form.getByRole('radio', { name: 'Góp thêm' }));
    form = await dialog('Góp thêm vào Tết 2027');
    expect(field(form, 'Từ ví').textContent).toContain('Vietcombank');
  });

  it('says that an auto amount is enough only once it is', async () => {
    const { user } = open({ path: `/goals/${id(901)}` });
    await user.click(await button('Sửa mục tiêu'));
    const form = await dialog('Sửa mục tiêu');
    // 6.500.000 ₫ are left over two months: 3.250.000 ₫ each.
    expect(form.queryByText(/Đủ để kịp hạn/)).toBeNull();
    await user.clear(form.getByLabelText('Mỗi tháng'));
    await user.type(form.getByLabelText('Mỗi tháng'), '4tr');
    expect(form.getByText('Đủ để kịp hạn 01/2027')).toBeTruthy();
  });

  it('gives the focus back when a removal is called off', async () => {
    const { user } = open({ path: `/goals/${id(901)}` });
    await user.click(await button('Sửa mục tiêu'));
    const form = await dialog('Sửa mục tiêu');
    const remove = form.getByRole('button', { name: 'Xóa mục tiêu' });
    await user.click(remove);
    await user.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', {
        name: 'Hủy',
      }),
    );
    await waitFor(() => expect(document.activeElement).toBe(remove));
  });
});

describe('deleting a goal (AC-6)', () => {
  it('asks first, then leaves the goal that is gone', async () => {
    const { server, router, user } = open({ path: `/goals/${id(901)}` });
    await user.click(await button('Sửa mục tiêu'));
    const form = await dialog('Sửa mục tiêu');

    await user.click(form.getByRole('button', { name: 'Xóa mục tiêu' }));
    let confirm = within(
      await screen.findByRole('alertdialog', {
        name: 'Xóa mục tiêu “Tết 2027”?',
      }),
    );
    expect(
      confirm.getByText('Ví và các giao dịch đã ghi vẫn giữ nguyên.'),
    ).toBeTruthy();
    await user.click(confirm.getByRole('button', { name: 'Hủy' }));
    expect(server.writes).toEqual([]);

    await user.click(form.getByRole('button', { name: 'Xóa mục tiêu' }));
    confirm = within(await screen.findByRole('alertdialog'));
    server.after = viewOf(fund(), []);
    await user.click(confirm.getByRole('button', { name: 'Xóa mục tiêu' }));

    expect(await screen.findByText('Đã xóa mục tiêu')).toBeTruthy();
    await waitFor(() => expect(router.state.location.pathname).toBe('/goals'));
    expect(
      await screen.findByText('Chưa có mục tiêu nào có hạn.'),
    ).toBeTruthy();
    expect(server.writes.map(({ call }) => call)).toEqual([
      `DELETE /goals/${id(901)}`,
    ]);
  });

  it('adds a goal from the phone header', async () => {
    const { user } = open({ phone: true });

    await user.click(await button('Tạo mục tiêu'));

    expect(await dialog('Tạo mục tiêu')).toBeTruthy();
  });
});

/** A write that answers when the test says so. */
function held() {
  let release: (response: Response) => void = () => {};
  const answer = () =>
    new Promise<Response>((resolve) => {
      release = resolve;
    });
  return { answer, release: (response: Response) => release(response) };
}

const refusedField = (...path: string[]) =>
  json(
    {
      code: 'VALIDATION_FAILED',
      message: 'no',
      details: [{ path, message: 'no' }],
    },
    400,
  );

describe('what the forms and actions leave to the screen (3c R1)', () => {
  it('shows the maximum of the goals read after a refused withdrawal (R1-1)', async () => {
    const { server, user } = open({ path: `/goals/${id(901)}` });
    await user.click(await button('Rút ra'));
    const form = await dialog('Rút ra từ Tết 2027');
    await user.type(form.getByLabelText('Số tiền'), '3tr');
    // Someone else has withdrawn in the meantime.
    server.view = viewOf(null, [sinking(1, { saved: 2_000_000n })]);
    server.refusal = refusedField('amount');

    await user.click(form.getByRole('button', { name: 'Rút' }));

    expect(
      await form.findByText('Chỉ rút được tối đa 2.000.000 ₫.'),
    ).toBeTruthy();
    expect(form.queryByText('Chỉ rút được tối đa 8.500.000 ₫.')).toBeNull();
  });

  it('keeps the sheet open until its write answers (R1-2)', async () => {
    const write = held();
    const { server, user } = open({ path: `/goals/${id(901)}` });
    await user.click(await button('Góp thêm'));
    const form = await dialog('Góp thêm vào Tết 2027');
    await user.type(form.getByLabelText('Số tiền'), '1tr');
    server.hold = write.answer;
    await user.click(form.getByRole('button', { name: 'Góp' }));
    await waitFor(() => expect(server.writes).toHaveLength(1));

    await user.keyboard('{Escape}');
    expect(
      screen.queryByRole('dialog', { name: 'Góp thêm vào Tết 2027' }),
    ).not.toBeNull();

    write.release(json({ code: 'CONFLICT', message: 'no' }, 409));
    expect(
      await form.findByText(
        'Ví này đã dùng cho mục tiêu khác, hoặc quỹ đã có.',
      ),
    ).toBeTruthy();
  });

  it('does not send a retry while another goal write is on its way (R1-3)', async () => {
    const write = held();
    const { server, user } = open();
    server.refusal = json({ code: 'INTERNAL', message: 'no' }, 500);
    const toggle = await screen.findByRole('switch', {
      name: 'Tự góp cho Tết 2027',
    });
    await user.click(toggle);
    const retry = await screen.findByRole('button', { name: 'Thử lại' });
    server.hold = write.answer;
    await user.click(toggle);
    await waitFor(() => expect(server.writes).toHaveLength(2));

    await user.click(retry);

    expect(server.writes).toHaveLength(2);
    write.release(json(z.encode(goalsViewSchema, server.view)));
  });

  it('sends one delete however often it is confirmed (R1-4)', async () => {
    const write = held();
    const { server, user } = open({ path: `/goals/${id(901)}` });
    await user.click(await button('Sửa mục tiêu'));
    const form = await dialog('Sửa mục tiêu');
    await user.click(form.getByRole('button', { name: 'Xóa mục tiêu' }));
    server.hold = write.answer;
    await user.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', {
        name: 'Xóa mục tiêu',
      }),
    );
    await waitFor(() => expect(server.writes).toHaveLength(1));

    expect(
      form.getByRole<HTMLButtonElement>('button', { name: 'Xóa mục tiêu' })
        .disabled,
    ).toBe(true);
    expect(server.writes).toHaveLength(1);
    write.release(new Response(null, { status: 204 }));
  });

  it('says in the form that the wallets cannot be read, and reads again', async () => {
    const options = { walletsFail: true };
    const { user } = open(options);

    await user.click(await button('Tạo mục tiêu'));
    const form = await dialog('Tạo mục tiêu');
    expect((await form.findByRole('alert')).textContent).toBe(
      'Không tải được danh sách ví. Vui lòng thử lại.',
    );
    expect(form.queryByLabelText('Tên')).toBeNull();

    options.walletsFail = false;
    await user.click(form.getByRole('button', { name: 'Thử lại' }));

    expect(await form.findByLabelText('Tên')).toBeTruthy();
  });

  it('clears only the auto errors with the auto switch (R1-5)', async () => {
    const { user } = open();
    await user.click(await button('Tạo mục tiêu'));
    const form = await dialog('Tạo mục tiêu');
    await user.click(form.getByRole('switch', { name: 'Tự góp' }));
    await user.click(form.getByRole('button', { name: 'Lưu' }));
    expect(form.getByText('Nhập tên mục tiêu, tối đa 100 ký tự.')).toBeTruthy();
    expect(form.getByText('Nhập số tiền tự góp lớn hơn 0.')).toBeTruthy();

    await user.click(form.getByRole('switch', { name: 'Tự góp' }));

    expect(form.getByText('Nhập tên mục tiêu, tối đa 100 ký tự.')).toBeTruthy();
    expect(form.queryByText('Nhập số tiền tự góp lớn hơn 0.')).toBeNull();
  });

  it('clears the months error when the months change (R1-5)', async () => {
    const { server, user } = open();
    await user.click(await button('Sửa mục tiêu'));
    const form = await dialog('Sửa quỹ khẩn cấp');
    await pick(user, form, 'Số tháng chi tiêu', '9 tháng');
    server.refusal = refusedField('months');
    await user.click(form.getByRole('button', { name: 'Lưu' }));
    expect(await form.findByText('Chọn từ 1 đến 12 tháng.')).toBeTruthy();

    await pick(user, form, 'Số tháng chi tiêu', '8 tháng');

    expect(form.queryByText('Chọn từ 1 đến 12 tháng.')).toBeNull();
  });
});
