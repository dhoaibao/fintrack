import type { WalletWire } from '@fintrack/shared';
import { QueryClient } from '@tanstack/react-query';
import { createMemoryHistory } from '@tanstack/react-router';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../app.js';
import { getCurrentYearMonth } from '../lib/date.js';
import {
  INSIGHTS,
  json,
  overviewFetch,
  phoneMedia,
  WS_ID,
  type Answers,
} from '../overview/test-data.js';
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

const walletId = (n: number) => `33333333-3333-4333-8333-33333333333${n}`;

const wallet = (n: number, fields: Partial<WalletWire>): WalletWire => ({
  id: walletId(n),
  type: 'bank',
  name: `Ví ${n}`,
  openingBalance: '0',
  creditLimit: null,
  balance: '0',
  color: null,
  last4: null,
  includeInNetWorth: true,
  archivedAt: null,
  ...fields,
});

const MINE = (): WalletWire[] => [
  wallet(1, { type: 'cash', name: 'Tiền mặt', balance: '3180000' }),
  wallet(2, { name: 'Techcombank', balance: '182400000', last4: '2048' }),
  wallet(3, {
    type: 'savings',
    name: 'Vietcombank',
    balance: '56820000',
    last4: '0931',
    color: 'orange',
  }),
  wallet(4, {
    type: 'ewallet',
    name: 'Giữ hộ',
    balance: '500000',
    includeInNetWorth: false,
  }),
  wallet(5, {
    type: 'credit',
    name: 'Thẻ tín dụng',
    creditLimit: '20000000',
    balance: '-1000000',
  }),
];

/** The wallet API over a list that its writes change. */
function walletServer(start: WalletWire[] = MINE(), answers: Answers = {}) {
  let wallets = start;
  const base = `/api/workspaces/${WS_ID}/wallets`;
  const rest = overviewFetch(answers);
  const writes: { call: string; body: unknown }[] = [];
  const refused = new Set<string>();
  const archive = {
    preview: { refusal: null as string | null, rules: 1, goals: 2 },
    /** The paths that the next posts of an archive are refused with. */
    conflicts: [] as string[],
  };
  const fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    if (!url.startsWith(base)) return rest(input);
    const [, named, action] =
      /^\/([^/]+)\/(archive|restore)$/.exec(url.slice(base.length)) ?? [];
    if (action) {
      if (method === 'GET') return json(archive.preview);
      writes.push({
        call: `${method} /${named}/${action}`,
        body: init?.body ? JSON.parse(String(init.body)) : null,
      });
      const conflict = archive.conflicts.shift();
      if (conflict) {
        return json(
          {
            code: 'CONFLICT',
            message: 'refused',
            details: [{ path: [conflict], message: 'refused' }],
          },
          409,
        );
      }
      wallets = wallets.map((each) =>
        each.id === named
          ? {
              ...each,
              archivedAt:
                action === 'archive' ? '2026-12-04T03:00:00.000Z' : null,
            }
          : each,
      );
      const saved = wallets.find((each) => each.id === named)!;
      return action === 'restore'
        ? json(saved)
        : json({ wallet: saved, rules: 1, goals: 2 });
    }
    if (method === 'GET') return json({ wallets });
    const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
    const call = `${method} ${url.slice(base.length) || '/'}`;
    writes.push({ call, body });
    if (refused.has(method)) {
      return json({ code: 'INTERNAL', message: 'Lỗi máy chủ.' }, 500);
    }
    if (method === 'POST') {
      const created = wallet(9, {
        ...(body as Partial<WalletWire>),
        balance: body.openingBalance as string,
      });
      wallets = [...wallets, created];
      return json(created, 201);
    }
    if (method === 'PUT') {
      const ids = body.ids as string[];
      wallets = ids.map((id) => wallets.find((each) => each.id === id)!);
      return json({ wallets });
    }
    const id = url.slice(base.length + 1);
    wallets = wallets.map((each) =>
      each.id === id ? { ...each, ...(body as Partial<WalletWire>) } : each,
    );
    return json(wallets.find((each) => each.id === id));
  });
  return {
    fetch,
    writes,
    refused,
    archive,
    /** Adds a wallet as another member would, behind the screen's back. */
    join: (added: WalletWire) => (wallets = [...wallets, added]),
  };
}

let server: ReturnType<typeof walletServer>;

const ROW = 80;

// jsdom lays nothing out, and the keyboard sensor needs places to move between.
function layOutTheList() {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(
    function (this: Element) {
      const entry = this.closest('ul > li');
      const index = entry
        ? Array.from(entry.parentElement!.children).indexOf(entry)
        : 0;
      return new DOMRect(0, index * ROW, 600, ROW - 4);
    },
  );
}

beforeEach(() => {
  server = walletServer();
  vi.stubGlobal('fetch', server.fetch);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function open(path = '/wallets') {
  const router = createAppRouter(
    createMemoryHistory({ initialEntries: [path] }),
  );
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(<App router={router} queryClient={queryClient} />);
  return { router, user: userEvent.setup() };
}

// By label, as an open form hides the page behind it.
const list = () => screen.getByRole('list', { name: 'Đang dùng' });
const rows = () =>
  within(list())
    .getAllByRole('listitem')
    .map((entry) => entry.textContent);
const loaded = () => screen.findByRole('list', { name: 'Đang dùng' });
const figure = (name: string) => screen.getByRole('region', { name });
const dialog = (name: string) => screen.findByRole('dialog', { name });

async function openAdd(user: ReturnType<typeof userEvent.setup>) {
  await loaded();
  await user.click(screen.getByRole('button', { name: 'Thêm ví' }));
  return within(await dialog('Thêm ví'));
}

async function openEdit(
  user: ReturnType<typeof userEvent.setup>,
  name: string,
) {
  await loaded();
  await user.click(screen.getByRole('button', { name: `Sửa ví ${name}` }));
  return within(await dialog('Sửa ví'));
}

const checked = (group: HTMLElement) =>
  within(group)
    .getAllByRole('radio')
    .find((radio) => radio.getAttribute('aria-checked') === 'true')!;

describe('S10, the wallets', () => {
  it('sums the counted wallets and lists every one in its order', async () => {
    open();
    await loaded();

    expect(screen.getByText('5 ví đang dùng')).toBeTruthy();
    expect(figure('Tổng tài sản · 4 ví').textContent).toContain('241.400.000');
    const daily = figure('Tiền dùng hằng ngày').textContent;
    expect(daily).toContain('184.580.000');
    expect(daily).toContain('Ngân hàng, tiền mặt, thẻ tín dụng');
    expect(figure('Tiết kiệm').textContent).toContain('56.820.000');

    const [cash, bank, savings, held] = rows();
    expect(cash).toContain('Tiền mặt · Không có số thẻ');
    expect(bank).toContain('•••• 2048');
    expect(savings).toContain('Tiết kiệm · •••• 0931');
    expect(held).toContain('Không tính vào tổng tài sản');
    expect(screen.getByText('Kéo để đổi thứ tự hiển thị')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Chuyển ví' })).toHaveProperty(
      'disabled',
      false,
    );
  });

  it('says that it reads, and offers to read again after a failure', async () => {
    let fail = true;
    const rest = overviewFetch();
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        if (String(input).endsWith('/wallets') && fail) {
          return json({ code: 'INTERNAL', message: 'Lỗi máy chủ.' }, 500);
        }
        return String(input).endsWith('/wallets')
          ? server.fetch(input, init)
          : rest(input);
      }),
    );
    const { user } = open();

    expect(
      await screen.findByRole('status', { name: 'Đang tải ví' }),
    ).toBeTruthy();
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Không thể tải danh sách ví.',
    );
    fail = false;
    await user.click(screen.getByRole('button', { name: 'Thử lại' }));

    expect(await loaded()).toBeTruthy();
  });

  it('shows the total alone on a phone, where a row opens its wallet', async () => {
    vi.stubGlobal('matchMedia', phoneMedia());
    const { user, router } = open();
    await loaded();

    expect(figure('Tổng tài sản · 4 ví')).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Tiết kiệm' })).toBeNull();
    await user.click(
      screen.getByRole('button', { name: /^Sửa ví Techcombank/ }),
    );
    await user.click(
      within(await dialog('Sửa ví')).getByRole('button', { name: 'Hủy' }),
    );
    await user.click(screen.getByRole('button', { name: 'Quay lại' }));

    // Nothing to go back to: "Tài khoản", the phone's way here (ADR-084).
    await waitFor(() =>
      expect(router.state.location.pathname).toBe('/account'),
    );
  });

  it('goes back to where it was opened from on a phone', async () => {
    vi.stubGlobal('matchMedia', phoneMedia());
    const { user, router } = open();
    await loaded();
    await act(() => router.navigate({ to: '/account' }));
    await act(() => router.navigate({ to: '/wallets' }));
    await loaded();

    await user.click(screen.getByRole('button', { name: 'Quay lại' }));

    await waitFor(() =>
      expect(router.state.location.pathname).toBe('/account'),
    );
    expect(router.history.canGoBack()).toBe(true);
  });
});

describe('what moved, on S10', () => {
  /** Figures of the month that the workspace is in, over these wallets. */
  function moved() {
    const month = getCurrentYearMonth('Asia/Ho_Chi_Minh');
    server = walletServer(MINE(), {
      insights: {
        ...INSIGHTS,
        month,
        changes: {
          total: { day: `${month}-05`, previous: 200n, amount: 5n },
          wallets: [
            { walletId: walletId(1), amount: -782_000n },
            { walletId: walletId(2), amount: 12_400_000n },
            { walletId: walletId(3), amount: 0n },
          ],
        },
      },
    });
    vi.stubGlobal('fetch', server.fetch);
    return `so với 05/${month.slice(5)}`;
  }

  it('shows the change of the total and a column for each wallet', async () => {
    const since = moved();
    open();
    await loaded();

    const total = await screen.findByTestId('total-change');
    expect(total.textContent).toMatch(new RegExp(`^2,5%\\+5\\s₫ ${since}$`));
    expect(screen.getByText('Thay đổi')).toBeTruthy();
    // Under the balance below 1024px, and in the column from there.
    const gain = screen.getAllByText('+12,4 tr tháng này');
    expect(gain).toHaveLength(2);
    expect(gain[0]!.className.split(' ')).toContain('text-success');
    expect(gain[0]!.className.split(' ')).toContain('lg:hidden');
    expect(
      screen.getAllByText('−782k tháng này')[0]!.className.split(' '),
    ).toContain('text-text-2');
    expect(
      screen.getAllByText(/^0\s₫ tháng này$/)[0]!.className.split(' '),
    ).toContain('text-text-muted');
    // A wallet without a figure says nothing.
    expect(rows()[3]).not.toContain('tháng này');
  });

  it('leaves the amount of the total out on a phone', async () => {
    const since = moved();
    vi.stubGlobal('matchMedia', phoneMedia());
    open();
    await loaded();

    expect((await screen.findByTestId('total-change')).textContent).toBe(
      `2,5%${since}`,
    );
    const fallen = screen.getByText('−782k tháng này');
    expect(fallen.className.split(' ')).toContain('text-text-muted');
  });

  it('shows nothing that was read for another month', async () => {
    open();
    await loaded();

    expect(screen.queryByTestId('total-change')).toBeNull();
    expect(screen.queryByText(/tháng này$/)).toBeNull();
  });
});

describe('the wallet form', () => {
  it('offers four types, no digits for cash, and the color of the type', async () => {
    const { user } = open();
    const form = await openAdd(user);
    const types = form.getByRole('radiogroup', { name: 'Loại ví' });
    const colors = form.getByRole('radiogroup', { name: 'Màu thẻ' });

    expect(
      within(types)
        .getAllByRole('radio')
        .map((radio) => radio.textContent),
    ).toEqual(['Ngân hàng', 'Ví điện tử', 'Tiền mặt', 'Tiết kiệm']);
    expect(checked(colors).getAttribute('aria-label')).toBe('Chàm');
    await user.click(within(types).getByRole('radio', { name: 'Tiền mặt' }));
    expect(form.queryByLabelText('4 số cuối')).toBeNull();
    expect(checked(colors).getAttribute('aria-label')).toBe('Xanh ngọc');
    await user.click(within(types).getByRole('radio', { name: 'Tiết kiệm' }));
    expect(checked(colors).getAttribute('aria-label')).toBe('Xanh trời');

    await user.type(form.getByLabelText('Tên ví'), 'Sổ ACB');
    await user.type(form.getByLabelText('4 số cuối'), '7788');
    await user.type(form.getByLabelText('Số dư ban đầu'), '2000000');
    await user.click(form.getByRole('button', { name: 'Thêm ví' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(server.writes).toEqual([
      {
        call: 'POST /',
        body: {
          type: 'savings',
          name: 'Sổ ACB',
          openingBalance: '2000000',
          last4: '7788',
          includeInNetWorth: true,
        },
      },
    ]);
    expect(rows().at(-1)).toContain('Sổ ACB');
    await waitFor(() =>
      expect(figure('Tiết kiệm').textContent).toContain('58.820.000'),
    );
  });

  it('says what is wrong with a name and digits, and writes nothing', async () => {
    const { user } = open();
    const form = await openAdd(user);

    await user.click(form.getByRole('button', { name: 'Thêm ví' }));
    expect(form.getByText('Nhập tên ví.')).toBeTruthy();
    await user.type(form.getByLabelText('Tên ví'), 'a,b');
    await user.type(form.getByLabelText('4 số cuối'), '12');
    await user.click(form.getByRole('button', { name: 'Thêm ví' }));

    expect(form.getByText('Tên ví không được có dấu phẩy.')).toBeTruthy();
    expect(form.getByText('Nhập đúng 4 chữ số, hoặc để trống.')).toBeTruthy();
    expect(server.writes).toEqual([]);
  });

  it('sends only what an edit changed', async () => {
    const { user } = open();
    const form = await openEdit(user, 'Techcombank');

    expect(form.queryByLabelText('Số dư ban đầu')).toBeNull();
    await user.click(form.getByRole('radio', { name: 'Cam' }));
    await user.click(
      form.getByRole('switch', { name: 'Tính vào tổng tài sản' }),
    );
    await user.click(form.getByRole('button', { name: 'Lưu' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(server.writes).toEqual([
      {
        call: `PATCH /${walletId(2)}`,
        body: { color: 'orange', includeInNetWorth: false },
      },
    ]);
    await waitFor(() =>
      expect(figure('Tổng tài sản · 3 ví').textContent).toContain('59.000.000'),
    );
  });

  it('writes nothing when nothing changed, and gives the focus back', async () => {
    const { user } = open();
    const form = await openEdit(user, 'Vietcombank');

    await user.click(form.getByRole('button', { name: 'Lưu' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(server.writes).toEqual([]);
    await waitFor(() =>
      expect(document.activeElement?.getAttribute('aria-label')).toBe(
        'Sửa ví Vietcombank',
      ),
    );
  });

  it('sets the balance of a wallet, beside what else the edit changed', async () => {
    const { user } = open();
    const form = await openEdit(user, 'Techcombank');
    const balance = form.getByRole<HTMLInputElement>('textbox', {
      name: 'Số dư hiện tại',
    });
    const preview = () =>
      screen
        .getByRole('dialog', { name: 'Sửa ví' })
        .querySelector('[data-money]')!.textContent;
    expect(balance.value).toBe('182.400.000');
    expect(
      form.getByText(
        'Đổi số dư sẽ tạo một giao dịch điều chỉnh để lịch sử vẫn khớp.',
      ),
    ).toBeTruthy();

    await user.clear(balance);
    await user.type(balance, '190000000');
    expect(preview()).toContain('190.000.000');
    await user.click(form.getByRole('radio', { name: 'Cam' }));
    await user.click(form.getByRole('button', { name: 'Lưu' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(server.writes).toEqual([
      {
        call: `PATCH /${walletId(2)}`,
        body: { color: 'orange', balance: '190000000' },
      },
    ]);
    await waitFor(() => expect(rows()[1]).toContain('190.000.000'));
  });

  it('leaves the balance of a wallet whose field is emptied', async () => {
    const { user } = open();
    const form = await openEdit(user, 'Techcombank');
    const balance = form.getByRole('textbox', { name: 'Số dư hiện tại' });

    await user.clear(balance);
    await user.click(form.getByRole('button', { name: 'Lưu' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(server.writes).toEqual([]);
  });

  it('starts empty for a balance below zero, and sends what is typed', async () => {
    server = walletServer([
      wallet(2, { name: 'Techcombank', balance: '-250000' }),
    ]);
    vi.stubGlobal('fetch', server.fetch);
    const { user } = open();
    const form = await openEdit(user, 'Techcombank');
    const balance = form.getByRole<HTMLInputElement>('textbox', {
      name: 'Số dư hiện tại',
    });
    const preview = () =>
      screen
        .getByRole('dialog', { name: 'Sửa ví' })
        .querySelector('[data-money]')!.textContent;
    expect(balance.value).toBe('');
    expect(preview()).toMatch(/250\.000/);

    await user.type(balance, '0');
    await user.click(form.getByRole('button', { name: 'Lưu' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(server.writes).toEqual([
      { call: `PATCH /${walletId(2)}`, body: { balance: '0' } },
    ]);
  });

  it('keeps the type of a credit wallet, which takes no balance', async () => {
    const { user } = open();
    const form = await openEdit(user, 'Thẻ tín dụng');

    expect(form.queryByRole('radiogroup', { name: 'Loại ví' })).toBeNull();
    const type = form.getByLabelText('Loại ví') as HTMLInputElement;
    expect([type.value, type.disabled]).toEqual(['Thẻ tín dụng', true]);
    expect(form.queryByLabelText('Số dư hiện tại')).toBeNull();
    await user.type(form.getByLabelText('4 số cuối'), '4521');
    await user.click(form.getByRole('button', { name: 'Lưu' }));

    await waitFor(() => expect(server.writes).toHaveLength(1));
    expect(server.writes[0]!.body).toEqual({ last4: '4521' });
  });

  it.each([
    ['Từ ví', 'Đến ví'],
    ['Đến ví', 'Từ ví'],
  ])('is added from "%s" and picked there', async (field, other) => {
    const { user } = open();
    await loaded();
    await user.click(screen.getByRole('button', { name: 'Chuyển ví' }));
    const transfer = within(await dialog('Thêm giao dịch'));
    const pickerOf = (label: string) =>
      transfer.getByRole('button', {
        name: new RegExp(`^${label}`),
        hidden: true,
      });
    const kept = pickerOf(other).textContent;

    await user.click(pickerOf(field));
    await user.click(await screen.findByRole('option', { name: 'Thêm ví' }));
    const form = within(await dialog('Thêm ví'));
    await user.type(form.getByLabelText('Tên ví'), 'MoMo');
    await user.click(form.getByRole('button', { name: 'Thêm ví' }));

    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Thêm ví' })).toBeNull(),
    );
    await waitFor(() => expect(pickerOf(field).textContent).toContain('MoMo'));
    expect(pickerOf(other).textContent).toBe(kept);
    await waitFor(() => expect(document.activeElement).toBe(pickerOf(field)));
  });
});

describe('the order of the wallets', () => {
  /** One tick, after which the keyboard sensor listens for the next key. */
  const tick = () => act(() => new Promise<void>((done) => setTimeout(done)));

  async function press(target: Element, code: string) {
    await act(async () => {
      fireEvent.keyDown(target, { code, key: code === 'Space' ? ' ' : code });
    });
    await tick();
  }

  async function moveUp(name: string, places: number) {
    const grip = screen.getByRole('button', { name: `Đổi vị trí ví ${name}` });
    grip.focus();
    await press(grip, 'Space');
    for (let step = 0; step < places; step += 1) await press(grip, 'ArrowUp');
    await press(grip, 'Space');
  }

  beforeEach(layOutTheList);

  it('is changed by the keyboard and sent whole', async () => {
    open();
    await loaded();

    await moveUp('Vietcombank', 2);

    await waitFor(() => expect(server.writes).toHaveLength(1));
    expect(server.writes[0]).toEqual({
      call: 'PUT /order',
      body: { ids: [3, 1, 2, 4, 5].map(walletId) },
    });
    await waitFor(() => expect(rows()[0]).toContain('Vietcombank'));
  });

  it('goes back when the write is refused, and offers it again', async () => {
    server.refused.add('PUT');
    const { user } = open();
    await loaded();

    await moveUp('Techcombank', 1);

    expect(await screen.findByText('Không đổi được thứ tự ví')).toBeTruthy();
    await waitFor(() => expect(rows()[0]).toContain('Tiền mặt'));
    server.refused.clear();
    await user.click(screen.getByRole('button', { name: 'Thử lại' }));

    await waitFor(() => expect(rows()[0]).toContain('Techcombank'));
  });

  it('retries the move in the list as it is by then', async () => {
    server.refused.add('PUT');
    const { user } = open();
    await loaded();
    await moveUp('Techcombank', 1);
    await screen.findByText('Không đổi được thứ tự ví');
    server.join(wallet(6, { name: 'MoMo' }));
    server.refused.clear();

    await user.click(screen.getByRole('button', { name: 'Thử lại' }));

    await waitFor(() => expect(server.writes).toHaveLength(2));
    expect(server.writes[1]!.body).toEqual({
      ids: [2, 1, 3, 4, 5, 6].map(walletId),
    });
  });
});

describe('the archive of a wallet', () => {
  const WITH_ARCHIVED = () => [
    ...MINE(),
    wallet(7, {
      type: 'ewallet',
      name: 'ZaloPay',
      archivedAt: '2026-10-31T18:00:00.000Z',
    }),
  ];

  const confirmation = () => screen.findByRole('alertdialog');

  async function openArchived(user: ReturnType<typeof userEvent.setup>) {
    await user.click(await screen.findByRole('button', { name: 'Đã lưu trữ' }));
    return screen.getByRole('list', { name: 'Đã lưu trữ' });
  }

  async function askFromMenu(
    user: ReturnType<typeof userEvent.setup>,
    name: string,
  ) {
    await loaded();
    await user.click(
      screen.getByRole('button', { name: `Thao tác khác với ví ${name}` }),
    );
    await user.click(
      await screen.findByRole('menuitem', { name: 'Lưu trữ ví' }),
    );
    return confirmation();
  }

  const confirmButton = (box: HTMLElement) =>
    within(box).findByRole('button', { name: 'Lưu trữ ví' });

  it('says what it changes, archives, and lists the wallet apart', async () => {
    const { user } = open();
    const box = await askFromMenu(user, 'Techcombank');

    const confirm = await confirmButton(box);
    await waitFor(() => expect(confirm).toHaveProperty('disabled', false));
    expect(box.textContent).toContain('Lưu trữ ví “Techcombank”?');
    expect(box.textContent).toContain(
      '1 lịch định kỳ dùng ví này sẽ tạm dừng cho tới khi bạn đổi ví.',
    );
    expect(box.textContent).toContain(
      '2 mục tiêu lấy tiền từ ví này sẽ tắt góp tự động.',
    );
    await user.click(confirm);

    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(server.writes).toEqual([
      { call: `POST /${walletId(2)}/archive`, body: { rules: 1, goals: 2 } },
    ]);
    const toggle = await screen.findByRole('button', { name: 'Đã lưu trữ' });
    await waitFor(() => expect(document.activeElement).toBe(toggle));
    expect(rows().join()).not.toContain('Techcombank');
    expect(screen.getByText('4 ví đang dùng · 1 ví đã lưu trữ')).toBeTruthy();
    expect(screen.getByText('Đã lưu trữ ví Techcombank')).toBeTruthy();
    const archived = within(await openArchived(user));
    expect(archived.getByRole('listitem').textContent).toContain(
      'TechcombankLưu trữ 12/2026',
    );
  });

  it('keeps the archived list closed until its heading is pressed', async () => {
    server = walletServer(WITH_ARCHIVED());
    vi.stubGlobal('fetch', server.fetch);
    const { user } = open();
    await loaded();
    const toggle = screen.getByRole('button', { name: 'Đã lưu trữ' });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('list', { name: 'Đã lưu trữ' })).toBeNull();

    await user.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByRole('list', { name: 'Đã lưu trữ' })).toBeTruthy();

    await user.click(toggle);
    expect(screen.queryByRole('list', { name: 'Đã lưu trữ' })).toBeNull();
  });

  it('says why a wallet cannot be archived, and offers only the way out', async () => {
    server.archive.preview = { refusal: 'balance', rules: 0, goals: 0 };
    const { user } = open();
    const box = await askFromMenu(user, 'Techcombank');

    expect(
      await within(box).findByText(
        'Số dư của ví đang khác 0. Đưa số dư về 0 rồi lưu trữ.',
      ),
    ).toBeTruthy();
    expect(box.textContent).toContain('Chưa lưu trữ được ví “Techcombank”');
    expect(
      within(box).queryByRole('button', { name: 'Lưu trữ ví' }),
    ).toBeNull();
    await user.click(within(box).getByRole('button', { name: 'Đóng' }));

    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(server.writes).toEqual([]);
    await waitFor(() =>
      expect(document.activeElement?.getAttribute('aria-label')).toBe(
        'Thao tác khác với ví Techcombank',
      ),
    );
  });

  it('shows new counts when they changed, and confirms those', async () => {
    server.archive.conflicts.push('counts');
    const { user } = open();
    const box = await askFromMenu(user, 'Techcombank');
    const confirm = await confirmButton(box);
    await waitFor(() => expect(confirm).toHaveProperty('disabled', false));
    server.archive.preview = { refusal: null, rules: 0, goals: 0 };

    await user.click(confirm);
    // The first post took the counts of before.
    expect(await within(box).findByText(/vừa thay đổi/)).toBeTruthy();
    await waitFor(() =>
      expect(box.textContent).not.toContain('lịch định kỳ dùng'),
    );
    const again = await confirmButton(box);
    await waitFor(() => expect(again).toHaveProperty('disabled', false));
    await user.click(again);

    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(server.writes.at(-1)!.body).toEqual({ rules: 0, goals: 0 });
  });

  it('restores an archived wallet', async () => {
    server = walletServer(WITH_ARCHIVED());
    vi.stubGlobal('fetch', server.fetch);
    const { user } = open();
    await loaded();
    const archived = await openArchived(user);
    // 01/11 on the workspace's clock.
    expect(archived.textContent).toContain('ZaloPayLưu trữ 11/2026');

    await user.click(
      within(archived).getByRole('button', { name: 'Khôi phục ví ZaloPay' }),
    );

    await waitFor(() =>
      expect(screen.queryByRole('list', { name: 'Đã lưu trữ' })).toBeNull(),
    );
    expect(server.writes[0]!.call).toBe(`POST /${walletId(7)}/restore`);
    expect(rows().join()).toContain('ZaloPay');
  });

  it('gives a member the archived list without an action', async () => {
    server = walletServer(WITH_ARCHIVED());
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        if (String(input) !== '/api/workspaces') {
          return server.fetch(input, init);
        }
        const answer = (await (await server.fetch(input)).json()) as {
          workspaces: object[];
        };
        return json({
          workspaces: [{ ...answer.workspaces[0], role: 'member' }],
        });
      }),
    );
    const { user } = open();
    await loaded();

    expect(await openArchived(user)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Khôi phục/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Thao tác khác/ })).toBeNull();
  });

  it('is offered by the form of a wallet on a phone', async () => {
    vi.stubGlobal('matchMedia', phoneMedia());
    const { user } = open();
    await loaded();
    expect(screen.queryByRole('button', { name: /^Thao tác khác/ })).toBeNull();
    await user.click(
      screen.getByRole('button', { name: 'Sửa ví Techcombank' }),
    );
    await user.click(
      within(await dialog('Sửa ví')).getByRole('button', {
        name: 'Lưu trữ ví',
      }),
    );

    const box = await confirmation();
    expect(box.textContent).toContain('Lưu trữ ví “Techcombank”?');
    await user.click(within(box).getByRole('button', { name: 'Hủy' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('keeps an archived wallet out of the pickers of a new entry', async () => {
    server = walletServer(WITH_ARCHIVED());
    vi.stubGlobal('fetch', server.fetch);
    const { user } = open();
    await loaded();
    await user.click(screen.getByRole('button', { name: 'Chuyển ví' }));
    const transfer = within(await dialog('Thêm giao dịch'));

    await user.click(transfer.getByRole('button', { name: /^Từ ví/ }));

    const offered = (await screen.findAllByRole('option')).map(
      (option) => option.textContent,
    );
    expect(offered.join('|')).toContain('Techcombank');
    expect(offered.join('|')).not.toContain('ZaloPay');
  });
});
