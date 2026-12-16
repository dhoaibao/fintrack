import { debtsViewSchema, type DebtsView } from '@fintrack/shared';
import { QueryClient } from '@tanstack/react-query';
import { createMemoryHistory } from '@tanstack/react-router';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { App } from '../app.js';
import { createAppRouter } from '../routes.js';
import { FORM_COPY, readApr } from './form-copy.js';
import { card, emptyView, friend, id, sampleView } from './test-data.js';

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
const CASH = id(1);
const BANK = id(2);
const SPARE_CARD = id(3);
const CARD_WALLET = id(4);
const FOOD = id(21);
const SALARY = id(22);
const SHOPPING = id(23);

const wallets = [
  [CASH, 'Tiền mặt', 'cash'],
  [BANK, 'Vietcombank', 'bank'],
  [SPARE_CARD, 'Thẻ chưa dùng', 'credit'],
  [CARD_WALLET, 'VIB Visa', 'credit'],
].map(([walletId, name, type]) => ({
  id: walletId,
  name,
  type,
  openingBalance: '0',
  creditLimit: type === 'credit' ? '30000000' : null,
  balance: '0',
}));

const categories = [
  [FOOD, 'Trả nợ', 'expense'],
  [SALARY, 'Lương', 'income'],
  [SHOPPING, 'Mua sắm', 'expense'],
].map(([categoryId, name, kind]) => ({
  id: categoryId,
  parentId: null,
  name,
  kind,
  icon: 'circle',
  colorToken: 'blue',
}));

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status });
const wire = (view: DebtsView) => z.encode(debtsViewSchema, view);
const refused = (
  status: number,
  code: string,
  path?: string,
): (() => Response) => {
  return () =>
    json(
      {
        code,
        message: 'refused',
        ...(path && { details: [{ path: path.split('.'), message: 'bad' }] }),
      },
      status,
    );
};

interface Write {
  method: string;
  path: string;
  body: unknown;
}

interface Server {
  view: DebtsView;
  role: string;
  /** What the next writes answer; null lets them succeed. */
  writeAnswer: (() => Response | Promise<Response>) | null;
  /** The view that a write which succeeds answers, and later reads give. */
  after: DebtsView | null;
  walletsFail: boolean;
  /** Answers the reads of the debts instead of the usual view. */
  readAnswer?: (() => Promise<Response>) | null;
  writes: Write[];
}

const setWidth = (width: number) =>
  Object.defineProperty(window, 'innerWidth', {
    value: width,
    writable: true,
    configurable: true,
  });

function open(
  options: Partial<Server> & { path?: string; phone?: boolean } = {},
) {
  const server: Server = {
    view: sampleView(),
    role: 'owner',
    writeAnswer: null,
    after: null,
    walletsFail: false,
    writes: [],
    ...options,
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
              role: server.role,
            },
          ],
        });
      }
      if (url.endsWith('/wallets')) {
        return server.walletsFail
          ? json({ code: 'INTERNAL_ERROR', message: 'no' }, 500)
          : json({ wallets });
      }
      if (url.endsWith('/categories')) return json({ categories });
      if (url.includes('/debts')) {
        if (method === 'GET') {
          return server.readAnswer
            ? server.readAnswer()
            : json(wire(server.view));
        }
        server.writes.push({
          method,
          path: url.slice(url.indexOf('/debts')),
          body: init?.body ? JSON.parse(init.body as string) : undefined,
        });
        if (server.writeAnswer) return server.writeAnswer();
        if (server.after) server.view = server.after;
        return method === 'DELETE'
          ? new Response(null, { status: 204 })
          : json(wire(server.view), method === 'POST' ? 201 : 200);
      }
      return json({ code: 'NOT_FOUND', message: 'none' }, 404);
    }),
  );
  setWidth(options.phone ? 390 : 1440);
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
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
  return { server, router, user };
}

type User = ReturnType<typeof userEvent.setup>;

const debtList = () => screen.findByRole('list', { name: 'Các khoản nợ' });
const pageText = () => document.querySelector('main')!.textContent ?? '';
/**
 * The first button of a name that can be pressed: a header holds its own off
 * until the read, and one debt can offer its payment twice.
 */
async function button(name: string | RegExp) {
  const [found] = await screen.findAllByRole<HTMLButtonElement>('button', {
    name,
  });
  await waitFor(() => expect(found!.disabled).toBe(false));
  return found!;
}
const form = () => screen.findByRole('dialog');
const inForm = async () => within(await form());

async function type(user: User, label: string | RegExp, text: string) {
  const field = (await inForm()).getByLabelText(label);
  await user.clear(field);
  if (text) await user.type(field, text);
}

/** The button that stands for a dropdown, named by its field and its choice. */
const dropdown = async (label: string) =>
  (await inForm()).getByRole<HTMLButtonElement>('button', {
    name: new RegExp(`^${label} `),
  });

/** The name of an option; a wallet's balance follows its name. */
const nameOf = (option: HTMLElement) =>
  option.textContent!.replace(/[−-]?[\d.]+\s?₫$/, '').trim();

/** Opens a dropdown and picks the option of that name. */
async function choose(user: User, label: string, option: string) {
  await user.click(await dropdown(label));
  const found = (await screen.findAllByRole('option')).find(
    (each) => nameOf(each) === option,
  );
  expect(found, option).toBeTruthy();
  await user.click(found!);
}

/** The kind of a new debt, in its segmented control. */
async function pickKind(user: User, name: string) {
  await user.click((await inForm()).getByRole('radio', { name }));
}

async function press(user: User, name: string) {
  await user.click((await inForm()).getByRole('button', { name }));
}

/** The names a dropdown offers. */
async function optionsOf(user: User, label: string) {
  await user.click(await dropdown(label));
  const names = (await screen.findAllByRole('option')).map(nameOf);
  await user.keyboard('{Escape}');
  return names;
}

const noForm = () =>
  waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(new Date('2026-11-20T05:00:00Z'));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  setWidth(1024);
});

describe('a typed rate', () => {
  it('becomes basis points, or nothing', () => {
    expect(['28', '12,5', '12.05', '0', ' 100 ', '0,05'].map(readApr)).toEqual([
      2800, 1250, 1205, 0, 10_000, 5,
    ]);
    expect(
      ['', '101', '100,01', '1,234', '-1', '28%', '1e2', ',5'].map(readApr),
    ).toEqual(Array(8).fill(null));
  });
});

describe('adding a debt (AC-1)', () => {
  async function fillCommon(user: User, name: string) {
    await type(user, 'Tên khoản nợ', name);
    await type(user, 'Dư nợ hiện tại', '6.420.000');
    await type(user, 'Lãi suất (%/năm)', '12,5');
  }

  it('adds a card on a new wallet', async () => {
    const { server, user } = open();
    await user.click(await button('Thêm khoản nợ'));
    await fillCommon(user, 'Thẻ mới');
    await type(user, 'Tên ví thẻ', 'VIB Platinum');
    await type(user, 'Hạn mức thẻ', '30tr');
    await type(user, /^Trả tối thiểu/, '640k');
    await choose(user, 'Ngày sao kê', 'Ngày 20');
    await choose(user, 'Ngày đến hạn', 'Ngày 5');
    await press(user, 'Lưu');

    await noForm();
    expect(server.writes).toEqual([
      {
        method: 'POST',
        path: '/debts',
        body: {
          kind: 'credit_card',
          name: 'Thẻ mới',
          icon: 'card',
          aprBps: 1250,
          owed: '6420000',
          minPayment: '640000',
          statementDay: 20,
          dueDay: 5,
          newWallet: { name: 'VIB Platinum', creditLimit: '30000000' },
        },
      },
    ]);
    expect(await screen.findByText('Đã thêm khoản nợ')).toBeTruthy();
  });

  it('offers only credit wallets that no debt uses, for a card', async () => {
    const { server, user } = open();
    await user.click(await button('Thêm khoản nợ'));
    await screen.findByRole('dialog');
    expect(await optionsOf(user, 'Ví của thẻ')).toEqual([
      'Ví thẻ mới',
      'Thẻ chưa dùng',
    ]);
    await fillCommon(user, 'Thẻ cũ');
    await choose(user, 'Ví của thẻ', 'Thẻ chưa dùng');
    expect((await inForm()).queryByLabelText('Hạn mức thẻ')).toBeNull();
    await type(user, /^Trả tối thiểu/, '640k');
    await choose(user, 'Ngày sao kê', 'Ngày 20');
    await choose(user, 'Ngày đến hạn', 'Ngày 5');
    await press(user, 'Lưu');

    await noForm();
    expect(server.writes[0]!.body).toMatchObject({ walletId: SPARE_CARD });
    expect(server.writes[0]!.body).not.toHaveProperty('newWallet');
  });

  it('adds an installment loan, and says which fields are missing', async () => {
    const { server, user } = open();
    await user.click(await button('Thêm khoản nợ'));
    await pickKind(user, 'Vay trả góp');
    await press(user, 'Lưu');

    for (const message of [
      'Nhập tên khoản nợ, tối đa 100 ký tự.',
      'Nhập tên bên cho vay, tối đa 100 ký tự.',
      'Nhập số tiền vay lớn hơn 0.',
      'Nhập dư nợ hiện tại, từ 0 trở lên.',
      'Nhập lãi suất từ 0 đến 100, tối đa 2 chữ số thập phân.',
      'Nhập mức trả tối thiểu lớn hơn 0.',
      'Chọn ngày đến hạn.',
    ]) {
      expect((await inForm()).getByText(message)).toBeTruthy();
    }
    expect(server.writes).toEqual([]);

    await fillCommon(user, 'Vay xe');
    await type(user, 'Bên cho vay', 'FE Credit');
    await type(user, 'Số tiền vay ban đầu', '30tr');
    await type(user, /^Trả tối thiểu/, '1tr65');
    await choose(user, 'Ngày đến hạn', 'Ngày 15');
    await press(user, 'Lưu');

    await noForm();
    expect(server.writes[0]!.body).toEqual({
      kind: 'installment',
      name: 'Vay xe',
      icon: 'vehicle',
      aprBps: 1250,
      owed: '6420000',
      lender: 'FE Credit',
      principal: '30000000',
      minPayment: '1650000',
      dueDay: 15,
    });
  });

  it('adds a personal loan with nothing optional, from the phone', async () => {
    const { server, user } = open({ phone: true });
    await user.click(await button('Thêm khoản nợ'));
    await pickKind(user, 'Vay cá nhân');
    await fillCommon(user, 'Vay chị Lan');
    await type(user, 'Dư nợ hiện tại', '0');
    await type(user, 'Số tiền vay ban đầu', '2tr');
    await press(user, 'Lưu');

    await noForm();
    expect(server.writes[0]!.body).toEqual({
      kind: 'personal',
      name: 'Vay chị Lan',
      icon: 'gift',
      aprBps: 1250,
      owed: '0',
      principal: '2000000',
    });
  });

  it('keeps a new card possible when the wallets cannot be read', async () => {
    const { server, user } = open({ walletsFail: true });
    await user.click(await button('Thêm khoản nợ'));

    expect(
      await (await inForm()).findByText('Không tải được danh sách ví.'),
    ).toBeTruthy();
    expect(await optionsOf(user, 'Ví của thẻ')).toEqual(['Ví thẻ mới']);
    server.walletsFail = false;
    await press(user, 'Thử lại');
    await waitFor(() =>
      expect(screen.queryByText('Không tải được danh sách ví.')).toBeNull(),
    );
    expect(await optionsOf(user, 'Ví của thẻ')).toHaveLength(2);
  });

  it('starts from the empty screen', async () => {
    const { user } = open({ view: emptyView() });
    await screen.findByRole('heading', { name: 'Không có khoản nợ nào' });

    const [, fromEmpty] = screen.getAllByRole('button', {
      name: 'Thêm khoản nợ',
    });
    await user.click(fromEmpty!);

    expect(await form()).toBeTruthy();
  });
});

describe('editing and deleting a debt (AC-2)', () => {
  const path = `/debts/${id(602)}`;

  it('sends only what changed', async () => {
    const { server, user } = open({ path });
    await user.click(await button('Sửa khoản nợ'));
    await type(user, 'Tên khoản nợ', 'Xe máy');
    await type(user, 'Lãi suất (%/năm)', '9');
    await press(user, 'Lưu');

    await noForm();
    expect(server.writes).toEqual([
      {
        method: 'PATCH',
        path: `/debts/${id(602)}`,
        body: { name: 'Xe máy', aprBps: 900 },
      },
    ]);
  });

  it('states what is owed, and shows the new figure', async () => {
    const view = sampleView();
    const after = sampleView({
      debts: view.debts.map((debt) =>
        debt.id === id(602) ? { ...debt, owed: 15_000_000n } : debt,
      ),
    });
    const { server, user } = open({ path, after });
    await user.click(await button('Sửa khoản nợ'));
    expect(
      (await inForm()).getByText('Chép từ sao kê mới nhất để số dư khớp.'),
    ).toBeTruthy();
    await type(user, 'Dư nợ hiện tại', '15tr');
    await press(user, 'Lưu');

    await noForm();
    expect(server.writes[0]!.body).toEqual({ owed: '15000000' });
    await waitFor(() => expect(pageText()).toContain('15.000.000₫'));
  });

  it('sends nothing when nothing changed', async () => {
    const { server, user } = open({ path });
    await user.click(await button('Sửa khoản nợ'));
    await press(user, 'Lưu');

    await noForm();
    expect(server.writes).toEqual([]);
  });

  it('clears the due day and minimum of a personal loan', async () => {
    const view = sampleView({
      debts: [
        friend({
          rank: 1,
          dueDay: 10,
          nextDueOn: '2026-12-10',
          minPayment: 100_000n,
          lender: 'Tuấn',
        }),
      ],
    });
    const { server, user } = open({ view, path: `/debts/${id(604)}` });
    await user.click(await button('Sửa khoản nợ'));
    await type(user, /^Trả tối thiểu/, '');
    await type(user, /^Người cho vay/, '');
    await choose(user, 'Ngày đến hạn', 'Linh hoạt');
    await press(user, 'Lưu');

    await noForm();
    expect(server.writes[0]!.body).toEqual({
      minPayment: null,
      lender: null,
      dueDay: null,
    });
  });

  it('deletes after a confirmation, and goes back to the list', async () => {
    const after = sampleView({
      debts: sampleView().debts.filter((debt) => debt.id !== id(602)),
    });
    const { server, router, user } = open({ path, after });
    await user.click(await button('Sửa khoản nợ'));
    await press(user, 'Xóa khoản nợ');
    const confirm = await screen.findByRole('alertdialog');
    expect(confirm.textContent).toContain('Xóa khoản nợ “Vay mua xe máy”?');
    expect(confirm.textContent).toContain(
      'Ví và các giao dịch đã ghi vẫn giữ nguyên. Không hoàn tác được.',
    );
    expect(server.writes).toEqual([]);
    await user.click(
      within(confirm).getByRole('button', { name: 'Xóa khoản nợ' }),
    );

    await waitFor(() => expect(router.state.location.pathname).toBe('/debts'));
    expect(server.writes.map((write) => write.method)).toEqual(['DELETE']);
    expect(await screen.findByText('Đã xóa khoản nợ')).toBeTruthy();
  });
});

describe('recording a payment (AC-3)', () => {
  it('pays a card from the due card with its owed amount', async () => {
    const after = sampleView({
      debts: [
        card({ owed: 5_780_000n, paidThisCycle: true }),
        ...sampleView().debts.slice(1),
      ],
    });
    const { server, user } = open({ after });
    await user.click(await button('Ghi nhận đã trả'));

    const dialog = await inForm();
    const amount = (await dialog.findByLabelText(
      'Số tiền đã trả',
    )) as HTMLInputElement;
    expect(amount.value).toBe('6.420.000');
    expect(dialog.queryByLabelText('Danh mục chi')).toBeNull();
    // No credit card pays a debt.
    expect(await optionsOf(user, 'Trả từ ví')).toEqual([
      'Tiền mặt',
      'Vietcombank',
    ]);
    expect(dialog.getByText('Tối đa 6.420.000 ₫')).toBeTruthy();

    await type(user, 'Số tiền đã trả', '6420001');
    await press(user, 'Ghi nhận');
    expect(dialog.getByText('Chỉ trả được tối đa 6.420.000 ₫.')).toBeTruthy();
    expect(server.writes).toEqual([]);

    await type(user, 'Số tiền đã trả', '640k');
    await press(user, 'Ghi nhận');

    await noForm();
    expect(server.writes).toEqual([
      {
        method: 'POST',
        path: `/debts/${id(601)}/payments`,
        body: { amount: '640000', walletId: CASH },
      },
    ]);
    await waitFor(() => expect(pageText()).toContain('5.780.000'));
    expect(await screen.findByText('Đã ghi nhận trả 640.000 ₫')).toBeTruthy();
  });

  it('asks a loan for a category, and starts with its minimum', async () => {
    const { server, user } = open({ path: `/debts/${id(602)}`, phone: true });
    await user.click(await button('Ghi nhận đã trả'));

    const dialog = await inForm();
    const amount = (await dialog.findByLabelText(
      'Số tiền đã trả',
    )) as HTMLInputElement;
    expect(amount.value).toBe('1.650.000');
    expect(await optionsOf(user, 'Danh mục chi')).toEqual([
      'Trả nợ',
      'Mua sắm',
    ]);
    await press(user, 'Ghi nhận');
    expect(dialog.getByText('Chọn danh mục chi.')).toBeTruthy();
    expect(server.writes).toEqual([]);

    await choose(user, 'Danh mục chi', 'Trả nợ');
    await choose(user, 'Trả từ ví', 'Vietcombank');
    await press(user, 'Ghi nhận');

    await noForm();
    expect(server.writes[0]!.body).toEqual({
      amount: '1650000',
      walletId: BANK,
      categoryId: FOOD,
    });
  });

  it('starts a loan with the category of its last payment', async () => {
    const view = sampleView();
    view.debts[1] = {
      ...view.debts[1]!,
      lastPayment: {
        amount: 1_650_000n,
        date: '2026-10-15',
        categoryId: FOOD,
      },
    };
    const { user } = open({ view, path: `/debts/${id(602)}` });
    await user.click(await button('Ghi nhận đã trả'));

    await (await inForm()).findByLabelText('Số tiền đã trả');
    expect((await dropdown('Danh mục chi')).textContent).toContain('Trả nợ');
  });

  it('sends one payment, and stays open while it is on its way', async () => {
    let release: (response: Response) => void = () => {};
    const { server, user } = open({
      writeAnswer: () =>
        new Promise<Response>((resolve) => {
          release = resolve;
        }),
    });
    await user.click(await button('Ghi nhận đã trả'));
    const submit = await (
      await inForm()
    ).findByRole('button', {
      name: 'Ghi nhận',
    });
    await user.dblClick(submit);
    await user.keyboard('{Escape}');
    await user.click((await inForm()).getByRole('button', { name: 'Đóng' }));

    expect(await form()).toBeTruthy();
    expect(server.writes).toHaveLength(1);

    release(json(wire(sampleView()), 201));
    await noForm();
    expect(server.writes).toHaveLength(1);
  });

  it('offers no payment on a debt that owes nothing', async () => {
    const view = sampleView({
      debts: [card({ owed: 0n, percent: 0, rank: null })],
    });
    open({ view, path: `/debts/${id(601)}` });
    await button('Sửa khoản nợ');

    expect(
      screen.queryByRole('button', { name: 'Ghi nhận đã trả' }),
    ).toBeNull();
  });
});

describe('the strategy and the extra amount (AC-4)', () => {
  function snowballView(): DebtsView {
    const view = sampleView();
    const [first, second, third, fourth] = view.debts;
    return {
      ...view,
      plan: { strategy: 'snowball', extraAmount: 500_000n },
      debts: [fourth!, third!, first!, second!].map((debt, index) => ({
        ...debt,
        rank: index + 1,
      })),
    };
  }
  const firstRow = async () =>
    within(await debtList()).getAllByRole('listitem')[0]!.textContent;

  it('switches from a strategy card, and the order follows', async () => {
    const { server, user } = open({ after: snowballView() });
    await user.click(await button('Dùng chiến lược Snowball'));

    await waitFor(async () => expect(await firstRow()).toContain('Vay anh'));
    expect(await firstRow()).toContain('Vay anh Tuấn');
    expect(server.writes).toEqual([
      {
        method: 'PUT',
        path: '/debts/plan',
        body: { strategy: 'snowball', extraAmount: '500000' },
      },
    ]);
    expect(pageText()).toContain('Thứ tự trả theo Snowball');
    expect(
      screen.queryByRole('button', { name: 'Dùng chiến lược Snowball' }),
    ).toBeNull();
  });

  it('switches from the phone segment, and does nothing for the chosen one', async () => {
    const { server, user } = open({ phone: true, after: snowballView() });
    await debtList();
    const segment = () =>
      within(screen.getByRole('group', { name: 'Chiến lược' }));
    await user.click(segment().getByRole('button', { name: 'Avalanche' }));
    expect(server.writes).toEqual([]);

    await user.click(segment().getByRole('button', { name: 'Snowball' }));

    await waitFor(async () => expect(await firstRow()).toContain('ưu tiên #1'));
    expect(await firstRow()).toContain('Vay anh Tuấn');
    expect(server.writes).toHaveLength(1);
  });

  it.each([
    [false, 'Đổi số tiền trả thêm mỗi tháng'],
    [true, 'Trả thêm mỗi tháng · 500.000 ₫'],
  ])('saves the extra amount (phone: %s)', async (phone, name) => {
    const after = sampleView({
      plan: { strategy: 'avalanche', extraAmount: 1_000_000n },
    });
    const { server, user } = open({ phone, after });
    await user.click(await button(name));
    await type(user, 'Số tiền trả thêm mỗi tháng', '1tr');
    await press(user, 'Lưu');

    await noForm();
    expect(server.writes[0]!.body).toEqual({
      strategy: 'avalanche',
      extraAmount: '1000000',
    });
    await waitFor(() => expect(pageText()).toContain('1.000.000'));
  });

  it('reads an empty extra amount as none, and refuses other text', async () => {
    const { server, user } = open();
    await user.click(await button('Đổi số tiền trả thêm mỗi tháng'));
    await type(user, 'Số tiền trả thêm mỗi tháng', 'nhiều');
    await press(user, 'Lưu');
    // The money field says what it cannot read.
    expect(
      (await inForm()).getByText('Không đọc được số tiền. Thử “35k”.'),
    ).toBeTruthy();
    expect(server.writes).toEqual([]);

    await type(user, 'Số tiền trả thêm mỗi tháng', '');
    await press(user, 'Lưu');
    await noForm();
    expect(server.writes[0]!.body).toMatchObject({ extraAmount: '0' });
  });
});

describe('a member (AC-5)', () => {
  const controls = [
    'Thêm khoản nợ',
    'Sửa khoản nợ',
    'Ghi nhận đã trả',
    'Đổi số tiền trả thêm mỗi tháng',
    'Dùng chiến lược Snowball',
    /^Trả thêm mỗi tháng ·/,
  ];

  it.each([
    [false, '/debts'],
    [true, '/debts'],
    [false, `/debts/${id(601)}`],
    [true, `/debts/${id(601)}`],
  ])('has no control that writes (phone: %s, %s)', async (phone, path) => {
    open({ role: 'member', phone, path });
    await waitFor(() => expect(pageText()).toContain('6.420.000'));

    for (const name of controls) {
      expect(screen.queryByRole('button', { name })).toBeNull();
    }
    const group = screen.queryByRole('group', { name: 'Chiến lược' });
    for (const each of group ? within(group).getAllByRole('button') : []) {
      expect((each as HTMLButtonElement).disabled).toBe(true);
    }
  });
});

describe('a write the API refuses (AC-6)', () => {
  const openPayment = async (writeAnswer: () => Response, path?: string) => {
    const opened = open({ writeAnswer, path });
    await opened.user.click(await button('Ghi nhận đã trả'));
    await (await inForm()).findByLabelText('Số tiền đã trả');
    return opened;
  };

  it('shows a 400 on its field, with the most that is owed by now', async () => {
    const { server, user } = await openPayment(
      refused(400, 'VALIDATION_FAILED', 'amount'),
    );
    // Someone else has paid in the meantime.
    server.view = sampleView({
      debts: [card({ owed: 1_000_000n }), ...sampleView().debts.slice(1)],
    });
    await press(user, 'Ghi nhận');

    expect(
      await (await inForm()).findByText('Chỉ trả được tối đa 1.000.000 ₫.'),
    ).toBeTruthy();
    expect(pageText()).toContain('Thẻ tín dụng VIB');
  });

  it('shows a 403 as a notice and closes the form', async () => {
    const { user } = await openPayment(refused(403, 'FORBIDDEN'));
    await press(user, 'Ghi nhận');

    await noForm();
    expect(await screen.findByRole('button', { name: 'Đã hiểu' })).toBeTruthy();
    expect(await debtList()).toBeTruthy();
  });

  it('goes back to the list on a 404, and says so', async () => {
    const { router, user } = await openPayment(
      refused(404, 'NOT_FOUND'),
      `/debts/${id(601)}`,
    );
    await press(user, 'Ghi nhận');

    await waitFor(() => expect(router.state.location.pathname).toBe('/debts'));
    expect(
      (await screen.findAllByText('Không tìm thấy khoản nợ này.'))[0],
    ).toBeTruthy();
    expect(await debtList()).toBeTruthy();
  });

  it('says on a 409 that the wallet is already used', async () => {
    const { user } = open({ writeAnswer: refused(409, 'CONFLICT') });
    await user.click(await button('Thêm khoản nợ'));
    await pickKind(user, 'Vay cá nhân');
    await type(user, 'Tên khoản nợ', 'Vay');
    await type(user, 'Dư nợ hiện tại', '1tr');
    await type(user, 'Lãi suất (%/năm)', '0');
    await type(user, 'Số tiền vay ban đầu', '1tr');
    await press(user, 'Lưu');

    expect(
      await (
        await inForm()
      ).findByText('Ví này đã dùng cho một khoản nợ khác.'),
    ).toBeTruthy();
    // The typed values stay.
    expect(
      ((await inForm()).getByLabelText('Tên khoản nợ') as HTMLInputElement)
        .value,
    ).toBe('Vay');
  });

  /** A change of strategy that failed, with its retry still on the screen. */
  async function failedSwitch() {
    const opened = open({ writeAnswer: refused(500, 'INTERNAL_ERROR') });
    await opened.user.click(await button('Dùng chiến lược Snowball'));
    const retry = await button('Thử lại');
    opened.server.writeAnswer = null;
    return { ...opened, retry };
  }
  const withPlan = (strategy: 'avalanche' | 'snowball', extraAmount: bigint) =>
    sampleView({ plan: { strategy, extraAmount } });

  it('tries a failed change of strategy again', async () => {
    const { server, user, retry } = await failedSwitch();
    expect(await debtList()).toBeTruthy();

    server.after = withPlan('snowball', 500_000n);
    await user.click(retry);

    expect(await screen.findByText('Đã đổi sang Snowball')).toBeTruthy();
    expect(server.writes).toHaveLength(2);
  });

  it('retries with the extra amount saved since the failure (R1-1)', async () => {
    const { server, user, retry } = await failedSwitch();
    server.after = withPlan('avalanche', 2_000_000n);
    await user.click(await button('Đổi số tiền trả thêm mỗi tháng'));
    await type(user, 'Số tiền trả thêm mỗi tháng', '2tr');
    await press(user, 'Lưu');
    await noForm();

    await user.click(retry);

    await waitFor(() => expect(server.writes).toHaveLength(3));
    expect(server.writes[2]!.body).toEqual({
      strategy: 'snowball',
      extraAmount: '2000000',
    });
  });

  it('retries nothing when the strategy was chosen in the meantime (R1-1)', async () => {
    const { server, user, retry } = await failedSwitch();
    // As another device would leave it.
    server.view = withPlan('snowball', 700_000n);
    await user.click(retry);

    expect(await screen.findByText('Đã đổi sang Snowball')).toBeTruthy();
    expect(server.writes).toHaveLength(1);
  });

  /** Types a new extra amount while another device has changed the plan. */
  async function saveExtraAfter(elsewhere: DebtsView, typed: string) {
    const opened = open();
    await opened.user.click(await button('Đổi số tiền trả thêm mỗi tháng'));
    await type(opened.user, 'Số tiền trả thêm mỗi tháng', typed);
    opened.server.view = elsewhere;
    await press(opened.user, 'Lưu');
    await noForm();
    return opened;
  }

  it('keeps a strategy chosen elsewhere when the extra amount is saved (R2-1)', async () => {
    const { server } = await saveExtraAfter(
      withPlan('snowball', 500_000n),
      '2tr',
    );

    expect(server.writes.map((write) => write.body)).toEqual([
      { strategy: 'snowball', extraAmount: '2000000' },
    ]);
  });

  it('writes nothing when the server already holds the typed extra (R2-1)', async () => {
    const { server } = await saveExtraAfter(
      withPlan('snowball', 2_000_000n),
      '2tr',
    );

    expect(server.writes).toEqual([]);
  });

  it('says when the debts would be gone with the typed amount', async () => {
    const view = sampleView({
      debts: [friend({ rank: 1, owed: 3_000_000n, minPayment: 1_000_000n })],
    });
    const { user } = open({ view });
    await user.click(await button('Đổi số tiền trả thêm mỗi tháng'));
    const dialog = await inForm();
    // The saved month is the view's; the other is simulated for the field.
    expect(dialog.getByText('Hiện tại').parentElement!.textContent).toBe(
      'Hiện tạiHết nợ 08/2027',
    );
    expect(dialog.getByText('Nếu trả thêm').parentElement!.textContent).toBe(
      'Nếu trả thêmHết nợ 01/2027',
    );
    await type(user, 'Số tiền trả thêm mỗi tháng', '');
    expect(dialog.getByText('Nếu trả thêm').parentElement!.textContent).toBe(
      'Nếu trả thêmHết nợ 02/2027',
    );
  });

  it('saves a typed 0 with no error', async () => {
    const { server, user } = open();
    await user.click(await button('Đổi số tiền trả thêm mỗi tháng'));
    await type(user, 'Số tiền trả thêm mỗi tháng', '0');
    await user.tab();
    expect(
      (await inForm()).queryByText('Không đọc được số tiền. Thử “35k”.'),
    ).toBeNull();
    await press(user, 'Lưu');

    await noForm();
    expect(server.writes.map((write) => write.body)).toEqual([
      { strategy: 'avalanche', extraAmount: '0' },
    ]);
  });

  it('says of a plan that never ends only that it cannot be counted', async () => {
    const view = sampleView();
    const { user } = open({
      view: {
        ...view,
        strategies: {
          ...view.strategies,
          avalanche: {
            ...view.strategies.avalanche,
            debtFreeMonth: null,
            months: null,
          },
        },
      },
    });
    await user.click(await button('Đổi số tiền trả thêm mỗi tháng'));
    const dialog = await inForm();

    expect(dialog.getByText('Hiện tại').parentElement!.textContent).toBe(
      'Hiện tạiChưa tính được',
    );
  });

  it('writes nothing when the extra amount is saved unchanged (R1-1)', async () => {
    const { server, user } = open();
    await user.click(await button('Đổi số tiền trả thêm mỗi tháng'));
    await press(user, 'Lưu');

    await noForm();
    expect(server.writes).toEqual([]);
  });

  it('sends an extra amount that was typed again, though it equals the cached one (R3-1)', async () => {
    // The screen read 500.000 ₫; another device has set 1.000.000 ₫ since.
    const { server } = await saveExtraAfter(
      withPlan('avalanche', 1_000_000n),
      '500k',
    );

    expect(server.writes.map((write) => write.body)).toEqual([
      { strategy: 'avalanche', extraAmount: '500000' },
    ]);
  });

  it('names the paying wallet when a payment refuses it (R1-2)', async () => {
    const { user } = await openPayment(
      refused(400, 'VALIDATION_FAILED', 'walletId'),
    );
    await press(user, 'Ghi nhận');

    expect(
      await (await inForm()).findByText('Chọn ví không phải thẻ tín dụng.'),
    ).toBeTruthy();
  });
});

describe('a deleted debt on the list', () => {
  it('is not drawn while the debts are read again (R2-2)', async () => {
    const after = sampleView({
      debts: sampleView().debts.filter((debt) => debt.id !== id(602)),
    });
    const { server, router, user } = open({
      path: `/debts/${id(602)}`,
      after,
    });
    const deleted = sampleView().debts.find((debt) => debt.id === id(602))!;
    await user.click(await button('Sửa khoản nợ'));
    await press(user, 'Xóa khoản nợ');
    // The re-read that follows the delete never answers in this test.
    server.readAnswer = () => new Promise<Response>(() => {});

    await user.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', {
        name: 'Xóa khoản nợ',
      }),
    );
    await waitFor(() => expect(router.state.location.pathname).toBe('/debts'));
    await debtList();

    await waitFor(() => expect(pageText()).not.toContain(deleted.name));
  });
});

describe('a write that is still on its way', () => {
  /** A server whose next write waits until it is released. */
  function held() {
    let release: (response: Response) => void = () => {};
    const writeAnswer = () =>
      new Promise<Response>((resolve) => {
        release = resolve;
      });
    return { writeAnswer, release: (response: Response) => release(response) };
  }

  it('keeps the other debt screen from paying again (R1-3)', async () => {
    const write = held();
    const { server, router, user } = open({
      writeAnswer: write.writeAnswer,
      path: `/debts/${id(601)}`,
    });
    await user.click(await button('Ghi nhận đã trả'));
    await press(user, 'Ghi nhận');
    // The back button of the browser does not ask the form.
    await router.navigate({ to: '/debts' });
    await debtList();

    const again = await screen.findByRole<HTMLButtonElement>('button', {
      name: 'Ghi nhận đã trả',
    });
    expect(again.disabled).toBe(true);

    write.release(json(wire(sampleView()), 201));
    await waitFor(() => expect(again.disabled).toBe(false));
    expect(server.writes).toHaveLength(1);
  });

  it('never says a deleted debt is missing on its way out (R1-4)', async () => {
    const after = sampleView({
      debts: sampleView().debts.filter((debt) => debt.id !== id(602)),
    });
    const { router, user } = open({ path: `/debts/${id(602)}`, after });
    await user.click(await button('Sửa khoản nợ'));
    await press(user, 'Xóa khoản nợ');
    let missing = false;
    const observer = new MutationObserver(() => {
      missing ||= document.body.textContent!.includes(
        'Không tìm thấy khoản nợ này.',
      );
    });
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
    });

    await user.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', {
        name: 'Xóa khoản nợ',
      }),
    );
    await waitFor(() => expect(router.state.location.pathname).toBe('/debts'));
    await screen.findByText('Đã xóa khoản nợ');
    observer.disconnect();

    expect(missing).toBe(false);
  });
});

describe('the payment schedule (ADR-074, AC-7)', () => {
  const path = `/debts/${id(601)}`;
  const rows = [
    { dueOn: '2027-01-10', amount: 941_700n, left: 941_700n },
    { dueOn: '2027-02-10', amount: 100_000n, left: 100_000n },
    { dueOn: '2027-03-10', amount: 116_919n, left: 116_919n },
  ];
  const spay = (changes: Partial<ReturnType<typeof card>> = {}) =>
    card({
      name: 'Shopee SPayLater',
      aprBps: 0,
      owed: 1_158_619n,
      minPayment: 941_700n,
      nextDueOn: '2027-01-10',
      schedule: rows,
      lastPayment: null,
      ...changes,
    });
  const viewOf = (debt: ReturnType<typeof card>) =>
    sampleView({ debts: [debt] });
  const lines = async () =>
    (await inForm()).getAllByRole('group', { name: /^Kỳ \d+$/ });
  const saveButton = async () =>
    (await inForm()).getByRole<HTMLButtonElement>('button', {
      name: 'Lưu lịch',
    });
  const counter = async () => (await inForm()).getByText(/^\d+ \/ 24/);
  const amountIn = (line: HTMLElement) =>
    within(line).getByLabelText<HTMLInputElement>('Số tiền');

  it('opens with every row that has something left, and saves them', async () => {
    const { server, user } = open({ path, view: viewOf(spay()) });
    await user.click(await button('Sửa lịch'));

    expect(
      await screen.findByRole('dialog', {
        name: 'Sửa lịch trả · Shopee SPayLater',
      }),
    ).toBeTruthy();
    const found = await lines();
    expect(found.map((line) => amountIn(line).value)).toEqual([
      '941.700',
      '100.000',
      '116.919',
    ]);
    expect((await counter()).textContent).toBe('3 / 24');

    await user.clear(amountIn(found[0]!));
    await user.type(amountIn(found[0]!), '900000');
    await user.click(await saveButton());

    await noForm();
    expect(server.writes).toEqual([
      {
        method: 'PUT',
        path: `/debts/${id(601)}/schedule`,
        body: {
          entries: [
            { dueOn: '2027-01-10', amount: '900000' },
            { dueOn: '2027-02-10', amount: '100000' },
            { dueOn: '2027-03-10', amount: '116919' },
          ],
          seenLeft: '1158619',
          seenOwed: '1158619',
        },
      },
    ]);
    expect(await screen.findByText('Đã lưu lịch trả')).toBeTruthy();
  });

  it('leaves out a covered row and starts a part-paid one at its rest', async () => {
    const { server, user } = open({
      path,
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
    await user.click(await button('Sửa lịch'));

    const found = await lines();
    expect(found).toHaveLength(1);
    expect(amountIn(found[0]!).value).toBe('40.000');
    expect((await counter()).textContent).toBe('1 / 24');
    await user.click(await saveButton());

    await noForm();
    expect(server.writes[0]!.body).toEqual({
      entries: [{ dueOn: '2027-02-10', amount: '40000' }],
      seenLeft: '40000',
      seenOwed: '1158619',
    });
  });

  it('adds a line that cannot be saved until it is filled, and deletes one', async () => {
    const { user } = open({ path, view: viewOf(spay()) });
    await user.click(await button('Sửa lịch'));
    await lines();

    await user.click((await inForm()).getByRole('button', { name: 'Thêm kỳ' }));
    expect(await lines()).toHaveLength(4);
    expect((await counter()).textContent).toBe('4 / 24');
    expect((await saveButton()).disabled).toBe(true);

    const removers = (await inForm()).getAllByRole('button', {
      name: 'Xóa kỳ',
    });
    await user.click(removers.at(-1)!);
    expect(await lines()).toHaveLength(3);
    expect((await counter()).textContent).toBe('3 / 24');
    expect((await saveButton()).disabled).toBe(false);
  });

  it('refuses a past date in the editor, and clears the schedule when its row goes', async () => {
    const { server, user } = open({
      path,
      view: viewOf(
        spay({
          nextDueOn: '2026-11-10',
          schedule: [{ dueOn: '2026-11-10', amount: 941_700n, left: 941_700n }],
        }),
      ),
    });
    await user.click(await button('Sửa lịch'));

    expect(
      (await inForm()).getByText('Chọn ngày từ hôm nay trở đi.'),
    ).toBeTruthy();
    expect((await saveButton()).disabled).toBe(true);

    await user.click((await inForm()).getByRole('button', { name: 'Xóa kỳ' }));
    expect((await saveButton()).disabled).toBe(false);
    await user.click(await saveButton());

    await noForm();
    expect(server.writes[0]!.body).toEqual({
      entries: [],
      seenLeft: '941700',
      seenOwed: '1158619',
    });
  });

  it('stops adding at 24 lines', async () => {
    const many = Array.from({ length: 24 }, (_, index) => ({
      dueOn: `${2027 + Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}-10`,
      amount: 100_000n,
      left: 100_000n,
    }));
    const { user } = open({
      path,
      view: viewOf(spay({ owed: 2_400_000n, schedule: many })),
    });
    await user.click(await button('Sửa lịch'));

    expect(await lines()).toHaveLength(24);
    expect(
      (await inForm()).getByText('Tối đa 24 kỳ. 24 / 24').textContent,
    ).toBe('Tối đa 24 kỳ. 24 / 24');
    expect(
      (await inForm()).getByRole<HTMLButtonElement>('button', {
        name: 'Thêm kỳ',
      }).disabled,
    ).toBe(true);
  });

  it('keeps the form and says so when the server refuses the schedule', async () => {
    const { user } = open({
      path,
      view: viewOf(spay()),
      writeAnswer: refused(400, 'VALIDATION_FAILED', 'entries.0.dueOn'),
    });
    await user.click(await button('Sửa lịch'));
    await lines();
    await user.click(await saveButton());

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).not.toBe('');
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect((await saveButton()).disabled).toBe(false);
  });

  it('says that the schedule changed when the server finds it stale (ADR-098)', async () => {
    const { user } = open({
      path,
      view: viewOf(spay()),
      writeAnswer: refused(409, 'CONFLICT', 'schedule'),
    });
    await user.click(await button('Sửa lịch'));
    await lines();
    await user.click(await saveButton());

    expect((await screen.findByRole('alert')).textContent).toBe(
      'Lịch trả vừa thay đổi. Đóng và mở lại để sửa.',
    );
    expect(FORM_COPY.en.scheduleChanged).toBe(
      'The schedule just changed. Close and open it again to edit.',
    );
  });

  it('opens as a sheet on a phone', async () => {
    const { user } = open({ path, view: viewOf(spay()), phone: true });
    await user.click(await button('Sửa lịch'));

    expect(await lines()).toHaveLength(3);
    expect((await inForm()).getByRole('button', { name: 'Hủy' })).toBeTruthy();
  });

  it('starts a payment from the amount of the next row', async () => {
    const { user } = open({ path, view: viewOf(spay()) });
    await user.click(await button('Ghi nhận đã trả'));

    const amount = (await (
      await inForm()
    ).findByLabelText('Số tiền đã trả')) as HTMLInputElement;
    // Not all that the card owes, which is 1.158.619.
    expect(amount.value).toBe('941.700');
  });

  it('starts a payment from what is left of a part-paid row, at most what is owed', async () => {
    const { user } = open({
      path,
      view: viewOf(
        spay({
          owed: 300_000n,
          schedule: [{ dueOn: '2027-01-10', amount: 941_700n, left: 941_700n }],
        }),
      ),
    });
    await user.click(await button('Ghi nhận đã trả'));

    const amount = (await (
      await inForm()
    ).findByLabelText('Số tiền đã trả')) as HTMLInputElement;
    expect(amount.value).toBe('300.000');
  });
});

describe('the Trả sau kind (ADR-076)', () => {
  const later = (changes: Partial<ReturnType<typeof card>> = {}) =>
    card({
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
      rank: 3,
      lastPayment: null,
      ...changes,
    });
  const withLater = () =>
    sampleView({ debts: [...sampleView().debts, later()] });

  it('adds a Trả sau on a new wallet with no limit, then asks for its schedule', async () => {
    const { server, user } = open({ after: withLater() });
    await user.click(await button('Thêm khoản nợ'));
    await pickKind(user, 'Trả sau');

    const dialog = await inForm();
    // A card's fields that a Trả sau does not have.
    for (const label of [
      'Hạn mức thẻ',
      'Ngày sao kê',
      'Bên cho vay',
      'Số tiền vay ban đầu',
    ]) {
      expect(dialog.queryByLabelText(label)).toBeNull();
    }
    expect(
      dialog.getByLabelText<HTMLInputElement>('Lãi suất (%/năm)').value,
    ).toBe('0');
    expect(await optionsOf(user, 'Ví trả sau')).toEqual([
      'Ví trả sau mới',
      'Thẻ chưa dùng',
    ]);
    await type(user, 'Tên khoản nợ', 'Shopee SPayLater');
    await type(user, 'Tên ví trả sau', 'SPayLater');
    await type(user, 'Dư nợ hiện tại (không bắt buộc)', '1.158.619');
    expect(
      dialog.getByLabelText('Trả tối thiểu (không bắt buộc)'),
    ).toBeTruthy();
    await press(user, 'Lưu');

    // The same overlay becomes the schedule editor of the new debt.
    expect(
      await screen.findByRole('dialog', {
        name: 'Sửa lịch trả · Shopee SPayLater',
      }),
    ).toBeTruthy();
    expect(server.writes).toEqual([
      {
        method: 'POST',
        path: '/debts',
        body: {
          kind: 'pay_later',
          name: 'Shopee SPayLater',
          icon: 'card',
          aprBps: 0,
          owed: '1158619',
          newWallet: { name: 'SPayLater' },
        },
      },
    ]);
    // Hủy leaves it with no rows.
    await press(user, 'Hủy');
    await noForm();
    expect(server.writes).toHaveLength(1);
  });

  it('sends a new Trả sau with nothing owed when the field is empty (ADR-099)', async () => {
    const { server, user } = open({ after: withLater() });
    await user.click(await button('Thêm khoản nợ'));
    await pickKind(user, 'Trả sau');
    await type(user, 'Tên khoản nợ', 'Shopee SPayLater');
    await type(user, 'Tên ví trả sau', 'SPayLater');
    expect(
      (await inForm()).getByText(
        'Để trống nếu chưa nợ; khi đó dư nợ là tổng lịch trả bạn nhập.',
      ),
    ).toBeTruthy();
    await press(user, 'Lưu');

    await screen.findByRole('dialog', {
      name: 'Sửa lịch trả · Shopee SPayLater',
    });
    expect(server.writes[0]!.body).toMatchObject({
      kind: 'pay_later',
      owed: '0',
    });
  });

  it('still asks a new card for what it owes', async () => {
    const { server, user } = open();
    await user.click(await button('Thêm khoản nợ'));
    await pickKind(user, 'Thẻ tín dụng');
    const owed = (await inForm()).getByLabelText('Dư nợ hiện tại');
    await press(user, 'Lưu');

    await waitFor(() => expect(owed.getAttribute('aria-invalid')).toBe('true'));
    expect(server.writes).toEqual([]);
  });

  it('takes a free wallet, a minimum and a due day when given', async () => {
    const { server, user } = open({ after: withLater() });
    await user.click(await button('Thêm khoản nợ'));
    await pickKind(user, 'Trả sau');
    await type(user, 'Tên khoản nợ', 'Shopee SPayLater');
    await choose(user, 'Ví trả sau', 'Thẻ chưa dùng');
    expect((await inForm()).queryByLabelText('Tên ví trả sau')).toBeNull();
    await type(user, 'Dư nợ hiện tại (không bắt buộc)', '1.158.619');
    await type(user, /^Trả tối thiểu/, '300k');
    await choose(user, 'Ngày đến hạn', 'Ngày 10');
    await press(user, 'Lưu');

    await screen.findByRole('dialog', {
      name: 'Sửa lịch trả · Shopee SPayLater',
    });
    expect(server.writes[0]!.body).toEqual({
      kind: 'pay_later',
      name: 'Shopee SPayLater',
      icon: 'card',
      aprBps: 0,
      owed: '1158619',
      minPayment: '300000',
      dueDay: 10,
      walletId: SPARE_CARD,
    });
  });

  it('leaves a new card none of its values, and saves the card', async () => {
    const { server, user } = open();
    await user.click(await button('Thêm khoản nợ'));
    await pickKind(user, 'Trả sau');
    await choose(user, 'Ngày phát hành hóa đơn', 'Ngày 24');
    await pickKind(user, 'Thẻ tín dụng');

    const dialog = await inForm();
    expect(dialog.getByLabelText('Hạn mức thẻ')).toBeTruthy();
    expect(await optionsOf(user, 'Ví của thẻ')).toContain('Ví thẻ mới');
    // The 0 that Trả sau filled and its bill day go with it.
    expect(
      dialog.getByLabelText<HTMLInputElement>('Lãi suất (%/năm)').value,
    ).toBe('');
    expect((await dropdown('Ngày sao kê')).textContent).not.toContain(
      'Ngày 24',
    );
    await press(user, 'Lưu');
    expect(
      dialog.getByText(
        'Nhập lãi suất từ 0 đến 100, tối đa 2 chữ số thập phân.',
      ),
    ).toBeTruthy();
    expect(dialog.getByText('Chọn ngày sao kê.')).toBeTruthy();
    expect(server.writes).toEqual([]);

    await type(user, 'Tên khoản nợ', 'Thẻ mới');
    await type(user, 'Tên ví thẻ', 'VIB Platinum');
    await type(user, 'Hạn mức thẻ', '30tr');
    await type(user, 'Dư nợ hiện tại', '6.420.000');
    await type(user, 'Lãi suất (%/năm)', '28');
    await type(user, /^Trả tối thiểu/, '640k');
    await choose(user, 'Ngày sao kê', 'Ngày 20');
    await choose(user, 'Ngày đến hạn', 'Ngày 5');
    await press(user, 'Lưu');

    await noForm();
    expect(server.writes[0]!.body).toMatchObject({
      kind: 'credit_card',
      aprBps: 2800,
      statementDay: 20,
    });
  });

  it('keeps a rate the owner typed when the kind changes', async () => {
    const { user } = open();
    await user.click(await button('Thêm khoản nợ'));
    await pickKind(user, 'Trả sau');
    await type(user, 'Lãi suất (%/năm)', '0');
    await pickKind(user, 'Thẻ tín dụng');

    expect(
      (await inForm()).getByLabelText<HTMLInputElement>('Lãi suất (%/năm)')
        .value,
    ).toBe('0');
  });

  it('keeps a refused Trả sau open, with what was refused', async () => {
    const { server, user } = open({
      writeAnswer: refused(400, 'VALIDATION_FAILED', 'newWallet.name'),
    });
    await user.click(await button('Thêm khoản nợ'));
    await pickKind(user, 'Trả sau');
    await type(user, 'Tên khoản nợ', 'Shopee SPayLater');
    await type(user, 'Tên ví trả sau', 'SPayLater');
    await type(user, 'Dư nợ hiện tại (không bắt buộc)', '1.158.619');
    await press(user, 'Lưu');

    expect(
      await (await inForm()).findByText('Nhập tên ví, không có dấu phẩy.'),
    ).toBeTruthy();
    expect(server.writes).toHaveLength(1);
    expect(screen.queryByRole('dialog', { name: /^Sửa lịch trả/ })).toBeNull();
  });

  it('pays a Trả sau by a transfer, with no category', async () => {
    const { server, user } = open({
      view: withLater(),
      path: `/debts/${id(699)}`,
    });
    await user.click(await button('Ghi nhận đã trả'));

    const dialog = await inForm();
    await dialog.findByLabelText('Số tiền đã trả');
    expect(dialog.queryByRole('button', { name: /^Danh mục chi/ })).toBeNull();
    expect(
      dialog.getByText(
        'Ghi lúc này thành một lần chuyển vào ví trả sau. Sửa được ở trang Giao dịch.',
      ),
    ).toBeTruthy();
    await type(user, 'Số tiền đã trả', '200k');
    await choose(user, 'Trả từ ví', 'Vietcombank');
    await press(user, 'Ghi nhận');

    await noForm();
    expect(server.writes[0]!.body).toEqual({
      amount: '200000',
      walletId: BANK,
    });
  });
});

describe('buying on Trả sau (ADR-077)', () => {
  const later = (changes: Partial<ReturnType<typeof card>> = {}) =>
    card({
      id: id(699),
      kind: 'pay_later',
      name: 'Shopee SPayLater',
      walletId: id(9),
      creditLimit: null,
      owed: 1_158_619n,
      aprBps: 0,
      minPayment: null,
      statementDay: 24,
      dueDay: 10,
      nextDueOn: '2026-12-10',
      percent: 0,
      rank: 1,
      lastPayment: null,
      ...changes,
    });
  const path = `/debts/${id(699)}`;
  const viewOf = (debt: ReturnType<typeof card>) =>
    sampleView({ debts: [debt] });
  const lines = async () =>
    (await inForm()).getAllByRole('group', { name: /^Kỳ \d+$/ });
  const amountIn = (line: HTMLElement) =>
    within(line).getByLabelText<HTMLInputElement>('Số tiền');
  const dateIn = (line: HTMLElement) =>
    within(line).getByRole('button', { name: /^Ngày trả/ }).textContent;
  const saveButton = async () =>
    (await inForm()).getByRole<HTMLButtonElement>('button', { name: 'Lưu' });

  async function startPurchase(user: User) {
    await user.click(await button('Mua trả sau'));
    expect(
      await screen.findByRole('dialog', {
        name: 'Mua trả sau · Shopee SPayLater',
      }),
    ).toBeTruthy();
    await type(user, 'Tên món', 'Tai nghe');
    await choose(user, 'Danh mục', 'Trả nợ');
    await type(user, 'Giá món', '300000');
    await choose(user, 'Số kỳ', '3 kỳ');
  }

  it('dates the installments from the bill day and splits the price', async () => {
    const { user } = open({ path, view: viewOf(later()) });
    await startPurchase(user);

    const found = await lines();
    // Completed on 20/11, before the 24th: the bill of November, due 10/12.
    expect(found.map(dateIn)).toEqual([
      expect.stringContaining('10/12/2026'),
      expect.stringContaining('10/01/2027'),
      expect.stringContaining('10/02/2027'),
    ]);
    expect(found.map((line) => amountIn(line).value)).toEqual([
      '100.000',
      '100.000',
      '100.000',
    ]);
    expect(pageText()).not.toContain('Phí trả góp');
  });

  it('shows the fee, keeps edited amounts, and sends one purchase', async () => {
    const { server, user } = open({ path, view: viewOf(later()) });
    await startPurchase(user);

    for (const line of await lines()) {
      await user.clear(amountIn(line));
      await user.type(amountIn(line), '108850');
    }
    const dialog = await inForm();
    expect(dialog.getByText('Phí trả góp')).toBeTruthy();
    expect(dialog.getByText('26.550 ₫')).toBeTruthy();
    expect(dialog.getByRole('button', { name: /^Danh mục phí/ })).toBeTruthy();

    // A new count keeps what was typed and adds even parts.
    await choose(user, 'Số kỳ', '6 kỳ');
    const six = await lines();
    expect(six.slice(0, 3).map((line) => amountIn(line).value)).toEqual([
      '108.850',
      '108.850',
      '108.850',
    ]);
    await choose(user, 'Số kỳ', '3 kỳ');
    await user.click(await saveButton());

    await noForm();
    expect(server.writes).toEqual([
      {
        method: 'POST',
        path: `/debts/${id(699)}/purchases`,
        body: {
          title: 'Tai nghe',
          categoryId: FOOD,
          feeCategoryId: FOOD,
          price: '300000',
          completedOn: '2026-11-20',
          installments: [
            { dueOn: '2026-12-10', amount: '108850' },
            { dueOn: '2027-01-10', amount: '108850' },
            { dueOn: '2027-02-10', amount: '108850' },
          ],
        },
      },
    ]);
    expect(await screen.findByText('Đã ghi khoản mua trả sau')).toBeTruthy();
  });

  /** Opens a date field, moves to the months named, and picks a day. */
  async function pickDate(
    user: User,
    field: HTMLElement,
    date: string,
    moves: { label: string }[] = [],
  ) {
    await user.click(field);
    for (const { label } of moves) {
      await user.click(screen.getByRole('button', { name: label }));
    }
    const [year, month, day] = date.split('-');
    await user.click(
      screen.getByRole('button', {
        name: new RegExp(`^${day}/${month}/${year}`),
      }),
    );
  }
  const dateField = (line: HTMLElement) =>
    within(line).getByRole('button', { name: /^Ngày trả/ });

  it('recomputes the dates for another completion date, and keeps an edited one', async () => {
    const { server, user } = open({ path, view: viewOf(later()) });
    await startPurchase(user);
    const [, , third] = await lines();
    await pickDate(user, dateField(third!), '2027-02-15');

    // Completed on 20/10, before the 24th: the bill of October, due 10/11.
    await pickDate(
      user,
      (await inForm()).getByRole('button', { name: /^Ngày hoàn thành đơn/ }),
      '2026-10-20',
      [{ label: 'Tháng 10, 2026' }],
    );

    const found = await lines();
    expect(found.map(dateIn)).toEqual([
      expect.stringContaining('10/11/2026'),
      expect.stringContaining('10/12/2026'),
      expect.stringContaining('15/02/2027'),
    ]);
    // The first date has passed: said, and nothing can be saved.
    expect(
      within(found[0]!).getByText('Chọn ngày từ hôm nay trở đi.'),
    ).toBeTruthy();
    expect((await saveButton()).disabled).toBe(true);
    expect(server.writes).toEqual([]);
  });

  it('says when two installments share a date', async () => {
    const { server, user } = open({ path, view: viewOf(later()) });
    await startPurchase(user);
    const [, second] = await lines();
    await pickDate(user, dateField(second!), '2026-12-10', [
      { label: 'Tháng 12, 2026' },
    ]);

    const found = await lines();
    expect(found.map(dateIn).slice(0, 2)).toEqual([
      expect.stringContaining('10/12/2026'),
      expect.stringContaining('10/12/2026'),
    ]);
    expect(
      within(found[1]!).getByText('Ngày này đã có trong đơn.'),
    ).toBeTruthy();
    expect(
      within(found[0]!).queryByText('Ngày này đã có trong đơn.'),
    ).toBeNull();
    expect((await saveButton()).disabled).toBe(true);
    expect(server.writes).toEqual([]);
  });

  it('refuses installments below the price', async () => {
    const { server, user } = open({ path, view: viewOf(later()) });
    await startPurchase(user);
    const [first] = await lines();
    await user.clear(amountIn(first!));
    await user.type(amountIn(first!), '50000');

    expect(
      (await inForm()).getByText('Tổng các kỳ phải ít nhất bằng giá món.'),
    ).toBeTruthy();
    expect((await saveButton()).disabled).toBe(true);
    expect(server.writes).toEqual([]);
  });

  it('says that a refused schedule passes a cap', async () => {
    const { server, user } = open({
      path,
      view: viewOf(later()),
      writeAnswer: refused(400, 'VALIDATION_FAILED', 'installments'),
    });
    await startPurchase(user);
    await user.click(await saveButton());

    expect(
      await (
        await inForm()
      ).findByText(
        'Không thêm được các kỳ vào lịch: lịch tối đa 24 kỳ, mỗi kỳ và phí không vượt số tiền tối đa.',
      ),
    ).toBeTruthy();
    expect(pageText()).not.toContain('Tổng các kỳ phải ít nhất bằng giá món.');
    expect(server.writes).toHaveLength(1);
  });

  /** What a dropdown says is wrong with it, if anything. */
  const errorOf = async (label: string) => {
    const described = (await dropdown(label)).getAttribute('aria-describedby');
    return described ? document.getElementById(described)?.textContent : null;
  };

  it('shows a refused fee category on it, until it changes', async () => {
    const { user } = open({
      path,
      view: viewOf(later()),
      writeAnswer: refused(400, 'VALIDATION_FAILED', 'feeCategoryId'),
    });
    await startPurchase(user);
    for (const line of await lines()) {
      await user.clear(amountIn(line));
      await user.type(amountIn(line), '108850');
    }
    await user.click(await saveButton());

    await waitFor(async () =>
      expect(await errorOf('Danh mục phí')).toBe('Chọn danh mục chi.'),
    );
    // The item's own dropdown, not the fee's.
    expect(await errorOf('Danh mục(?! phí)')).toBeNull();
    await choose(user, 'Danh mục phí', 'Mua sắm');
    expect(await errorOf('Danh mục phí')).toBeNull();
    expect(pageText()).not.toContain('Chọn danh mục chi.');
  });

  it('says that the wallet of a Trả sau is archived, to a purchase or a payment', async () => {
    const archived = refused(409, 'CONFLICT', 'card');
    const { user } = open({
      path,
      view: viewOf(later()),
      writeAnswer: archived,
    });
    await startPurchase(user);
    await user.click(await saveButton());
    const words = 'Ví trả sau đã lưu trữ. Khôi phục ví rồi ghi nhận lại.';
    expect(await (await inForm()).findByText(words)).toBeTruthy();
    await press(user, 'Hủy');
    await noForm();

    await user.click(await button('Ghi nhận đã trả'));
    await type(user, 'Số tiền đã trả', '200k');
    await choose(user, 'Trả từ ví', 'Vietcombank');
    await press(user, 'Ghi nhận');
    expect(await (await inForm()).findByText(words)).toBeTruthy();
  });

  it('keeps the words of a card for its archived wallet', async () => {
    const { user } = open({ writeAnswer: refused(409, 'CONFLICT', 'card') });
    await user.click(await button('Ghi nhận đã trả'));
    await (await inForm()).findByLabelText('Số tiền đã trả');
    await press(user, 'Ghi nhận');

    expect(
      await (
        await inForm()
      ).findByText('Ví của thẻ đã lưu trữ. Khôi phục ví rồi ghi nhận lại.'),
    ).toBeTruthy();
  });

  it('asks for the dates without a bill day', async () => {
    const { user } = open({
      path,
      view: viewOf(
        later({ statementDay: null, dueDay: null, nextDueOn: null }),
      ),
    });
    await startPurchase(user);

    expect((await lines()).map(dateIn)).toEqual([
      expect.not.stringMatching(/\d\d\/\d\d\/\d{4}/),
      expect.not.stringMatching(/\d\d\/\d\d\/\d{4}/),
      expect.not.stringMatching(/\d\d\/\d\d\/\d{4}/),
    ]);
    expect(
      (await inForm()).getByText(
        'Chọn ngày phát hành hóa đơn ở Sửa khoản nợ để tự tính ngày.',
      ),
    ).toBeTruthy();
    expect((await saveButton()).disabled).toBe(true);
  });

  it('offers no purchase to a member', async () => {
    open({ path, view: viewOf(later()), role: 'member' });
    await screen.findByRole('heading', { level: 1, name: 'Shopee SPayLater' });
    expect(screen.queryByRole('button', { name: 'Mua trả sau' })).toBeNull();
  });

  it('offers no purchase on a card', async () => {
    open({ path: `/debts/${id(601)}` });
    await screen.findByRole('heading', { level: 1, name: 'Thẻ tín dụng VIB' });
    expect(screen.queryByRole('button', { name: 'Mua trả sau' })).toBeNull();
  });

  it('takes a bill day on a new Trả sau, which sets its due day', async () => {
    const { server, user } = open({
      after: sampleView({ debts: [...sampleView().debts, later()] }),
    });
    await user.click(await button('Thêm khoản nợ'));
    await pickKind(user, 'Trả sau');
    expect(await optionsOf(user, 'Ngày phát hành hóa đơn')).toEqual([
      'Không có',
      'Ngày 14',
      'Ngày 24',
    ]);
    await choose(user, 'Ngày phát hành hóa đơn', 'Ngày 24');
    const due = await dropdown('Ngày đến hạn');
    expect(due.textContent).toContain('Ngày 10');
    expect(due.disabled).toBe(true);
    expect(
      (await inForm()).getByText('Theo ngày phát hành hóa đơn'),
    ).toBeTruthy();
    await type(user, 'Tên khoản nợ', 'Shopee SPayLater');
    await type(user, 'Tên ví trả sau', 'SPayLater');
    await type(user, 'Dư nợ hiện tại (không bắt buộc)', '1.158.619');
    await press(user, 'Lưu');

    await screen.findByRole('dialog', {
      name: 'Sửa lịch trả · Shopee SPayLater',
    });
    expect(server.writes[0]!.body).toEqual({
      kind: 'pay_later',
      name: 'Shopee SPayLater',
      icon: 'card',
      aprBps: 0,
      owed: '1158619',
      statementDay: 24,
      newWallet: { name: 'SPayLater' },
    });
  });

  it('clears the bill day of a Trả sau, and keeps its due day', async () => {
    const { server, user } = open({ path, view: viewOf(later()) });
    await user.click(await button('Sửa khoản nợ'));
    await choose(user, 'Ngày phát hành hóa đơn', 'Không có');
    expect((await dropdown('Ngày đến hạn')).disabled).toBe(false);
    await press(user, 'Lưu');

    await noForm();
    expect(server.writes[0]!.body).toEqual({ statementDay: null });
  });
});
