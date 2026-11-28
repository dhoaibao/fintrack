import {
  parseWithRules,
  quickAddParseSchema,
  type TransactionWire,
} from '@fintrack/shared';
import { onlineManager, QueryClient } from '@tanstack/react-query';
import { createMemoryHistory } from '@tanstack/react-router';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { App } from '../app.js';
import { getTodayIsoDate } from '../lib/date.js';
import { createAppRouter } from '../routes.js';

const id = (n: number) =>
  `abcdef00-0000-4000-8000-${String(n).padStart(12, '0')}`;
const WS_ID = id(100);
const PARSE_ID = id(200);
const TIMEZONE = 'Asia/Ho_Chi_Minh';

const wallets = [
  { id: id(1), type: 'cash', name: 'Tiền mặt' },
  { id: id(2), type: 'ewallet', name: 'MoMo' },
].map((wallet) => ({
  ...wallet,
  openingBalance: '0',
  creditLimit: null,
  balance: '0',
}));

const categories = [
  { id: id(11), name: 'Cà phê', kind: 'expense', icon: 'coffee' },
  { id: id(12), name: 'Di chuyển', kind: 'expense', icon: 'car' },
  { id: id(13), name: 'Lương', kind: 'income', icon: 'briefcase' },
].map((category) => ({ ...category, parentId: null, colorToken: 'amber' }));

const COFFEE = id(11);
const TRANSPORT = id(12);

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

type Answer = (signal?: AbortSignal | null) => Response | Promise<Response>;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status });
const apiError = (code: string, status: number) =>
  json({ code, message: code }, status);

interface SentItem {
  index: number;
  option: number | null;
  kind: string;
  amount: string;
  title: string | null;
  categoryId: string;
  walletId: string;
  occurredAt: string;
  split: { totalAmount: string; peopleCount: number } | null;
}

/**
 * The API as quick add sees it. It parses with the real rule engine, with "cf"
 * as the only learned words.
 */
function createServer() {
  const server = {
    parsed: [] as string[],
    saved: [] as { learn: boolean; items: SentItem[] }[],
    undone: 0,
    transactions: [] as TransactionWire[],
    /** Answers that replace the usual ones, the first one first. */
    parseAnswers: [] as Answer[],
    saveAnswers: [] as Answer[],
    /** While set, the reads of the lists get no answer. */
    holdReads: false,

    parseResponse(text: string) {
      const today = getTodayIsoDate(TIMEZONE);
      const parsed = parseWithRules(text, {
        today,
        wallets,
        categories: categories as { id: string; kind: 'expense' }[],
        merchantRules: [{ pattern: 'cf', categoryId: COFFEE, walletId: null }],
      });
      const texts = text.split(/,|\n/).map((part) => part.trim());
      return json(
        z.encode(quickAddParseSchema, {
          id: PARSE_ID,
          items: parsed.map((item, index) => ({
            text: texts[index]!,
            parsed: item,
          })),
        }),
        201,
      );
    },

    fetch: async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = input.toString();
      const method = init?.method ?? 'GET';
      const body = init?.body ? JSON.parse(init.body as string) : null;
      const base = `/api/workspaces/${WS_ID}`;
      if (url === '/api/workspaces') {
        return json({
          workspaces: [
            {
              id: WS_ID,
              name: 'Cá nhân',
              currency: 'VND',
              timezone: TIMEZONE,
              monthStartDay: 1,
              role: 'owner',
            },
          ],
        });
      }
      const read = method === 'GET' && !url.endsWith('/categories');
      if (server.holdReads && read) return new Promise<Response>(() => {});
      if (url === `${base}/wallets`) return json({ wallets });
      if (url === `${base}/categories`) return json({ categories });
      if (url === `${base}/overview`) {
        return json({
          totalAssets: '0',
          monthIncome: '0',
          monthExpense: '0',
          todayTransactions: [],
        });
      }
      if (url === `${base}/quick-add/parses`) {
        server.parsed.push(body.text);
        const answer = server.parseAnswers.shift();
        return answer ? answer() : server.parseResponse(body.text);
      }
      if (url === `${base}/quick-add/parses/${PARSE_ID}/save`) {
        server.saved.push(body);
        const answer = server.saveAnswers.shift();
        if (answer) return answer(init?.signal);
        server.transactions = (body.items as SentItem[]).map((item) => ({
          id: id(300 + item.index),
          kind: item.kind as 'expense',
          amount: item.amount,
          walletId: item.walletId,
          toWalletId: null,
          categoryId: item.categoryId,
          occurredAt: `${item.occurredAt}T05:00:00.000Z`,
          title: item.title,
          note: null,
          split: item.split && { ...item.split, myShare: item.amount },
          source: 'quick_add',
        }));
        return json({ transactions: server.transactions }, 201);
      }
      if (url === `${base}/quick-add/parses/${PARSE_ID}/undo`) {
        server.undone += 1;
        server.transactions = [];
        return new Response(null, { status: 204 });
      }
      if (url.startsWith(`${base}/transactions/`)) {
        if (method === 'DELETE') {
          server.transactions = [];
          return new Response(null, { status: 204 });
        }
        if (url.endsWith('/undo')) return apiError('CONFLICT', 409);
      }
      if (url.startsWith(`${base}/transactions`)) {
        const day = server.transactions[0]?.occurredAt.slice(0, 10);
        return json({
          days: day
            ? [
                {
                  date: day,
                  income: '0',
                  expense: '0',
                  transactions: server.transactions,
                },
              ]
            : [],
        });
      }
      return apiError('NOT_FOUND', 404);
    },
  };
  return server;
}

let server: ReturnType<typeof createServer>;

beforeEach(() => {
  server = createServer();
  vi.stubGlobal('fetch', vi.fn(server.fetch));
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function renderApp(path = '/') {
  const router = createAppRouter(
    createMemoryHistory({ initialEntries: [path] }),
  );
  render(
    <App
      router={router}
      queryClient={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    />,
  );
  return router;
}

const dialog = () => screen.getByRole('dialog');
const field = () =>
  within(dialog()).getByRole<HTMLTextAreaElement>('textbox', {
    name: 'Câu cần nhập',
  });
const button = (name: string | RegExp) =>
  within(dialog()).getByRole<HTMLButtonElement>('button', { name });
const card = (name: string) =>
  within(within(dialog()).getByRole('listitem', { name }));

/** Opens S02 from the hero and waits until it can parse. */
async function openQuickAdd(user: UserEvent) {
  await user.click(await screen.findByRole('button', { name: 'Nhập AI' }));
  return screen.findByRole('dialog', { name: 'Nhập nhanh bằng AI' });
}

async function parseSentence(user: UserEvent, text: string) {
  await openQuickAdd(user);
  await user.type(field(), text);
  const parseButton = button('Phân tích');
  await waitFor(() => expect(parseButton.disabled).toBe(false));
  await user.click(parseButton);
  await within(dialog()).findByRole('list');
}

async function pickCategory(user: UserEvent, item: string, category: string) {
  await user.selectOptions(
    card(item).getByRole('combobox', { name: 'Danh mục' }),
    category,
  );
}

describe('opening and parsing (AC-1)', () => {
  it('sends nothing while typing, and one parse for each shortcut', async () => {
    const user = userEvent.setup();
    renderApp();
    await openQuickAdd(user);
    expect(document.activeElement).toBe(field());

    await user.type(field(), 'cf 35k{Enter}grab 52k momo');
    expect(server.parsed).toEqual([]);
    const hint = button('⌘ ↵ để phân tích');
    await waitFor(() => expect(hint.disabled).toBe(false));

    await user.keyboard('{Control>}{Enter}{/Control}');
    await within(dialog()).findByRole('list');
    expect(server.parsed).toEqual(['cf 35k\ngrab 52k momo']);

    await user.click(field());
    await user.keyboard('{Meta>}{Enter}{/Meta}');
    await waitFor(() => expect(server.parsed).toHaveLength(2));
    await within(dialog()).findByRole('list');
    await user.click(button('⌘ ↵ để phân tích'));
    await waitFor(() => expect(server.parsed).toHaveLength(3));
  });

  it('keeps the field editable while parsing, and takes only the latest answer', async () => {
    const user = userEvent.setup();
    renderApp();
    await openQuickAdd(user);
    let release: (response: Response) => void = () => {};
    server.parseAnswers.push(
      () => new Promise<Response>((resolve) => (release = resolve)),
    );
    await user.type(field(), 'cf 35k');
    await waitFor(() => expect(button('Phân tích').disabled).toBe(false));
    await user.keyboard('{Control>}{Enter}{/Control}');
    expect(await within(dialog()).findByText('Đang phân tích…')).toBeTruthy();

    await user.type(field(), '0');
    expect(field().value).toBe('cf 35k0');
    await user.keyboard('{Control>}{Enter}{/Control}');
    await within(dialog()).findByRole('list');
    release(server.parseResponse('grab 52k, cf 1k'));
    // Long enough for the late answer to be read, if it were taken.
    await new Promise((resolve) => setTimeout(resolve, 50));

    await waitFor(() => expect(server.parsed).toHaveLength(2));
    expect(within(dialog()).getAllByRole('listitem')).toHaveLength(1);
    expect(within(dialog()).queryByText('từ “grab 52k”')).toBeNull();
  });

  it('opens when the Add button is held, and the form when it is tapped', async () => {
    const user = userEvent.setup();
    renderApp('/budget');
    const addButton = await screen.findByTitle('Bấm giữ để nhập nhanh');

    await user.click(addButton);
    expect(
      await screen.findByRole('dialog', { name: 'Thêm giao dịch' }),
    ).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Hủy' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    fireEvent.pointerDown(addButton, { button: 0 });
    await screen.findByRole(
      'dialog',
      { name: 'Nhập nhanh bằng AI' },
      { timeout: 2000 },
    );
    fireEvent.pointerUp(addButton, { button: 0 });
    // The click that ends the hold opens nothing more.
    fireEvent.click(addButton, { detail: 1 });

    expect(screen.queryByText('Thêm giao dịch', { selector: 'h2' })).toBeNull();
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
  });
});

describe('items (AC-2, AC-3)', () => {
  it('labels each item, and drops the label once the user completes it', async () => {
    const user = userEvent.setup();
    renderApp();
    await parseSentence(user, 'cf 35k, trà 5k');

    expect(card('cf').getByText('Chắc chắn 100%')).toBeTruthy();
    expect(card('trà').getByText('Cần bạn xác nhận')).toBeTruthy();
    expect(button('Lưu 2 giao dịch').disabled).toBe(true);
    expect(within(dialog()).getByText('+1 khoản chờ chọn')).toBeTruthy();

    await pickCategory(user, 'trà', COFFEE);

    expect(card('trà').queryByText('Cần bạn xác nhận')).toBeNull();
    expect(button('Lưu 2 giao dịch').disabled).toBe(false);
  });

  it('fills an item from the chosen option and sends it', async () => {
    const user = userEvent.setup();
    renderApp();
    await parseSentence(user, 'cf 35k, lẩu 420k chia 4');
    await pickCategory(user, 'lẩu', COFFEE);
    expect(
      within(dialog()).getByText('Chọn một đáp án là lưu được cả 2.'),
    ).toBeTruthy();
    expect(card('lẩu').getByText('“chia 4” nghĩa là gì?')).toBeTruthy();

    const share = card('lẩu').getByRole('button', {
      name: 'Phần tôi 105.000 ₫',
    });
    await user.click(share);

    expect(share.getAttribute('aria-pressed')).toBe('true');
    expect(
      card('lẩu').getByRole('button', { name: 'Sửa số tiền' }).textContent,
    ).toContain('105.000');
    await user.click(button('Lưu 2 giao dịch'));
    await waitFor(() => expect(server.saved).toHaveLength(1));
    expect(server.saved[0]!.items[1]).toMatchObject({
      index: 1,
      option: 0,
      amount: '105000',
      title: 'lẩu',
      split: { totalAmount: '420000', peopleCount: 4 },
    });
  });

  it('never saves an amount that is not the one on the screen', async () => {
    const user = userEvent.setup();
    renderApp();
    await parseSentence(user, 'cf 35k');

    await user.click(card('cf').getByRole('button', { name: 'Sửa số tiền' }));
    const amount = card('cf').getByRole('textbox', { name: 'Số tiền' });
    await user.clear(amount);
    await user.type(amount, '40 nghìn');
    expect(card('cf').getByRole('alert').textContent).toContain(
      'Số tiền chưa đúng',
    );
    expect(button('Lưu 1 giao dịch').disabled).toBe(true);
    await user.tab();
    expect(card('cf').getByRole('textbox', { name: 'Số tiền' })).toBeTruthy();

    await user.clear(card('cf').getByRole('textbox', { name: 'Số tiền' }));
    await user.type(
      card('cf').getByRole('textbox', { name: 'Số tiền' }),
      '40k{Enter}',
    );
    await user.click(button('Lưu 1 giao dịch'));
    await waitFor(() => expect(server.saved).toHaveLength(1));
    expect(server.saved[0]!.items[0]).toMatchObject({ amount: '40000' });
  });

  it('refuses a share above its total, and drops the split of an income', async () => {
    const user = userEvent.setup();
    renderApp();
    await parseSentence(user, 'lẩu 420k chia 4');
    await pickCategory(user, 'lẩu', COFFEE);
    await user.click(
      card('lẩu').getByRole('button', { name: 'Phần tôi 105.000 ₫' }),
    );
    await user.click(card('lẩu').getByRole('button', { name: 'Sửa số tiền' }));
    const amount = card('lẩu').getByRole('textbox', { name: 'Số tiền' });
    await user.clear(amount);
    await user.type(amount, '500k');
    expect(card('lẩu').getByRole('alert').textContent).toContain(
      'không được vượt quá tổng chia tiền',
    );
    expect(button('Lưu 1 giao dịch').disabled).toBe(true);

    await pickCategory(user, 'lẩu', id(13));

    await user.click(button('Lưu 1 giao dịch'));
    await waitFor(() => expect(server.saved).toHaveLength(1));
    expect(server.saved[0]!.items[0]).toMatchObject({
      kind: 'income',
      amount: '500000',
      split: null,
    });
  });

  it('sends the items that are left, with their wallet and date', async () => {
    const user = userEvent.setup();
    renderApp();
    await parseSentence(user, 'cf 35k, trà 5k, grab 52k momo');

    await user.click(card('trà').getByRole('button', { name: 'Bỏ khoản này' }));
    await pickCategory(user, 'grab', TRANSPORT);
    await user.selectOptions(
      card('cf').getByRole('combobox', { name: 'Ví' }),
      id(2),
    );
    fireEvent.change(card('cf').getByLabelText('Ngày'), {
      target: { value: '2026-01-31' },
    });
    expect(card('cf').getByText('31/01/2026')).toBeTruthy();
    await user.click(
      within(dialog()).getByRole('checkbox', { name: /Ghi nhớ cách tôi sửa/ }),
    );
    await user.click(button('Lưu 2 giao dịch'));

    await waitFor(() => expect(server.saved).toHaveLength(1));
    expect(server.saved[0]).toMatchObject({
      learn: false,
      items: [
        { index: 0, walletId: id(2), occurredAt: '2026-01-31' },
        { index: 2, walletId: id(2), categoryId: TRANSPORT },
      ],
    });
  });

  it('keeps the only item, and learns unless told not to', async () => {
    const user = userEvent.setup();
    renderApp();
    await parseSentence(user, 'cf 35k');

    expect(
      card('cf').queryByRole('button', { name: 'Bỏ khoản này' }),
    ).toBeNull();
    await user.click(button('Lưu 1 giao dịch'));

    await waitFor(() => expect(server.saved).toHaveLength(1));
    expect(server.saved[0]!.learn).toBe(true);
  });
});

describe('after saving (AC-4)', () => {
  it('shows the new rows with their badge, and undoes them', async () => {
    const user = userEvent.setup();
    const router = renderApp();
    await parseSentence(user, 'cf 35k');
    await user.click(button('Lưu 1 giao dịch'));

    expect(await screen.findByText('Đã lưu 1 giao dịch')).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(router.state.location.pathname).toBe('/transactions');
    const row = (await screen.findAllByText('AI'))[0]!.closest('button')!;
    expect(row.getAttribute('data-new')).toBe('true');
    expect(screen.queryByText(/Lọ /)).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Hoàn tác' }));

    expect(await screen.findByText('Đã hoàn tác 1 giao dịch')).toBeTruthy();
    expect(server.undone).toBe(1);
    await waitFor(() => expect(screen.queryAllByText('AI')).toEqual([]));
  });

  it('offers the undo, and confirms it, while the lists still load', async () => {
    const user = userEvent.setup();
    renderApp();
    await parseSentence(user, 'cf 35k');
    server.holdReads = true;

    await user.click(button('Lưu 1 giao dịch'));

    expect(await screen.findByText('Đã lưu 1 giao dịch')).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Hoàn tác' }));
    expect(await screen.findByText('Đã hoàn tác 1 giao dịch')).toBeTruthy();
    expect(server.undone).toBe(1);
  });

  it('closes S02 when the parse had been saved before', async () => {
    const user = userEvent.setup();
    renderApp();
    await parseSentence(user, 'cf 35k');
    server.saveAnswers.push(() => apiError('CONFLICT', 409));

    await user.click(button('Lưu 1 giao dịch'));

    expect(
      await screen.findByText('Lần nhập này đã được lưu trước đó'),
    ).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('explains a restore that the undo of the entry ruled out', async () => {
    const user = userEvent.setup();
    renderApp();
    await parseSentence(user, 'cf 35k');
    await user.click(button('Lưu 1 giao dịch'));
    const row = (await screen.findAllByText('AI'))[0]!.closest('button')!;
    await user.click(row);
    await user.click(
      await screen.findByRole('button', { name: 'Xóa giao dịch' }),
    );
    await screen.findByText(/Đã xóa/);
    const undoButtons = screen.getAllByRole('button', { name: 'Hoàn tác' });

    // The newest toast is the one of the delete.
    await user.click(undoButtons.at(-1)!);

    expect(await screen.findByText('Không thể khôi phục')).toBeTruthy();
    expect(
      screen.getByText('Khoản này đã bị xóa khi hoàn tác cả lần nhập nhanh.'),
    ).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Tải lại' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Thử lại' })).toBeNull();
  });
});

describe('states and errors (AC-5)', () => {
  it('does not claim AI, and offers no way to connect one yet', async () => {
    const user = userEvent.setup();
    renderApp();
    await openQuickAdd(user);

    expect(within(dialog()).getByText('Chưa kết nối AI')).toBeTruthy();
    expect(dialog().textContent).not.toContain('API key');
    expect(
      within(dialog()).queryByRole('button', { name: /nhà cung cấp/ }),
    ).toBeNull();
    expect(button('Nhập bằng giọng nói · Sắp có').disabled).toBe(true);
    expect(button('Quét hóa đơn · Sắp có').disabled).toBe(true);

    await user.click(button('xăng 80k'));
    expect(field().value).toBe('xăng 80k');
    expect(server.parsed).toEqual([]);
    await waitFor(() => expect(button('Phân tích').disabled).toBe(false));
    await user.click(button('Phân tích'));

    expect(
      await within(dialog()).findByText('Tách được 1 giao dịch'),
    ).toBeTruthy();
    expect(within(dialog()).getByText(/^Bộ quy tắc · /)).toBeTruthy();
    expect(dialog().textContent).not.toMatch(/AI tách|Claude/);
    expect(dialog().textContent).not.toContain('khoản đã chắc');
  });

  it.each<[string, Answer, string]>([
    [
      'too many requests',
      () => apiError('RATE_LIMITED', 429),
      'Bạn thao tác quá nhanh.',
    ],
    [
      'no connection',
      () => Promise.reject(new TypeError('Failed to fetch')),
      'Không kết nối được. Kiểm tra mạng rồi thử lại.',
    ],
  ])('keeps the text after %s, and can retry', async (_case, answer, shown) => {
    const user = userEvent.setup();
    renderApp();
    await openQuickAdd(user);
    server.parseAnswers.push(answer);
    await user.type(field(), 'cf 35k');
    await waitFor(() => expect(button('Phân tích').disabled).toBe(false));
    await user.click(button('Phân tích'));

    const alert = await within(dialog()).findByRole('alert');
    expect(alert.textContent).toContain(shown);
    expect(field().value).toBe('cf 35k');

    await user.click(within(alert).getByRole('button', { name: 'Thử lại' }));
    await within(dialog()).findByRole('list');
    expect(within(dialog()).queryByRole('alert')).toBeNull();
  });

  it('does not send more than it may', async () => {
    const user = userEvent.setup();
    renderApp();
    await openQuickAdd(user);
    fireEvent.change(field(), { target: { value: 'a'.repeat(501) } });
    await waitFor(() => expect(button('Phân tích').disabled).toBe(false));

    await user.click(button('Phân tích'));

    expect(within(dialog()).getByRole('alert').textContent).toContain(
      'tối đa 500 ký tự và 20 khoản',
    );
    expect(server.parsed).toEqual([]);
  });

  it('keeps the edits after a refused save, and can go on editing', async () => {
    const user = userEvent.setup();
    renderApp();
    await parseSentence(user, 'trà 5k');
    await pickCategory(user, 'trà', COFFEE);
    server.saveAnswers.push(() => apiError('VALIDATION_FAILED', 400));

    await user.click(button('Lưu 1 giao dịch'));

    const alert = await within(dialog()).findByRole('alert');
    expect(alert.textContent).toBe('Vui lòng kiểm tra lại thông tin vừa nhập.');
    expect(button('⌘ ↵ để phân tích').disabled).toBe(false);
    await pickCategory(user, 'trà', TRANSPORT);
    await user.click(button('Lưu 1 giao dịch'));
    await waitFor(() => expect(server.saved).toHaveLength(2));
    expect(server.saved[1]!.items[0]).toMatchObject({ categoryId: TRANSPORT });
  });

  it.each<[string, Answer]>([
    ['no answer', () => Promise.reject(new TypeError('Failed to fetch'))],
    ['a server error', () => apiError('INTERNAL_ERROR', 500)],
  ])(
    'only saves the same parse again after %s, also when reopened',
    async (_case, answer) => {
      const user = userEvent.setup();
      renderApp();
      await parseSentence(user, 'trà 5k');
      await pickCategory(user, 'trà', COFFEE);
      server.saveAnswers.push(answer);
      await user.click(button('Lưu 1 giao dịch'));
      expect(
        (await within(dialog()).findByRole('alert')).textContent,
      ).toContain('Chưa rõ đã lưu hay chưa.');

      const locked = () => {
        expect(button('⌘ ↵ để phân tích').disabled).toBe(true);
        expect(
          card('trà')
            .getByRole('combobox', { name: 'Danh mục' })
            .matches(':disabled'),
        ).toBe(true);
      };
      locked();
      await user.click(button('Đóng'));
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
      await openQuickAdd(user);
      expect(field().value).toBe('trà 5k');
      locked();
      await user.type(field(), '0');
      await user.keyboard('{Control>}{Enter}{/Control}');
      expect(server.parsed).toHaveLength(1);

      // A refusal that says nothing about the first try changes nothing.
      server.saveAnswers.push(() => apiError('UNAUTHORIZED', 401));
      await user.click(button('Lưu 1 giao dịch'));
      await waitFor(() => expect(server.saved).toHaveLength(2));
      await waitFor(locked);

      server.saveAnswers.push(() => apiError('CONFLICT', 409));
      await user.click(button('Lưu 1 giao dịch'));

      expect(
        await screen.findByText('Lần nhập này đã được lưu trước đó'),
      ).toBeTruthy();
      expect(server.saved).toHaveLength(3);
      expect(server.saved[2]).toEqual(server.saved[0]);
      await user.click(screen.getByRole('button', { name: 'Hoàn tác' }));
      await waitFor(() => expect(server.undone).toBe(1));
    },
  );

  it('sends a save while offline, so that it fails where it can be seen', async () => {
    const user = userEvent.setup();
    renderApp();
    await parseSentence(user, 'cf 35k');
    server.saveAnswers.push(() => Promise.reject(new TypeError('offline')));
    onlineManager.setOnline(false);
    try {
      await user.click(button('Lưu 1 giao dịch'));

      expect(
        (await within(dialog()).findByRole('alert')).textContent,
      ).toContain('Không kết nối được.');
      expect(server.saved).toHaveLength(1);
      await user.click(button('Đóng'));
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    } finally {
      onlineManager.setOnline(true);
    }
  });

  it('gives up on a save that gets no answer, and can send it again', async () => {
    const giveUp = new AbortController();
    const timeout = vi
      .spyOn(AbortSignal, 'timeout')
      .mockReturnValue(giveUp.signal);
    const user = userEvent.setup();
    renderApp();
    await parseSentence(user, 'cf 35k');
    // Like fetch: silent until the signal aborts, then rejects with its reason.
    server.saveAnswers.push(
      (signal) =>
        new Promise<Response>((_resolve, reject) => {
          signal?.addEventListener('abort', () => reject(signal.reason));
        }),
    );
    await user.click(button('Lưu 1 giao dịch'));
    await waitFor(() => expect(server.saved).toHaveLength(1));
    expect(timeout).toHaveBeenCalledWith(20_000);

    giveUp.abort(new DOMException('timed out', 'TimeoutError'));

    expect((await within(dialog()).findByRole('alert')).textContent).toContain(
      'Không kết nối được. Kiểm tra mạng rồi thử lại. Chưa rõ',
    );
    timeout.mockRestore();
    await user.click(button('Lưu 1 giao dịch'));
    expect(await screen.findByText('Đã lưu 1 giao dịch')).toBeTruthy();
    expect(server.saved[1]).toEqual(server.saved[0]);
  });

  it.each<[string, string, string]>([
    ['a parse pressed right after Save', 'Lưu 1 giao dịch', '⌘ ↵ để phân tích'],
    [
      'a Save pressed right after a parse',
      '⌘ ↵ để phân tích',
      'Lưu 1 giao dịch',
    ],
  ])('retries what was sent after %s', async (_case, first, second) => {
    const user = userEvent.setup();
    renderApp();
    await parseSentence(user, 'cf 35k');
    let release: (response: Response) => void = () => {};
    server.parseAnswers.push(
      () => new Promise<Response>((resolve) => (release = resolve)),
    );
    server.saveAnswers.push(() => Promise.reject(new TypeError('lost')));
    const [one, two] = [button(first), button(second)];

    // Both before the screen is drawn again.
    act(() => {
      one.click();
      two.click();
    });

    await within(dialog()).findByRole('alert');
    // An answer to the parse that comes now changes nothing.
    release(server.parseResponse('grab 52k, cf 1k'));
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(within(dialog()).getAllByRole('listitem')).toHaveLength(1);
    await user.click(button('Lưu 1 giao dịch'));
    await waitFor(() => expect(server.saved).toHaveLength(2));
    expect(server.saved[1]).toEqual(server.saved[0]);
  });

  it('says when the results are of an earlier sentence', async () => {
    const user = userEvent.setup();
    renderApp();
    await parseSentence(user, 'cf 35k');
    const warning = 'Câu đã sửa. Kết quả bên dưới là của câu trước.';
    expect(within(dialog()).queryByText(warning)).toBeNull();
    expect(within(dialog()).queryByText('Chưa kết nối AI')).toBeNull();

    await user.type(field(), '0');

    expect(within(dialog()).getByText(warning)).toBeTruthy();
    expect(button('Lưu 1 giao dịch').disabled).toBe(false);
    await user.type(field(), '{Backspace} ');
    expect(within(dialog()).queryByText(warning)).toBeNull();
  });

  it('keeps an unsaved sentence when it is closed and opened again', async () => {
    const user = userEvent.setup();
    renderApp();
    await openQuickAdd(user);
    await user.type(field(), 'cf 35k');
    await user.click(button('Đóng'));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    await openQuickAdd(user);

    expect(field().value).toBe('cf 35k');
  });
});

describe('on mobile (AC-2)', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn((query: string) => ({
        matches: query.includes('max-width'),
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
      })),
    );
  });

  it('marks results of a sentence edited while it was being parsed', async () => {
    const user = userEvent.setup();
    renderApp();
    await openQuickAdd(user);
    let release: (response: Response) => void = () => {};
    server.parseAnswers.push(
      () => new Promise<Response>((resolve) => (release = resolve)),
    );
    await user.type(field(), 'cf 35k');
    await waitFor(() => expect(button('Phân tích').disabled).toBe(false));
    await user.click(button('Phân tích'));
    await within(dialog()).findByText('Đang phân tích…');
    await user.type(field(), '0');

    release(server.parseResponse('cf 35k'));

    await within(dialog()).findByRole('list');
    expect(
      within(dialog()).getByText(
        'Câu đã sửa. Kết quả bên dưới là của câu trước.',
      ),
    ).toBeTruthy();
  });

  it('shows the items to confirm first, and goes back with the text kept', async () => {
    const user = userEvent.setup();
    renderApp();
    await parseSentence(user, 'cf 35k, trà 5k');

    const sheet = screen.getByRole('dialog', { name: '2 giao dịch' });
    expect(
      within(sheet)
        .getAllByRole('listitem')
        .map((item) => item.getAttribute('aria-label')),
    ).toEqual(['trà', 'cf']);
    expect(within(sheet).queryByRole('textbox')).toBeNull();
    expect(
      within(sheet).getByRole('checkbox', { name: /Ghi nhớ cách tôi sửa/ }),
    ).toBeTruthy();

    await user.click(button('Quay lại câu đã nhập'));

    expect(field().value).toBe('cf 35k, trà 5k');
    expect(server.parsed).toHaveLength(1);
  });
});
