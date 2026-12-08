import { createMemoryHistory } from '@tanstack/react-router';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../app.js';
import { getTodayIsoDate } from '../lib/date.js';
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

const wallets = [
  { id: id(1), name: 'Vietcombank', type: 'bank' },
  { id: id(2), name: 'MoMo', type: 'ewallet' },
].map((wallet) => ({
  ...wallet,
  openingBalance: '0',
  creditLimit: null,
  balance: '0',
}));

const categories = [
  { id: id(11), name: 'Tiền nhà', kind: 'expense', icon: 'home' },
  { id: id(12), name: 'Lương', kind: 'income', icon: 'briefcase' },
].map((category) => ({ ...category, parentId: null, colorToken: 'blue' }));

function rule(n: number, changes: Record<string, unknown> = {}) {
  return {
    id: id(700 + n),
    kind: 'expense',
    amount: '7000000',
    walletId: id(1),
    categoryId: id(11),
    title: `Quy tắc ${n}`,
    note: null,
    rrule: 'FREQ=MONTHLY;BYMONTHDAY=5',
    startsOn: '2026-01-05',
    nextRunOn: '2027-02-05',
    status: 'active',
    pausedAt: null,
    pauseReason: null,
    ...changes,
  };
}

const paused = (n: number, pauseReason: string) =>
  rule(n, {
    status: 'paused',
    pauseReason,
    pausedAt: '2026-11-01T00:00:00.000Z',
  });

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status });

interface Sent {
  call: string;
  body: unknown;
}

function createServer(initial: ReturnType<typeof rule>[] = [], role = 'owner') {
  const server = {
    rules: initial,
    wallets,
    sent: [] as Sent[],
    /** An answer that replaces the usual one, once, by call. */
    answers: new Map<string, () => Response | Promise<Response>>(),
    writes: () => server.sent.filter(({ call }) => !call.startsWith('GET ')),
    fetch: async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = input.toString();
      const method = init?.method ?? 'GET';
      const body = init?.body ? JSON.parse(init.body as string) : undefined;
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
      const call = `${method} ${path}`;
      server.sent.push({ call, body });
      const replaced = server.answers.get(call);
      if (replaced) {
        server.answers.delete(call);
        return replaced();
      }
      if (call === 'GET /wallets') return json({ wallets: server.wallets });
      if (call === 'POST /wallets') {
        const created = { ...wallets[0]!, id: id(9), ...body, balance: '0' };
        server.wallets = [...server.wallets, created];
        return json(created, 201);
      }
      if (call === 'GET /categories') return json({ categories });
      if (path.startsWith('/transactions')) return json({ days: [] });
      if (call === 'GET /recurring-rules') {
        return json({ rules: server.rules });
      }
      if (call === 'POST /recurring-rules') {
        const created = rule(server.rules.length + 1, body);
        server.rules = [...server.rules, created];
        return json(created, 201);
      }
      const [, , ruleId, action] = path.split('/');
      const stored = server.rules.find((each) => each.id === ruleId);
      if (!stored) return json({ code: 'NOT_FOUND', message: 'gone' }, 404);
      if (method === 'DELETE') {
        server.rules = server.rules.filter((each) => each !== stored);
        return new Response(null, { status: 204 });
      }
      const next = {
        ...stored,
        ...(method === 'PATCH' && body),
        ...(action === 'pause' && {
          status: 'paused',
          pauseReason: 'owner',
          pausedAt: '2026-11-30T00:00:00.000Z',
        }),
        ...(action === 'resume' && {
          status: 'active',
          pauseReason: null,
          pausedAt: null,
        }),
      };
      server.rules = server.rules.map((each) =>
        each === stored ? next : each,
      );
      return json(next);
    },
  };
  return server;
}

function open(server: ReturnType<typeof createServer>) {
  vi.stubGlobal('fetch', vi.fn(server.fetch));
  const router = createAppRouter(
    createMemoryHistory({ initialEntries: ['/transactions/recurring'] }),
  );
  render(<App router={router} />);
  return router;
}

function onAPhone() {
  vi.stubGlobal('matchMedia', (query: string) => ({
    // The screens ask for 1023px, the shell for 767px (ADR-047).
    matches: query.startsWith('(max-width:'),
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
}

const list = () => screen.findByRole('list', { name: 'Lịch định kỳ' });

/** Opens a field of the form and picks one of its options. */
async function pick(
  user: ReturnType<typeof userEvent.setup>,
  form: ReturnType<typeof within>,
  field: string,
  option: string | RegExp,
) {
  await user.click(form.getByRole('button', { name: new RegExp(`^${field}`) }));
  await user.click(await screen.findByRole('option', { name: option }));
}

const fieldText = (form: ReturnType<typeof within>, field: string) =>
  form.getByRole('button', { name: new RegExp(`^${field}`) }).textContent;

async function openRule(
  user: ReturnType<typeof userEvent.setup>,
  name: string,
) {
  const row = within(await list()).getByRole('button', {
    name: new RegExp(name),
  });
  await user.click(row);
  return screen.findByRole('dialog', { name: 'Sửa lịch định kỳ' });
}

beforeEach(() => vi.clearAllMocks());
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('the recurring rule screen', () => {
  it('shows a skeleton and then the empty state with a way to add', async () => {
    const server = createServer();
    let release = () => {};
    const gate = new Promise<void>((done) => (release = done));
    server.answers.set('GET /recurring-rules', async () => {
      await gate;
      return json({ rules: [] });
    });
    open(server);

    expect(
      await screen.findByRole('status', { name: 'Đang tải lịch định kỳ' }),
    ).toBeTruthy();
    release();

    expect(await screen.findByText('Chưa có lịch định kỳ')).toBeTruthy();
    expect(
      screen.getAllByRole('button', { name: 'Thêm lịch định kỳ' }),
    ).toHaveLength(2);
    expect(screen.getByText('Cách hoạt động')).toBeTruthy();
  });

  it('offers to read again after a failed load', async () => {
    const server = createServer([rule(1)]);
    let failing = true;
    // The client may try a read again, so the refusal stays until Thử lại.
    const refuse = () => {
      if (failing) server.answers.set('GET /recurring-rules', refuse);
      return failing
        ? json({ code: 'BAD_REQUEST', message: 'no' }, 400)
        : json({ rules: server.rules });
    };
    server.answers.set('GET /recurring-rules', refuse);
    const user = userEvent.setup();
    open(server);

    expect(
      await screen.findByText(
        'Không tải được lịch định kỳ. Vui lòng thử lại.',
        undefined,
        { timeout: 8000 },
      ),
    ).toBeTruthy();
    failing = false;
    await user.click(screen.getByRole('button', { name: 'Thử lại' }));

    expect(within(await list()).getByText('Quy tắc 1')).toBeTruthy();
  }, 15_000);

  it('lists each state with its schedule, next date, and reason', async () => {
    open(
      createServer([
        rule(1),
        paused(2, 'owner'),
        paused(3, 'wallet_invalid'),
        paused(4, 'category_invalid'),
        rule(5, { status: 'ended', nextRunOn: null, title: null }),
      ]),
    );

    const rows = within(await list()).getAllByRole('listitem');
    expect(rows).toHaveLength(5);
    expect(rows[0]!.textContent).toContain(
      'Hằng tháng · ngày 5 · Tiền nhà · Vietcombank',
    );
    expect(rows[0]!.textContent).toContain('Lần tới 05/02/2027');
    expect(within(rows[1]!).getByText('Tạm dừng').className).toContain(
      'bg-surface-2',
    );
    expect(rows[1]!.textContent).not.toContain('Lần tới');
    expect(within(rows[2]!).getByText('Tạm dừng').className).toContain(
      'bg-warning-soft',
    );
    expect(rows[2]!.textContent).toContain(
      'Ví không còn dùng được. Đổi ví rồi tiếp tục.',
    );
    expect(rows[3]!.textContent).toContain(
      'Danh mục không còn phù hợp. Đổi danh mục rồi tiếp tục.',
    );
    expect(within(rows[4]!).getByText('Đã kết thúc')).toBeTruthy();
    // Without a title, the category names the row, and its line does not.
    expect(within(rows[4]!).getByText('Tiền nhà')).toBeTruthy();
    expect(rows[4]!.textContent).toContain('Hằng tháng · ngày 5 · Vietcombank');
  });

  it('asks for a monthly day when the rule starts on the 29th', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date('2026-12-29T05:00:00Z'));
    const server = createServer();
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    open(server);
    await screen.findByText('Chưa có lịch định kỳ');
    await user.click(
      screen.getAllByRole('button', { name: 'Thêm lịch định kỳ' })[0]!,
    );
    const form = within(await screen.findByRole('dialog'));
    expect(fieldText(form, 'Ngày trong tháng')).toContain('Chọn ngày');

    await user.type(form.getByLabelText('Số tiền'), '7000000');
    await pick(user, form, 'Danh mục', 'Tiền nhà');
    await user.click(form.getByRole('button', { name: 'Lưu lịch' }));

    expect(form.getByText('Chọn ngày trong tháng.')).toBeTruthy();
    expect(server.writes()).toEqual([]);
  });

  it('lets a member read only', async () => {
    const server = createServer([rule(1)], 'member');
    open(server);

    expect(within(await list()).getByText('Quy tắc 1')).toBeTruthy();
    expect(within(await list()).queryByRole('button')).toBeNull();
    expect(
      screen.queryByRole('button', { name: 'Thêm lịch định kỳ' }),
    ).toBeNull();
    expect(
      screen.getByText('Chỉ chủ sở hữu thêm, sửa hay xóa được lịch định kỳ.'),
    ).toBeTruthy();
    expect(server.writes()).toEqual([]);
  });

  it('tells a member that the owner has added nothing', async () => {
    open(createServer([], 'member'));

    expect(
      await screen.findByText('Chủ sở hữu chưa thêm lịch nào.'),
    ).toBeTruthy();
    expect(
      screen.queryByRole('button', { name: 'Thêm lịch định kỳ' }),
    ).toBeNull();
  });

  it('creates a monthly rule from the form', async () => {
    const server = createServer();
    const user = userEvent.setup();
    open(server);
    await screen.findByText('Chưa có lịch định kỳ');
    await user.click(
      screen.getAllByRole('button', { name: 'Thêm lịch định kỳ' })[0]!,
    );
    const form = within(
      await screen.findByRole('dialog', { name: 'Thêm lịch định kỳ' }),
    );

    await user.type(form.getByLabelText('Số tiền'), '7000000');
    await user.type(form.getByLabelText('Tên giao dịch'), ' Tiền nhà ');
    await pick(user, form, 'Danh mục', 'Tiền nhà');
    await pick(user, form, 'Ví', /^MoMo/);
    await pick(user, form, 'Ngày trong tháng', 'Ngày 5');
    await user.click(form.getByRole('button', { name: 'Lưu lịch' }));

    expect(await screen.findByText('Đã thêm lịch định kỳ')).toBeTruthy();
    expect(server.writes()).toEqual([
      {
        call: 'POST /recurring-rules',
        body: {
          kind: 'expense',
          amount: '7000000',
          walletId: id(2),
          categoryId: id(11),
          title: 'Tiền nhà',
          rrule: 'FREQ=MONTHLY;BYMONTHDAY=5',
          startsOn: TODAY,
        },
      },
    ]);
    expect(within(await list()).getByText('Tiền nhà')).toBeTruthy();
  });

  it('offers an archived wallet only to the rule that holds it', async () => {
    const server = createServer([rule(1, { walletId: id(2) })]);
    server.wallets = [
      wallets[0]!,
      { ...wallets[1]!, archivedAt: '2026-11-01T00:00:00.000Z' } as never,
    ];
    const user = userEvent.setup();
    open(server);
    const options = async (form: ReturnType<typeof within>) => {
      await user.click(form.getByRole('button', { name: /^Ví/ }));
      const found = (await screen.findAllByRole('option')).map(
        (option) => option.textContent,
      );
      await user.keyboard('{Escape}');
      return found.join('|');
    };

    const edit = within(await openRule(user, 'Quy tắc 1'));
    expect(fieldText(edit, 'Ví')).toContain('MoMo');
    expect(await options(edit)).toContain('MoMo');
    await user.click(edit.getByRole('button', { name: 'Hủy' }));
    await user.click(
      screen.getAllByRole('button', { name: 'Thêm lịch định kỳ' })[0]!,
    );
    const added = within(
      await screen.findByRole('dialog', { name: 'Thêm lịch định kỳ' }),
    );
    expect(await options(added)).not.toContain('MoMo');
  });

  it('adds a wallet from the picker of the form and picks it', async () => {
    const server = createServer();
    const user = userEvent.setup();
    open(server);
    await screen.findByText('Chưa có lịch định kỳ');
    await user.click(
      screen.getAllByRole('button', { name: 'Thêm lịch định kỳ' })[0]!,
    );
    const form = within(
      await screen.findByRole('dialog', { name: 'Thêm lịch định kỳ' }),
    );
    await user.type(form.getByLabelText('Tên giao dịch'), 'Tiền nhà');

    await pick(user, form, 'Ví', 'Thêm ví');
    const added = within(
      await screen.findByRole('dialog', { name: 'Thêm ví' }),
    );
    await user.type(added.getByLabelText('Tên ví'), 'Techcombank');
    await user.click(added.getByRole('button', { name: 'Thêm ví' }));

    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Thêm ví' })).toBeNull(),
    );
    await waitFor(() => expect(fieldText(form, 'Ví')).toContain('Techcombank'));
    // What was typed stays, and no rule was saved.
    expect(form.getByLabelText('Tên giao dịch')).toHaveProperty(
      'value',
      'Tiền nhà',
    );
    expect(server.writes().map(({ call }) => call)).toEqual(['POST /wallets']);
  });

  it('says what is wrong and sends nothing', async () => {
    const server = createServer();
    const user = userEvent.setup();
    open(server);
    await screen.findByText('Chưa có lịch định kỳ');
    await user.click(
      screen.getAllByRole('button', { name: 'Thêm lịch định kỳ' })[0]!,
    );
    const form = within(await screen.findByRole('dialog'));

    await user.clear(form.getByLabelText('Sau mỗi'));
    await user.type(form.getByLabelText('Sau mỗi'), '400');
    await pick(user, form, 'Kết thúc', 'Vào ngày');
    await user.click(form.getByRole('button', { name: 'Lưu lịch' }));

    for (const message of [
      'Nhập số tiền lớn hơn 0.',
      'Chọn danh mục phù hợp.',
      'Nhập số từ 1 đến 365.',
      'Chọn ngày kết thúc.',
    ]) {
      expect(form.getByText(message)).toBeTruthy();
    }
    expect(server.writes()).toEqual([]);
  });

  it('shows the words of a field that the server refuses', async () => {
    const server = createServer([rule(1)]);
    server.answers.set(`PATCH /recurring-rules/${id(701)}`, () =>
      json(
        {
          code: 'VALIDATION_FAILED',
          message: 'no',
          details: [{ path: ['walletId'], message: 'refused' }],
        },
        400,
      ),
    );
    const user = userEvent.setup();
    open(server);
    const form = within(await openRule(user, 'Quy tắc 1'));

    await pick(user, form, 'Ví', /^MoMo/);
    await user.click(form.getByRole('button', { name: 'Lưu thay đổi' }));

    expect(await form.findByText('Chọn ví hợp lệ.')).toBeTruthy();
    expect(screen.getByRole('dialog')).toBeTruthy();
  });

  it('keeps cancel off while a write is on its way (R2-2)', async () => {
    const server = createServer([rule(1)]);
    let release: (response: Response) => void = () => {};
    server.answers.set(
      `PATCH /recurring-rules/${id(701)}`,
      () => new Promise<Response>((resolve) => (release = resolve)),
    );
    const user = userEvent.setup();
    open(server);
    const form = within(await openRule(user, 'Quy tắc 1'));
    await user.clear(form.getByLabelText('Số tiền'));
    await user.type(form.getByLabelText('Số tiền'), '7500000');

    await user.click(form.getByRole('button', { name: 'Lưu thay đổi' }));

    await waitFor(() =>
      expect(
        form.getByRole<HTMLButtonElement>('button', { name: 'Hủy' }).disabled,
      ).toBe(true),
    );
    release(json(rule(1, { amount: '7500000' })));
    expect(await screen.findByText('Đã lưu thay đổi')).toBeTruthy();
  });

  it('says an amount past the cap on its field when editing (R2-2)', async () => {
    const server = createServer([rule(1)]);
    const user = userEvent.setup();
    open(server);
    const form = within(await openRule(user, 'Quy tắc 1'));

    await user.clear(form.getByLabelText('Số tiền'));
    await user.type(form.getByLabelText('Số tiền'), '1000000000000000');
    await user.click(form.getByRole('button', { name: 'Lưu thay đổi' }));

    expect(
      await form.findByText('Không đọc được số tiền. Thử “35k”.'),
    ).toBeTruthy();
    expect(form.queryByText('Không lưu được. Vui lòng thử lại.')).toBeNull();
    expect(server.writes()).toEqual([]);
  });

  it('does not close the next opening when an earlier write ends (R2-1)', async () => {
    const server = createServer([rule(1), rule(2)]);
    let release: (response: Response) => void = () => {};
    server.answers.set(
      `PATCH /recurring-rules/${id(701)}`,
      () => new Promise<Response>((resolve) => (release = resolve)),
    );
    const user = userEvent.setup();
    open(server);
    const first = within(await openRule(user, 'Quy tắc 1'));
    await user.clear(first.getByLabelText('Số tiền'));
    await user.type(first.getByLabelText('Số tiền'), '7500000');
    await user.click(first.getByRole('button', { name: 'Lưu thay đổi' }));
    await waitFor(() => expect(server.writes()).toHaveLength(1));
    // The cross and Escape close the sheet while the write is on its way.
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    const second = within(await openRule(user, 'Quy tắc 2'));
    await user.type(second.getByLabelText('Tên giao dịch'), ' mới');

    release(json(rule(1, { amount: '7500000' })));

    expect(await screen.findByText('Đã lưu thay đổi')).toBeTruthy();
    expect(
      screen.getByRole('dialog', { name: 'Sửa lịch định kỳ' }),
    ).toBeTruthy();
    expect(
      second.getByLabelText<HTMLInputElement>('Tên giao dịch').value,
    ).toContain('mới');
  });

  it('sends only what changed, without the schedule', async () => {
    const server = createServer([rule(1)]);
    const user = userEvent.setup();
    open(server);
    const form = within(await openRule(user, 'Quy tắc 1'));

    await user.clear(form.getByLabelText('Tên giao dịch'));
    await user.clear(form.getByLabelText('Số tiền'));
    await user.type(form.getByLabelText('Số tiền'), '7500000');
    expect(form.queryByText(/Lịch mới tính từ ngày bắt đầu/)).toBeNull();
    await user.click(form.getByRole('button', { name: 'Lưu thay đổi' }));

    expect(await screen.findByText('Đã lưu thay đổi')).toBeTruthy();
    expect(server.writes()).toEqual([
      {
        call: `PATCH /recurring-rules/${id(701)}`,
        body: { amount: '7500000', title: null },
      },
    ]);
  });

  it('moves a changed schedule to today and warns about owed dates', async () => {
    const server = createServer([rule(1)]);
    const user = userEvent.setup();
    open(server);
    const form = within(await openRule(user, 'Quy tắc 1'));
    const start = () => fieldText(form, 'Bắt đầu từ');
    expect(start()).toBe('05/01/2026');

    await user.clear(form.getByLabelText('Sau mỗi'));
    await user.type(form.getByLabelText('Sau mỗi'), '2');

    expect(start()).toBe(TODAY.split('-').reverse().join('/'));
    expect(fieldText(form, 'Ngày trong tháng')).toBe('Ngày 5');
    expect(
      form.getByText(
        'Lịch mới tính từ ngày bắt đầu. Những ngày lịch cũ chưa kịp ghi sẽ bị bỏ qua.',
      ),
    ).toBeTruthy();
    await user.click(form.getByRole('button', { name: 'Lưu thay đổi' }));

    await screen.findByText('Đã lưu thay đổi');
    expect(server.writes()).toEqual([
      {
        call: `PATCH /recurring-rules/${id(701)}`,
        body: {
          rrule: 'FREQ=MONTHLY;INTERVAL=2;BYMONTHDAY=5',
          startsOn: TODAY,
        },
      },
    ]);
  });

  it('closes without a request when nothing changed', async () => {
    const server = createServer([rule(1)]);
    const user = userEvent.setup();
    open(server);
    const form = within(await openRule(user, 'Quy tắc 1'));

    await user.click(form.getByRole('button', { name: 'Lưu thay đổi' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(server.writes()).toEqual([]);
  });

  it('pauses a rule and later resumes it', async () => {
    const server = createServer([rule(1)]);
    const user = userEvent.setup();
    open(server);

    let form = within(await openRule(user, 'Quy tắc 1'));
    await user.click(form.getByRole('button', { name: 'Tạm dừng' }));
    expect(await screen.findByText('Đã tạm dừng')).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    form = within(await openRule(user, 'Quy tắc 1'));
    expect(
      form.getByText(
        'Tiếp tục từ hôm nay. Những ngày đã qua khi tạm dừng không được ghi.',
      ),
    ).toBeTruthy();
    await user.click(form.getByRole('button', { name: 'Tiếp tục' }));

    expect(await screen.findByText('Đã tiếp tục')).toBeTruthy();
    expect(server.writes().map(({ call }) => call)).toEqual([
      `POST /recurring-rules/${id(701)}/pause`,
      `POST /recurring-rules/${id(701)}/resume`,
    ]);
  });

  it('holds pause back while the form has unsaved changes', async () => {
    const server = createServer([rule(1)]);
    const user = userEvent.setup();
    open(server);
    const form = within(await openRule(user, 'Quy tắc 1'));

    await user.type(form.getByLabelText('Ghi chú'), 'Phòng 301');

    expect(
      form.getByRole<HTMLButtonElement>('button', { name: 'Tạm dừng' })
        .disabled,
    ).toBe(true);
    expect(
      form.getByText('Lưu hoặc hủy thay đổi trước khi tạm dừng hay tiếp tục.'),
    ).toBeTruthy();
  });

  it('asks for a new category when the stored one no longer fits', async () => {
    const server = createServer([
      rule(1, {
        categoryId: id(12),
        status: 'paused',
        pauseReason: 'category_invalid',
        pausedAt: '2026-11-01T00:00:00.000Z',
      }),
    ]);
    const user = userEvent.setup();
    open(server);
    const form = within(await openRule(user, 'Quy tắc 1'));

    expect(fieldText(form, 'Danh mục')).toBe('Chọn danh mục');
    await pick(user, form, 'Danh mục', 'Tiền nhà');
    await user.click(form.getByRole('button', { name: 'Lưu thay đổi' }));

    await screen.findByText('Đã lưu thay đổi');
    expect(server.writes()[0]!.body).toEqual({ categoryId: id(11) });
  });

  it('offers only edit and delete for an ended rule', async () => {
    const user = userEvent.setup();
    open(createServer([rule(1, { status: 'ended', nextRunOn: null })]));
    const form = within(await openRule(user, 'Quy tắc 1'));

    expect(form.queryByRole('button', { name: 'Tạm dừng' })).toBeNull();
    expect(form.queryByRole('button', { name: 'Tiếp tục' })).toBeNull();
    expect(form.getByRole('button', { name: 'Xóa lịch' })).toBeTruthy();
  });

  it('deletes only after the confirmation', async () => {
    const server = createServer([rule(1)]);
    const user = userEvent.setup();
    open(server);
    const form = within(await openRule(user, 'Quy tắc 1'));

    await user.click(form.getByRole('button', { name: 'Xóa lịch' }));
    let confirm = within(
      await screen.findByRole('alertdialog', {
        name: 'Xóa lịch “Quy tắc 1”?',
      }),
    );
    expect(
      confirm.getByText(
        'Lịch sẽ không ghi giao dịch mới. Các giao dịch đã ghi vẫn giữ nguyên.',
      ),
    ).toBeTruthy();
    await user.click(confirm.getByRole('button', { name: 'Hủy' }));
    expect(server.writes()).toEqual([]);
    // The focus goes back to the button that asked.
    await waitFor(() =>
      expect(document.activeElement).toBe(
        form.getByRole('button', { name: 'Xóa lịch' }),
      ),
    );

    await user.click(form.getByRole('button', { name: 'Xóa lịch' }));
    confirm = within(await screen.findByRole('alertdialog'));
    await user.click(confirm.getByRole('button', { name: 'Xóa lịch' }));

    expect(await screen.findByText('Đã xóa lịch định kỳ')).toBeTruthy();
    expect(await screen.findByText('Chưa có lịch định kỳ')).toBeTruthy();
    expect(server.writes().map(({ call }) => call)).toEqual([
      `DELETE /recurring-rules/${id(701)}`,
    ]);
  });

  it('gives a phone a header with add, the tabs, and the bar', async () => {
    onAPhone();
    const user = userEvent.setup();
    const router = open(createServer([rule(1)]));
    await list();

    expect(
      screen.getByRole('button', { name: 'Thêm lịch định kỳ' }),
    ).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Tài khoản' })).toBeNull();
    // A tab of Giao dịch now, not a sub-page (ADR-084).
    expect(screen.queryByRole('button', { name: /^Quay lại/ })).toBeNull();
    expect(
      screen.getByRole('navigation', { name: 'Điều hướng dưới' }),
    ).toBeTruthy();
    const tabs = within(screen.getByRole('main')).getByRole('navigation', {
      name: 'Giao dịch',
    });
    expect(
      within(tabs).getByRole('link', { current: 'page' }).textContent,
    ).toBe('Định kỳ');
    await user.click(within(tabs).getByRole('link', { name: 'Giao dịch' }));

    await waitFor(() =>
      expect(router.state.location.pathname).toBe('/transactions'),
    );
  });

  it('heads the wide screen with the way here, search, and add', async () => {
    const user = userEvent.setup();
    open(createServer([rule(1)]));
    await list();

    const crumbs = screen.getByRole('navigation', { name: 'Đường dẫn' });
    expect(
      within(crumbs).getByRole('link', { name: 'Giao dịch' }),
    ).toBeTruthy();
    expect(
      screen.getByRole('heading', { name: '1 lịch định kỳ' }),
    ).toBeTruthy();
    expect(
      within(screen.getByRole('main')).queryByRole('button', {
        name: /^Thông báo/,
      }),
    ).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Tìm kiếm' }));
    expect(
      await screen.findByRole('dialog', { name: 'Tìm nhanh' }),
    ).toBeTruthy();
  });

  it('narrows the rules by status, and brings them all back', async () => {
    const user = userEvent.setup();
    open(
      createServer([rule(1), rule(2, { status: 'ended', nextRunOn: null })]),
    );
    const names = async () =>
      within(await list())
        .getAllByRole('listitem')
        .map((row) => row.textContent!.match(/Quy tắc \d/)![0]);
    const chip = (name: RegExp) => screen.getByRole('button', { name });
    await list();

    expect(chip(/^Tạm dừng/).textContent).toBe('Tạm dừng0');
    await user.click(chip(/^Đang chạy/));
    expect(await names()).toEqual(['Quy tắc 1']);

    await user.click(chip(/^Tạm dừng/));
    expect(screen.getByText('Không có lịch thuộc nhóm này')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Xem tất cả' }));
    expect(await names()).toEqual(['Quy tắc 1', 'Quy tắc 2']);
  });

  it('holds add and search in place while the rules load', async () => {
    const server = createServer([rule(1)]);
    server.answers.set(
      'GET /recurring-rules',
      () => new Promise<Response>(() => {}),
    );
    open(server);

    await screen.findByRole('status', { name: 'Đang tải lịch định kỳ' });
    expect(
      screen.getByRole<HTMLButtonElement>('button', {
        name: 'Thêm lịch định kỳ',
      }).disabled,
    ).toBe(true);
    expect(screen.getByRole('button', { name: 'Tìm kiếm' })).toBeTruthy();
    expect(screen.getByText('Cách hoạt động')).toBeTruthy();
  });

  it('shows a phone the count, the chips, and the short help', async () => {
    onAPhone();
    open(createServer([rule(1)]));
    await list();

    expect(screen.getByText('1 lịch định kỳ')).toBeTruthy();
    expect(screen.getByRole('button', { name: /^Đang chạy/ })).toBeTruthy();
    expect(
      within(screen.getByRole('region', { name: 'Cách hoạt động' })).getByText(
        'Giao dịch được ghi lúc 00:00 ngày đến hạn. Xóa lịch không xóa giao dịch đã ghi.',
      ),
    ).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Tìm kiếm' })).toBeNull();
  });

  it.each([
    [false, 'w-[min(520px,calc(100%-3rem))]'],
    [true, 'rounded-t-sheet'],
  ])('opens the form for its width (phone: %s)', async (phone, mark) => {
    if (phone) onAPhone();
    const user = userEvent.setup();
    open(createServer([rule(1)]));

    const form = await openRule(user, 'Quy tắc 1');

    expect(form.className.split(' ')).toContain(mark);
    const buttons = within(form)
      .getAllByRole('button')
      .map((each) => each.textContent);
    expect(buttons.slice(-4)).toEqual([
      'Tạm dừng',
      'Xóa lịch',
      'Hủy',
      'Lưu thay đổi',
    ]);
  });
});
