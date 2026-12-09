import {
  parseWithRules,
  quickAddParseSchema,
  type AiProvider,
  type QuickAddAttempt,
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
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
  type MockInstance,
} from 'vitest';
import { z } from 'zod';
import { profile } from '../ai-providers/test-api.js';
import { App } from '../app.js';
import { addDaysToIsoDate, getTodayIsoDate } from '../lib/date.js';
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
const NEW_CATEGORY = id(14);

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

/** Like `fetch`: silent until the signal aborts, then rejects with its reason. */
const silent: Answer = (signal) =>
  new Promise<Response>((_resolve, reject) => {
    signal?.addEventListener('abort', () => reject(signal.reason));
  });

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
    walletAnswers: [] as Answer[],
    wallets: wallets as readonly object[],
    ruleAnswers: [] as Answer[],
    providerAnswers: [] as Answer[],
    /** The provider profiles, in chain order. */
    providers: [] as AiProvider[],
    /** What a parse says read it. */
    parsedBy: null as { id: string; name: string } | null,
    /** The profiles that a parse says it tried. */
    attempts: [] as QuickAddAttempt[],
    /** The learned words. */
    rules: [{ pattern: 'cf', categoryId: COFFEE, walletId: null, title: null }],
    /** Every request, as its method and path. */
    requests: [] as string[],
    /** The items that wait, as the pending list answers them. */
    pendingItems: [] as unknown[],
    /** The categories that were created, as they were sent. */
    createdCategories: [] as Record<string, unknown>[],
    /** While set, the reads of the lists get no answer. */
    holdReads: false,

    parseResponse(text: string, today = getTodayIsoDate(TIMEZONE)) {
      const parsed = parseWithRules(text, {
        today,
        wallets,
        categories: categories as { id: string; kind: 'expense' }[],
        merchantRules: server.rules,
      });
      const texts = text.split(/,|\n/).map((part) => part.trim());
      return json(
        z.encode(quickAddParseSchema, {
          id: PARSE_ID,
          items: parsed.map((item, index) => ({
            text: texts[index]!,
            parsed: item,
          })),
          provider: server.parsedBy,
          attempts: server.attempts,
        }),
        201,
      );
    },

    fetch: async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = input.toString();
      const method = init?.method ?? 'GET';
      const body = init?.body ? JSON.parse(init.body as string) : null;
      const base = `/api/workspaces/${WS_ID}`;
      server.requests.push(`${method} ${url.replace(base, '')}`);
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
      if (url === `${base}/wallets`) {
        const answer = server.walletAnswers.shift();
        return answer
          ? answer(init?.signal)
          : json({ wallets: server.wallets });
      }
      if (url === `${base}/merchant-rules`) {
        const answer = server.ruleAnswers.shift();
        return answer ? answer(init?.signal) : json({ rules: server.rules });
      }
      if (url === `${base}/categories`) {
        const created = server.createdCategories.map((sent) => ({
          ...sent,
          id: NEW_CATEGORY,
          parentId: null,
        }));
        if (method === 'POST') {
          server.createdCategories.push(body);
          return json({ ...body, id: NEW_CATEGORY, parentId: null }, 201);
        }
        return json({ categories: [...categories, ...created] });
      }
      if (url === `${base}/ai-providers`) {
        const answer = server.providerAnswers.shift();
        return answer
          ? answer(init?.signal)
          : json({ providers: server.providers });
      }
      if (url === `${base}/overview`) {
        return json({
          totalAssets: '0',
          monthIncome: '0',
          monthExpense: '0',
          todayTransactions: [],
        });
      }
      if (url === `${base}/quick-add/parses/pending`) {
        return json({ items: server.pendingItems });
      }
      if (url === `${base}/quick-add/parses`) {
        server.parsed.push(body.text);
        const answer = server.parseAnswers.shift();
        return answer ? answer(init?.signal) : server.parseResponse(body.text);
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

// The tests name the hint as an Apple device writes it (ADR-027).
let platform: MockInstance<() => string>;

beforeEach(() => {
  server = createServer();
  vi.stubGlobal('fetch', vi.fn(server.fetch));
  platform = vi.spyOn(navigator, 'platform', 'get').mockReturnValue('MacIntel');
});

afterEach(() => {
  platform.mockRestore();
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

/** The chip of an item, which the label of its picker names first. */
const chipOf = (item: string, label: 'Danh mục' | 'Ví' | 'Ngày') =>
  card(item).getByRole<HTMLButtonElement>('button', {
    name: new RegExp(`^${label}`),
  });

async function pickFrom(
  user: UserEvent,
  item: string,
  label: 'Danh mục' | 'Ví',
  option: string,
) {
  await user.click(chipOf(item, label));
  const list = screen.getByRole('listbox', { name: label });
  await user.click(
    within(list).getByRole('option', { name: new RegExp(`^${option}`) }),
  );
}

/** `category` is the id or the name of one. */
const pickCategory = (user: UserEvent, item: string, category: string) =>
  pickFrom(
    user,
    item,
    'Danh mục',
    categories.find((each) => each.id === category)?.name ?? category,
  );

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

  it('names the Ctrl key on a device that is not Apple’s', async () => {
    platform.mockReturnValue('Win32');
    const user = userEvent.setup();
    renderApp();
    await openQuickAdd(user);

    expect(button('Ctrl ↵ để phân tích')).toBeTruthy();
    expect(dialog().textContent).not.toContain('⌘');
  });

  it('keeps the field editable while parsing, and sends the edit after the answer', async () => {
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
    // One parse at a time: this one waits for the answer.
    await user.keyboard('{Control>}{Enter}{/Control}');
    expect(server.parsed).toEqual(['cf 35k']);
    await act(async () => release(server.parseResponse('cf 35k')));

    await within(dialog()).findByRole('list');
    expect(dialog().textContent).toContain('Câu đã sửa.');
    await user.keyboard('{Control>}{Enter}{/Control}');
    await waitFor(() => expect(server.parsed).toEqual(['cf 35k', 'cf 35k0']));
  });

  it('opens when the Add button is held, and the form when it is tapped', async () => {
    const user = userEvent.setup();
    renderApp('/debts');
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
    // ADR-031 brings back the whole line of the canvas.
    expect(
      within(dialog()).getByText(
        'Chọn một đáp án là lưu được cả 2. Hoặc lưu 1 khoản chắc trước, khoản này chờ ở mục Cần xác nhận.',
      ),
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
    await pickFrom(user, 'cf', 'Ví', 'MoMo');
    expect(chipOf('cf', 'Ví').textContent).toBe('MoMo');

    await user.click(chipOf('cf', 'Ngày'));
    await user.click(
      within(screen.getByRole('dialog', { name: 'Ngày' })).getByRole('button', {
        name: 'Hôm qua',
      }),
    );
    expect(chipOf('cf', 'Ngày').textContent).toBe('Hôm qua');
    // The last day of the month before last, which is never today or yesterday.
    const thisMonth = `${getTodayIsoDate(TIMEZONE).slice(0, 7)}-01`;
    const lastMonth = `${addDaysToIsoDate(thisMonth, -1).slice(0, 7)}-01`;
    const picked = addDaysToIsoDate(lastMonth, -1);
    const shown = picked.split('-').reverse().join('/');
    await user.click(chipOf('cf', 'Ngày'));
    // The calendar starts on the chosen day, and a page is a month.
    await user.keyboard('{PageUp}{PageUp}');
    await user.click(
      within(screen.getByRole('dialog', { name: 'Ngày' })).getByRole('button', {
        name: shown,
      }),
    );
    expect(chipOf('cf', 'Ngày').textContent).toBe(shown);

    await user.click(
      within(dialog()).getByRole('checkbox', { name: /Ghi nhớ cách tôi sửa/ }),
    );
    await user.click(button('Lưu 2 giao dịch'));

    await waitFor(() => expect(server.saved).toHaveLength(1));
    expect(server.saved[0]).toMatchObject({
      learn: false,
      items: [
        { index: 0, walletId: id(2), occurredAt: picked },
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

describe('the pickers of an item (ADR-071)', () => {
  const closedLayer = (name: string) =>
    waitFor(() => expect(screen.queryByRole('dialog', { name })).toBeNull());
  const focusOn = (item: string, label: 'Danh mục' | 'Ví' | 'Ngày') =>
    waitFor(() => expect(document.activeElement).toBe(chipOf(item, label)));

  async function openCategoryForm(user: UserEvent, item: string) {
    await pickFrom(user, item, 'Danh mục', 'Tạo danh mục mới');
    return screen.findByRole('dialog', { name: 'Tạo danh mục mới' });
  }

  it('opens the lists of the product, with no native control on a card', async () => {
    const user = userEvent.setup();
    renderApp();
    await parseSentence(user, 'trà 5k');
    const item = within(dialog()).getByRole('listitem', { name: 'trà' });
    expect(item.querySelector('select, input[type="date"]')).toBeNull();

    await user.click(chipOf('trà', 'Danh mục'));
    const list = screen.getByRole('listbox', { name: 'Danh mục' });
    expect(within(list).getByRole('group', { name: 'Chi' })).toBeTruthy();
    expect(within(list).getByRole('group', { name: 'Thu' })).toBeTruthy();
    expect(within(list).getAllByRole('option').at(-1)!.textContent).toBe(
      'Tạo danh mục mới',
    );
    await user.keyboard('{Escape}');

    await focusOn('trà', 'Danh mục');
    await user.click(chipOf('trà', 'Ví'));
    expect(
      within(screen.getByRole('listbox', { name: 'Ví' }))
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual([
      expect.stringContaining('Tiền mặt'),
      expect.stringContaining('MoMo'),
    ]);
  });

  it('creates a category of the kind of the item and picks it', async () => {
    const user = userEvent.setup();
    renderApp();
    await parseSentence(user, 'trà 5k, cf 35k');
    const other = chipOf('cf', 'Danh mục').textContent;

    const form = await openCategoryForm(user, 'trà');
    await user.type(
      within(form).getByRole('textbox', { name: 'Tên danh mục' }),
      'Thú cưng',
    );
    await user.click(
      within(form).getByRole('button', { name: 'Tạo danh mục' }),
    );

    await closedLayer('Tạo danh mục mới');
    await focusOn('trà', 'Danh mục');
    expect(chipOf('trà', 'Danh mục').textContent).toBe('Thú cưng');
    expect(chipOf('cf', 'Danh mục').textContent).toBe(other);
    expect(server.createdCategories).toMatchObject([
      { name: 'Thú cưng', kind: 'expense' },
    ]);
    expect(server.parsed).toHaveLength(1);

    await user.click(button('Lưu 2 giao dịch'));
    await waitFor(() => expect(server.saved).toHaveLength(1));
    expect(server.saved[0]!.items[0]).toMatchObject({
      kind: 'expense',
      categoryId: NEW_CATEGORY,
    });
  });

  it('closes only the layer on top with Escape or Hủy', async () => {
    const user = userEvent.setup();
    renderApp();
    await parseSentence(user, 'trà 5k');
    const quickAdd = dialog();
    const stands = () => {
      expect(dialog()).toBe(quickAdd);
      expect(field().value).toBe('trà 5k');
      expect(
        within(quickAdd).getByRole('listitem', { name: 'trà' }),
      ).toBeTruthy();
    };

    for (const label of ['Ví', 'Ngày'] as const) {
      await user.click(chipOf('trà', label));
      await user.keyboard('{Escape}');
      await focusOn('trà', label);
      stands();
    }

    await openCategoryForm(user, 'trà');
    await user.keyboard('{Escape}');
    await closedLayer('Tạo danh mục mới');
    await focusOn('trà', 'Danh mục');
    stands();

    const form = await openCategoryForm(user, 'trà');
    await user.click(within(form).getByRole('button', { name: 'Hủy' }));
    await closedLayer('Tạo danh mục mới');
    await focusOn('trà', 'Danh mục');
    stands();

    expect(server.createdCategories).toEqual([]);
    expect(server.parsed).toHaveLength(1);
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

describe('the way from S02 to the providers', () => {
  const notice = () => within(dialog()).queryByText('Chưa kết nối AI');
  const providerReads = () =>
    server.requests.filter((request) => request === 'GET /ai-providers').length;

  it.each<[string, () => void]>([
    [
      'one profile',
      () => {
        server.providers = [profile(1)];
      },
    ],
    [
      'only a profile that is off',
      () => {
        server.providers = [profile(1, { enabled: false })];
      },
    ],
    [
      'a list that is still on its way',
      () => {
        server.providerAnswers.push(silent);
      },
    ],
    [
      'a list that could not be read',
      () => {
        server.providerAnswers.push(
          () => apiError('INTERNAL_ERROR', 500),
          () => apiError('INTERNAL_ERROR', 500),
        );
      },
    ],
  ])('shows no notice with %s', async (_case, arrange) => {
    arrange();
    const user = userEvent.setup();
    renderApp();

    await openQuickAdd(user);
    await waitFor(() => expect(providerReads()).toBeGreaterThan(0));
    await settle();

    expect(notice()).toBeNull();
    expect(
      screen.queryByRole('button', { name: 'Thêm nhà cung cấp AI' }),
    ).toBeNull();
  });

  it('opens the add form of S07, and keeps the sentence', async () => {
    const user = userEvent.setup();
    const router = renderApp();
    await openQuickAdd(user);
    await user.type(field(), 'cf 35k');

    await user.click(
      await within(dialog()).findByRole('button', {
        name: 'Thêm nhà cung cấp AI',
      }),
    );

    const form = await screen.findByRole('dialog', {
      name: 'Thêm nhà cung cấp',
    });
    expect(
      screen.queryByRole('dialog', { name: 'Nhập nhanh bằng AI' }),
    ).toBeNull();
    expect(router.state.location.pathname).toBe('/settings/ai-providers');
    expect(router.state.location.search).toEqual({ provider: 'new' });
    await user.click(within(form).getByRole('button', { name: 'Đóng' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await user.click(
      within(screen.getByRole('navigation', { name: 'Điều hướng' })).getByRole(
        'link',
        { name: 'Tổng quan' },
      ),
    );
    await openQuickAdd(user);
    expect(field().value).toBe('cf 35k');
  });
});

describe('states and errors (AC-5)', () => {
  it('does not claim that AI read it, and offers to add a provider', async () => {
    const user = userEvent.setup();
    renderApp();
    await openQuickAdd(user);

    expect(await within(dialog()).findByText('Chưa kết nối AI')).toBeTruthy();
    expect(dialog().textContent).toContain(
      'Thêm API key để AI đọc những khoản bộ quy tắc chưa chắc và tự chia tiền.',
    );
    expect(button('Thêm nhà cung cấp AI')).toBeTruthy();
    // What comes later is said, with nothing to press.
    for (const later of ['Giọng nói · sắp có', 'Quét hóa đơn · sắp có']) {
      expect(within(dialog()).getByText(later).closest('button')).toBeNull();
    }

    await user.click(button('xăng 80k'));
    expect(field().value).toBe('xăng 80k');
    expect(server.parsed).toEqual([]);
    await waitFor(() => expect(button('Phân tích').disabled).toBe(false));
    await user.click(button('Phân tích'));

    expect(
      await within(dialog()).findByText('1 khoản đã nhận ra'),
    ).toBeTruthy();
    expect(within(dialog()).getByText('Bộ quy tắc')).toBeTruthy();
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

  it('gives up on a parse that gets no answer after 60 seconds', async () => {
    const user = userEvent.setup();
    renderApp();
    await openQuickAdd(user);
    server.parseAnswers.push(silent);
    await user.type(field(), 'cf 35k');
    await waitFor(() => expect(button('Phân tích').disabled).toBe(false));

    vi.useFakeTimers();
    try {
      fireEvent.click(button('Phân tích'));
      await act(() => vi.advanceTimersByTimeAsync(59_999));
      expect(within(dialog()).queryByRole('alert')).toBeNull();
      await act(() => vi.advanceTimersByTimeAsync(1));
    } finally {
      vi.useRealTimers();
    }

    expect(within(dialog()).getByRole('alert').textContent).toContain(
      'Không kết nối được. Kiểm tra mạng rồi thử lại.',
    );
    expect(field().value).toBe('cf 35k');
  });

  it('shows the answer of a parse that took as long as the whole chain', async () => {
    const user = userEvent.setup();
    renderApp();
    await openQuickAdd(user);
    server.parsedBy = { id: id(900), name: 'Claude' };
    // 50 seconds: past the 45 that the server gives its providers.
    server.parseAnswers.push(
      () =>
        new Promise<Response>((done) =>
          setTimeout(() => done(server.parseResponse('cf 35k')), 50_000),
        ),
    );
    await user.type(field(), 'cf 35k');
    await waitFor(() => expect(button('Phân tích').disabled).toBe(false));

    vi.useFakeTimers();
    try {
      fireEvent.click(button('Phân tích'));
      await act(() => vi.advanceTimersByTimeAsync(50_000));
      await act(() => vi.advanceTimersByTimeAsync(10));
    } finally {
      vi.useRealTimers();
    }

    expect(
      await within(dialog()).findByText('1 khoản đã nhận ra'),
    ).toBeTruthy();
    expect(within(dialog()).queryByRole('alert')).toBeNull();
    expect(within(dialog()).getByText('Claude')).toBeTruthy();
  });

  it('names the profile that read the sentence, and claims nothing more', async () => {
    const user = userEvent.setup();
    const long = 'Nhà cung cấp có cái tên dài đúng sáu mươi ký tự cho trọn đủ';
    server.parsedBy = { id: id(900), name: long };
    renderApp();
    await openQuickAdd(user);
    await user.type(field(), 'cf 35k');
    await waitFor(() => expect(button('Phân tích').disabled).toBe(false));

    await user.click(button('Phân tích'));

    expect(
      await within(dialog()).findByText('1 khoản đã nhận ra'),
    ).toBeTruthy();
    const name = within(dialog()).getByText(long);
    // A long name wraps, and the time after it stays whole.
    expect(name.className).toContain('[overflow-wrap:anywhere]');
    expect(name.nextElementSibling!.textContent).toMatch(/^· \d+,\d giây$/);
    expect(name.nextElementSibling!.className).toContain('whitespace-nowrap');
    expect(dialog().textContent).not.toMatch(/AI tách|Bộ quy tắc/);
  });

  it.each<[string, AiProvider[], string]>([
    ['no profile', [], 'Đang dùng bộ quy tắc'],
    [
      'one profile on',
      [profile(1, { name: 'Claude' })],
      'Claude · dự phòng: bộ quy tắc',
    ],
    [
      'two profiles on',
      [profile(1, { name: 'Claude' }), profile(2, { name: 'Gemini' })],
      'Claude · dự phòng: Gemini',
    ],
  ])(
    'names the chain under its title with %s',
    async (_case, providers, line) => {
      const user = userEvent.setup();
      server.providers = providers;
      renderApp();
      await openQuickAdd(user);

      expect(await within(dialog()).findByText(line)).toBeTruthy();
    },
  );

  it('shows the split, parses again, and leaves with Hủy', async () => {
    const user = userEvent.setup();
    renderApp();
    await parseSentence(user, 'lẩu 420k chia 4');
    await user.click(
      card('lẩu').getByRole('button', { name: 'Phần tôi 105.000 ₫' }),
    );

    expect(card('lẩu').getByText('Chia 4 người · tổng 420.000 ₫')).toBeTruthy();
    expect(
      card('lẩu').getByText('Phần của bạn được ghi là khoản chi'),
    ).toBeTruthy();
    expect(within(dialog()).getByText('Tổng chi')).toBeTruthy();

    await user.click(button('Phân tích lại'));
    await waitFor(() => expect(server.parsed).toHaveLength(2));
    await within(dialog()).findByRole('list');

    await user.click(button('Hủy'));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(server.saved).toEqual([]);
  });

  it.each<[string, AiProvider[], string]>([
    ['no profile', [], 'Bộ quy tắc'],
    [
      'only profiles that are off',
      [profile(1, { name: 'Tắt', enabled: false })],
      'Bộ quy tắc',
    ],
    [
      'the first profile that is on',
      [
        profile(1, { name: 'Tắt', enabled: false }),
        profile(2, { name: 'Claude' }),
        profile(3, { name: 'Gemini' }),
      ],
      'Claude',
    ],
  ])(
    'names, while it parses, the one that is asked first with %s',
    async (_case, providers, shown) => {
      const user = userEvent.setup();
      server.providers = providers;
      renderApp();
      await openQuickAdd(user);
      await waitFor(() =>
        expect(server.requests).toContain('GET /ai-providers'),
      );
      server.parseAnswers.push(silent);
      await user.type(field(), 'cf 35k');
      await waitFor(() => expect(button('Phân tích').disabled).toBe(false));

      await user.click(button('Phân tích'));

      const waiting = await within(dialog()).findByText('Đang phân tích…');
      await waitFor(() =>
        expect(waiting.nextElementSibling!.textContent).toBe(shown),
      );
    },
  );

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
        expect(chipOf('trà', 'Danh mục').matches(':disabled')).toBe(true);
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
    server.saveAnswers.push(silent);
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

  it('describes the sheet with the line under its title', async () => {
    const user = userEvent.setup();
    renderApp();
    await openQuickAdd(user);

    const sheet = screen.getByRole('dialog', { name: 'Nhập nhanh bằng AI' });
    const described = document.getElementById(
      sheet.getAttribute('aria-describedby')!,
    );

    expect(described!.textContent).not.toBe('');
    expect(sheet.contains(described)).toBe(true);
  });

  it('shows the items to confirm first, and goes back with the text kept', async () => {
    const user = userEvent.setup();
    renderApp();
    await parseSentence(user, 'cf 35k, trà 5k');

    const sheet = screen.getByRole('dialog', { name: 'Nhập nhanh bằng AI' });
    expect(
      within(sheet).getByRole('heading', { name: '2 khoản đã nhận ra' }),
    ).toBeTruthy();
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

// The command palette. E1 to E21 are the edge cases of its plan.

const searchField = () =>
  screen.getByRole<HTMLInputElement>('combobox', {
    name: 'Tìm màn hình hoặc gõ khoản chi',
  });
const palette = () => screen.queryByRole('dialog', { name: 'Tìm nhanh' });
const quickAddScreen = () =>
  screen.findByRole('dialog', { name: 'Nhập nhanh bằng AI' });
const options = () =>
  within(dialog())
    .queryAllByRole('option')
    .map((option) => option.textContent);
const press = (init: KeyboardEventInit, target: Element = document.body) =>
  fireEvent.keyDown(target, init);
const enter = (init: KeyboardEventInit = {}) =>
  press({ key: 'Enter', ...init }, searchField());
const posts = () =>
  server.requests.filter((request) => !request.startsWith('GET '));
const ruleReads = () =>
  server.requests.filter((request) => request === 'GET /merchant-rules').length;
/** Long enough for a request to be sent, if one were. */
const settle = () => act(() => new Promise((done) => setTimeout(done, 50)));

async function openPalette(user: UserEvent) {
  // The side's search comes first; the transactions list card has another.
  const [search] = await screen.findAllByRole('button', { name: 'Tìm kiếm' });
  await user.click(search!);
  await screen.findByRole('dialog', { name: 'Tìm nhanh' });
}

/** Types an item that ↵ will save, once the data of the preview is there. */
async function typeCertain(user: UserEvent, text = 'cf 35k') {
  await user.type(searchField(), text);
  await within(dialog()).findByText('↵ Lưu');
}

/** A parse or a save that is answered only when the test says so. */
function held() {
  let release: (response: Response) => void = () => {};
  let signal: AbortSignal | null | undefined;
  const answer: Answer = (sent) => {
    signal = sent;
    return new Promise<Response>((resolve) => (release = resolve));
  };
  return {
    answer,
    release: (response: Response) => release(response),
    aborted: () => signal?.aborted,
  };
}

/** Leaves a save of S02 without an answer, and closes S02. */
async function leaveSaveUnsettled(user: UserEvent) {
  await parseSentence(user, 'cf 35k');
  server.saveAnswers.push(() => Promise.reject(new TypeError('lost')));
  await user.click(button('Lưu 1 giao dịch'));
  await within(dialog()).findByRole('alert');
  await user.click(button('Đóng'));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
}

describe('command palette: preview and screens (AC-2, AC-7)', () => {
  it('gives an item no archived wallet, as default or by name', async () => {
    const [cash, momo] = wallets;
    server.wallets = [
      { ...cash, archivedAt: '2026-11-01T00:00:00.000Z' },
      momo!,
    ];
    const user = userEvent.setup();
    renderApp();
    await openPalette(user);

    await user.type(searchField(), 'cf 35k tiền mặt');

    await waitFor(() =>
      expect(within(dialog()).getAllByRole('option')[0]!.textContent).toContain(
        'VíMoMo',
      ),
    );
  });

  // The screens of the palette, in the order of the navigation (ADR-084).
  const SCREENS = [
    'Tổng quan',
    'Giao dịchGT',
    'Định kỳ',
    'Ví',
    'Ngân sách',
    'Mục tiêu',
    'Nợ',
    'Cài đặt',
    'Nhà cung cấp AI',
    'Cài đặt thông báo',
  ];

  it('previews what the rules read, and sends nothing while typing', async () => {
    const user = userEvent.setup();
    renderApp();
    await openPalette(user);
    expect(document.activeElement).toBe(searchField());

    await typeCertain(user, 'cf 35k momo');

    const preview = within(dialog()).getAllByRole('option')[0]!;
    expect(preview.textContent).toContain('Bộ quy tắc đã hiểu câu bạn gõ');
    expect(preview.textContent).toContain('Số tiền−35.000 ₫');
    expect(preview.textContent).toContain('Danh mụcCà phê');
    expect(preview.textContent).toContain('VíMoMo');
    expect(preview.textContent).toContain('NgàyHôm nay');
    expect(preview.getAttribute('aria-selected')).toBe('true');
    expect(options().slice(1)).toEqual(SCREENS);
    expect(preview.textContent).not.toMatch(/\bAI\b/);
    await settle();
    expect(posts()).toEqual([]);
  });

  it('lists every screen of the navigation and the actions, and nothing else', async () => {
    const user = userEvent.setup();
    renderApp();
    await openPalette(user);

    expect(options()).toEqual([...SCREENS, 'Thêm giao dịch', 'Nhập AI']);
  });

  it('scrolls the option the keys select into view, past either end', async () => {
    // jsdom has no scrollIntoView, so there is nothing to spy on.
    const scrolled = vi.fn();
    Element.prototype.scrollIntoView = scrolled;
    try {
      const user = userEvent.setup();
      renderApp();
      await openPalette(user);
      const selectedOption = () =>
        within(dialog())
          .getAllByRole('option')
          .find((option) => option.getAttribute('aria-selected') === 'true');

      await user.keyboard('{ArrowUp}');
      expect(selectedOption()?.textContent).toBe('Nhập AI');
      expect(scrolled).toHaveBeenLastCalledWith({ block: 'nearest' });
      expect(scrolled.mock.contexts.at(-1)).toBe(selectedOption());

      await user.keyboard('{ArrowDown}{ArrowDown}');
      expect(selectedOption()?.textContent).toBe('Giao dịchGT');
      expect(scrolled.mock.contexts.at(-1)).toBe(selectedOption());

      await user.type(searchField(), 'cf 35k momo');
      await user.keyboard('{ArrowUp}{ArrowDown}');
      const preview = within(dialog()).getAllByRole('option')[0]!;
      expect(preview.getAttribute('aria-selected')).toBe('true');
      expect(scrolled.mock.contexts.at(-1)).toBe(preview);
    } finally {
      delete (Element.prototype as Partial<Element>).scrollIntoView;
    }
  });

  it.each<[string, string[]]>([
    ['giao dich', ['Giao dịchGT', 'Thêm giao dịch']],
    ['  GIAO   DỊCH ', ['Giao dịchGT', 'Thêm giao dịch']],
    ['giao đich', ['Giao dịchGT', 'Thêm giao dịch']],
    ['tong quan', ['Tổng quan']],
    ['nhap ai', ['Nhập AI']],
    ['nha cung cap', ['Nhà cung cấp AI']],
    [',', []],
    ['ngan sach', ['Ngân sách']],
    ['dinh ky', ['Định kỳ']],
  ])('matches "%s" without regard to marks or case', async (typed, shown) => {
    const user = userEvent.setup();
    renderApp();
    await openPalette(user);

    await user.type(searchField(), typed);

    expect(options()).toEqual(shown);
    expect(within(dialog()).queryByText('Không có kết quả') !== null).toBe(
      shown.length === 0,
    );
  });

  it('runs the screen or the action that is chosen, by ↵ or by a click', async () => {
    const user = userEvent.setup();
    const router = renderApp();
    await openPalette(user);
    await user.type(searchField(), 'giao dich');
    enter();
    await waitFor(() =>
      expect(router.state.location.pathname).toBe('/transactions'),
    );
    expect(palette()).toBeNull();
    // The search field moves as the empty month is read: wait for it to settle.
    await screen.findByRole('heading', { name: 'Chưa có giao dịch nào' });

    await openPalette(user);
    await user.type(searchField(), 'giao dich{ArrowDown}');
    enter();
    expect(
      await screen.findByRole('dialog', { name: 'Thêm giao dịch' }),
    ).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Hủy' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    await openPalette(user);
    await user.click(within(dialog()).getByRole('option', { name: 'Nhập AI' }));
    expect(await quickAddScreen()).toBeTruthy();
    expect(palette()).toBeNull();
    await waitFor(() => expect(document.activeElement).toBe(field()));
    expect(posts()).toEqual([]);
  });

  it('E3: runs nothing for a ↵ that was already held when it opened', async () => {
    const user = userEvent.setup();
    const router = renderApp('/debts');
    await openPalette(user);

    enter({ repeat: true });
    await settle();

    expect(palette()).not.toBeNull();
    expect(router.state.location.pathname).toBe('/debts');
  });

  it('E19: reads no more than a parse may hold', async () => {
    const user = userEvent.setup();
    renderApp();
    await openPalette(user);

    for (const value of ['cf 1k, '.repeat(21), `cf 35k ${'a'.repeat(500)}`]) {
      fireEvent.change(searchField(), { target: { value } });
      expect(
        within(dialog()).getByText(
          'Mỗi lần nhập tối đa 500 ký tự và 20 khoản.',
        ),
      ).toBeTruthy();
      expect(options()).toEqual([]);
      enter();
    }
    await settle();
    expect(posts()).toEqual([]);
    expect(palette()).not.toBeNull();
  });
});

describe('command palette: ↵ on a preview (AC-3, AC-4)', () => {
  it('saves one certain item, with the toast and the undo of S02', async () => {
    const user = userEvent.setup();
    const router = renderApp();
    await openPalette(user);
    await typeCertain(user);

    enter();

    expect(await screen.findByText('Đã lưu 1 giao dịch')).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(router.state.location.pathname).toBe('/transactions');
    const row = (await screen.findAllByText('AI'))[0]!.closest('button')!;
    expect(row.getAttribute('data-new')).toBe('true');
    expect(server.parsed).toEqual(['cf 35k']);
    expect(server.saved).toHaveLength(1);
    expect(server.saved[0]).toMatchObject({
      learn: true,
      items: [{ index: 0, amount: '35000', categoryId: COFFEE }],
    });

    await user.click(screen.getByRole('button', { name: 'Hoàn tác' }));
    await waitFor(() => expect(server.undone).toBe(1));
  });

  it.each<[string, () => void]>([
    [
      'pressed twice before the screen is drawn again',
      () =>
        act(() => {
          enter();
          enter();
        }),
    ],
    [
      'held down',
      () => {
        enter();
        enter({ repeat: true });
        enter({ repeat: true });
      },
    ],
  ])('E3: saves once when ↵ is %s', async (_case, pressTwice) => {
    const user = userEvent.setup();
    renderApp();
    await openPalette(user);
    await typeCertain(user);

    pressTwice();

    await screen.findByText('Đã lưu 1 giao dịch');
    await settle();
    expect(server.parsed).toHaveLength(1);
    expect(server.saved).toHaveLength(1);
  });

  it('E1: leaves the ↵ that ends a Telex word to the input method', async () => {
    const user = userEvent.setup();
    renderApp();
    await openPalette(user);
    await typeCertain(user);

    enter({ isComposing: true });
    enter({ key: 'Process' });
    await settle();

    expect(posts()).toEqual([]);
    expect(palette()).not.toBeNull();
  });

  it.each<[string, string]>([
    ['cf 35k, grab 52k', 'Tách được 2 giao dịch, mở Nhập AI để kiểm tra'],
    ['grab 52k', 'Mở Nhập AI để kiểm tra rồi lưu'],
    ['cf 100k chia 3', 'Mở Nhập AI để kiểm tra rồi lưu'],
  ])('E21: opens S02, which parses "%s"', async (text, subtitle) => {
    const user = userEvent.setup();
    renderApp();
    await openPalette(user);
    await user.type(searchField(), text);
    expect(await within(dialog()).findByText(subtitle)).toBeTruthy();
    expect(within(dialog()).getByText('↵ Kiểm tra')).toBeTruthy();

    enter();

    await quickAddScreen();
    await within(dialog()).findByRole('list');
    expect(field().value).toBe(text);
    expect(palette()).toBeNull();
    await settle();
    expect(server.parsed).toEqual([text]);
    expect(server.saved).toEqual([]);
  });

  it('E15: saves nothing without the rules, and lets S02 parse', async () => {
    server.ruleAnswers.push(() => apiError('INTERNAL_ERROR', 500));
    const user = userEvent.setup();
    renderApp();
    await openPalette(user);
    await user.type(searchField(), 'cf 35k');
    await settle();
    expect(within(dialog()).getByText('↵ Kiểm tra')).toBeTruthy();

    enter();

    await quickAddScreen();
    await within(dialog()).findByRole('list');
    expect(server.parsed).toEqual(['cf 35k']);
    expect(server.saved).toEqual([]);
  });

  it.each<[string, boolean, string[]]>([
    ['parses once the wallets are there', false, ['cf 35k']],
    ['parses nothing by itself after an edit', true, []],
  ])('E15: while the wallets load, S02 %s', async (_case, edits, parsed) => {
    const wait = held();
    server.walletAnswers.push(wait.answer);
    const user = userEvent.setup();
    renderApp();
    await openPalette(user);
    await user.type(searchField(), 'cf 35k');
    expect(within(dialog()).getByText('↵ Kiểm tra')).toBeTruthy();
    enter();
    await quickAddScreen();
    await settle();
    expect(server.parsed).toEqual([]);
    if (edits) await user.type(field(), '0');

    wait.release(json({ wallets }));

    await waitFor(() => expect(button('Phân tích').disabled).toBe(false));
    await settle();
    expect(server.parsed).toEqual(parsed);
    expect(server.saved).toEqual([]);
  });

  it.each<[string, () => void]>([
    [
      'amount',
      () => server.parseAnswers.push(() => server.parseResponse('cf 36k')),
    ],
    [
      'category',
      () => {
        server.rules = [
          { pattern: 'cf', categoryId: TRANSPORT, walletId: null, title: null },
        ];
      },
    ],
    [
      'date',
      () =>
        server.parseAnswers.push(() =>
          server.parseResponse('cf 35k', '2020-01-01'),
        ),
    ],
    [
      'certainty',
      () => {
        server.rules = [];
      },
    ],
    [
      'number of items',
      () =>
        server.parseAnswers.push(() => server.parseResponse('cf 35k, cf 1k')),
    ],
  ])(
    'E16: shows the server result when its %s differs, and saves nothing',
    async (_case, change) => {
      const user = userEvent.setup();
      renderApp();
      await openPalette(user);
      await typeCertain(user);
      change();

      enter();

      await quickAddScreen();
      await within(dialog()).findByRole('list');
      expect(field().value).toBe('cf 35k');
      await settle();
      expect(server.parsed).toHaveLength(1);
      expect(server.saved).toEqual([]);
    },
  );
});

describe('command palette: failures (AC-5)', () => {
  const dismissals: [string, (user: UserEvent) => Promise<void>][] = [
    ['Esc', (user) => user.keyboard('{Escape}')],
    [
      'a click outside',
      (user) => user.click(document.querySelector('.bg-backdrop')!),
    ],
  ];

  it.each(dismissals)(
    'E4: %s during the parse aborts it and saves nothing',
    async (_case, dismiss) => {
      const wait = held();
      const user = userEvent.setup();
      renderApp();
      await openPalette(user);
      await typeCertain(user);
      server.parseAnswers.push(wait.answer);
      enter();
      await waitFor(() => expect(server.parsed).toHaveLength(1));
      expect(within(dialog()).getByText('Đang lưu…')).toBeTruthy();
      expect(searchField().readOnly).toBe(true);

      await dismiss(user);

      await waitFor(() => expect(palette()).toBeNull());
      expect(wait.aborted()).toBe(true);
      wait.release(server.parseResponse('cf 35k'));
      await settle();
      expect(server.saved).toEqual([]);
      expect(screen.queryByRole('dialog')).toBeNull();
    },
  );

  it.each(dismissals)(
    'E5: %s during the save closes nothing',
    async (_case, dismiss) => {
      const wait = held();
      const user = userEvent.setup();
      renderApp();
      await openPalette(user);
      await typeCertain(user);
      server.saveAnswers.push(wait.answer);
      enter();
      await waitFor(() => expect(server.saved).toHaveLength(1));

      await dismiss(user);
      await settle();

      expect(palette()).not.toBeNull();
      wait.release(json({ transactions: [] }, 201));
      await waitFor(() => expect(palette()).toBeNull());
    },
  );

  it('E6: leaves a parse that cannot connect to S02', async () => {
    const offline = () => Promise.reject(new TypeError('Failed to fetch'));
    const user = userEvent.setup();
    renderApp();
    await openPalette(user);
    await typeCertain(user);
    server.parseAnswers.push(offline, offline);

    enter();

    await quickAddScreen();
    expect((await within(dialog()).findByRole('alert')).textContent).toContain(
      'Không kết nối được. Kiểm tra mạng rồi thử lại.',
    );
    expect(field().value).toBe('cf 35k');
    expect(server.parsed).toHaveLength(2);
    expect(server.saved).toEqual([]);
  });

  it('E7: gives up on a parse that gets no answer, and opens S02', async () => {
    const user = userEvent.setup();
    renderApp();
    await openPalette(user);
    await typeCertain(user);
    server.parseAnswers.push(silent);

    vi.useFakeTimers();
    try {
      enter();
      await act(() => vi.advanceTimersByTimeAsync(59_999));
      expect(palette()).not.toBeNull();
      await act(() => vi.advanceTimersByTimeAsync(1));
      await act(() => vi.advanceTimersByTimeAsync(10));
    } finally {
      vi.useRealTimers();
    }

    await quickAddScreen();
    await within(dialog()).findByRole('list');
    expect(field().value).toBe('cf 35k');
    expect(server.parsed).toHaveLength(2);
    expect(server.saved).toEqual([]);
  });

  it.each<[string, Answer]>([
    ['is offline or loses its answer', () => Promise.reject(new TypeError())],
    ['gets a server error', () => apiError('INTERNAL_ERROR', 500)],
  ])(
    'E8, E9: opens S02 on the unsettled save when it %s',
    async (_case, answer) => {
      const user = userEvent.setup();
      renderApp();
      await openPalette(user);
      await typeCertain(user);
      server.saveAnswers.push(answer);

      enter();

      await quickAddScreen();
      expect(
        (await within(dialog()).findByRole('alert')).textContent,
      ).toContain('Chưa rõ đã lưu hay chưa.');
      expect(field().value).toBe('cf 35k');
      expect(button('⌘ ↵ để phân tích').disabled).toBe(true);
      server.saveAnswers.push(() => apiError('CONFLICT', 409));
      await user.click(button('Lưu 1 giao dịch'));

      expect(
        await screen.findByText('Lần nhập này đã được lưu trước đó'),
      ).toBeTruthy();
      expect(server.parsed).toHaveLength(1);
      expect(server.saved).toHaveLength(2);
      expect(server.saved[1]).toEqual(server.saved[0]);
    },
  );

  it('E8: gives up on a save that gets no answer, and opens S02', async () => {
    const giveUp = new AbortController();
    const timeout = vi
      .spyOn(AbortSignal, 'timeout')
      .mockReturnValue(giveUp.signal);
    const user = userEvent.setup();
    renderApp();
    await openPalette(user);
    await typeCertain(user);
    server.saveAnswers.push(silent);
    enter();
    await waitFor(() => expect(server.saved).toHaveLength(1));
    expect(timeout).toHaveBeenCalledWith(20_000);

    giveUp.abort(new DOMException('timed out', 'TimeoutError'));

    await quickAddScreen();
    expect((await within(dialog()).findByRole('alert')).textContent).toContain(
      'Chưa rõ đã lưu hay chưa.',
    );
    timeout.mockRestore();
    await user.click(button('Lưu 1 giao dịch'));
    expect(await screen.findByText('Đã lưu 1 giao dịch')).toBeTruthy();
    expect(server.saved[1]).toEqual(server.saved[0]);
  });

  it('E9: opens S02 with the result after a refused save', async () => {
    const user = userEvent.setup();
    renderApp();
    await openPalette(user);
    await typeCertain(user);
    server.saveAnswers.push(() => apiError('VALIDATION_FAILED', 400));

    enter();

    await quickAddScreen();
    expect((await within(dialog()).findByRole('alert')).textContent).toBe(
      'Vui lòng kiểm tra lại thông tin vừa nhập.',
    );
    expect(button('⌘ ↵ để phân tích').disabled).toBe(false);
    expect(button('Lưu 1 giao dịch').disabled).toBe(false);
    await settle();
    expect(server.parsed).toHaveLength(1);
  });

  it('E10: goes to an unsettled save, and sends nothing', async () => {
    const user = userEvent.setup();
    renderApp();
    await leaveSaveUnsettled(user);
    await openPalette(user);
    await user.type(searchField(), 'cf 10k');
    await settle();
    expect(within(dialog()).getByText('↵ Kiểm tra')).toBeTruthy();

    enter();

    await quickAddScreen();
    expect(field().value).toBe('cf 35k');
    expect(within(dialog()).getByRole('alert').textContent).toContain(
      'Chưa rõ đã lưu hay chưa.',
    );
    await settle();
    expect(server.parsed).toHaveLength(1);
    expect(server.saved).toHaveLength(1);

    // The text of the palette is dropped, also once the save is settled.
    server.saveAnswers.push(() => apiError('VALIDATION_FAILED', 400));
    await user.click(button('Lưu 1 giao dịch'));
    await waitFor(() =>
      expect(button('⌘ ↵ để phân tích').disabled).toBe(false),
    );
    await user.click(button('Đóng'));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await openQuickAdd(user);
    expect(field().value).toBe('cf 35k');
  });

  it.each<[string, string, string]>([
    ['a save made here keeps', 'cf 35k', 'grab 1'],
    ['a hand-over to S02 replaces', 'grab 52k', 'grab 52k'],
  ])('E11: %s the unsent text of S02', async (_case, typed, kept) => {
    const user = userEvent.setup();
    renderApp();
    await openQuickAdd(user);
    await user.type(field(), 'grab 1');
    await user.click(button('Đóng'));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await openPalette(user);
    await user.type(searchField(), typed);
    await settle();

    enter();

    if (typed === 'cf 35k') {
      await screen.findByText('Đã lưu 1 giao dịch');
      // The hero is on the overview.
      await user.click(
        within(screen.getAllByRole('navigation')[0]!).getByRole('link', {
          name: 'Tổng quan',
        }),
      );
      await openQuickAdd(user);
    } else {
      await quickAddScreen();
    }
    expect(field().value).toBe(kept);
  });

  it('E20: reads the rules at each opening, and again after a save', async () => {
    const user = userEvent.setup();
    renderApp();
    await openPalette(user);
    await typeCertain(user);
    expect(ruleReads()).toBe(1);
    await user.keyboard('{Escape}');
    await openPalette(user);
    await waitFor(() => expect(ruleReads()).toBe(2));
    await typeCertain(user);

    enter();

    await screen.findByText('Đã lưu 1 giao dịch');
    await settle();
    const saved = server.requests.findIndex((request) =>
      request.endsWith('/save'),
    );
    expect(server.requests.slice(saved)).toContain('GET /merchant-rules');
    const reads = ruleReads();
    await openPalette(user);
    await waitFor(() => expect(ruleReads()).toBe(reads + 1));
  });
});

describe('command palette: shortcuts (AC-6)', () => {
  it.each<[string, KeyboardEventInit]>([
    ['⌘K', { key: 'k', metaKey: true }],
    ['Ctrl+K', { key: 'k', ctrlKey: true }],
    ['Ctrl+K with caps lock', { key: 'K', ctrlKey: true }],
  ])('opens with %s, and Esc closes it', async (_case, keys) => {
    const user = userEvent.setup();
    renderApp();
    const search = await screen.findByRole('button', { name: 'Tìm kiếm' });
    search.focus();

    expect(press(keys, search)).toBe(false);
    await screen.findByRole('dialog', { name: 'Tìm nhanh' });
    // E13: once open, it opens no more.
    press(keys, searchField());
    expect(screen.getAllByRole('dialog')).toHaveLength(1);

    await user.keyboard('{Escape}');
    await waitFor(() => expect(palette()).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(search));
  });

  it('E12: stays closed while another dialog is open', async () => {
    const user = userEvent.setup();
    renderApp();
    await openQuickAdd(user);
    press({ key: 'k', ctrlKey: true }, field());
    expect(palette()).toBeNull();
    await user.click(button('Đóng'));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    await user.click(await screen.findByTitle('Bấm giữ để nhập nhanh'));
    await screen.findByRole('dialog', { name: 'Thêm giao dịch' });
    press({ key: 'k', metaKey: true });
    expect(palette()).toBeNull();
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
  });

  it('E13: does not open on a narrow screen', async () => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn((query: string) => ({
        matches: query.includes('max-width'),
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
      })),
    );
    const router = renderApp();
    await screen.findByTitle('Bấm giữ để nhập nhanh');

    expect(press({ key: 'k', ctrlKey: true })).toBe(true);
    press({ key: 'g' });
    press({ key: 't' });
    await settle();

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(router.state.location.pathname).toBe('/');
  });

  it('goes to the transactions on G then T', async () => {
    const router = renderApp();
    await screen.findByRole('button', { name: 'Tìm kiếm' });

    press({ key: 'g' });
    press({ key: 't' });

    await waitFor(() =>
      expect(router.state.location.pathname).toBe('/transactions'),
    );
  });

  it.each<[string, KeyboardEventInit[]]>([
    ['E2: composing', [{ key: 'g' }, { key: 't', isComposing: true }]],
    ['E2: a key of an input method', [{ key: 'g' }, { key: 'Process' }]],
    [
      'E2: ⌘K while composing',
      [{ key: 'k', metaKey: true, isComposing: true }],
    ],
    ['E14: Ctrl held', [{ key: 'g', ctrlKey: true }, { key: 't' }]],
    ['E14: ⌘ held', [{ key: 'g' }, { key: 't', metaKey: true }]],
    ['E14: Alt held', [{ key: 'g' }, { key: 't', altKey: true }]],
    ['E14: Shift held', [{ key: 'G', shiftKey: true }, { key: 't' }]],
    ['E14: a held key', [{ key: 'g', repeat: true }, { key: 't' }]],
    ['E14: another key between', [{ key: 'g' }, { key: 'x' }, { key: 't' }]],
    ['E14: T alone', [{ key: 't' }]],
  ])('does nothing with %s', async (_case, keys) => {
    const router = renderApp();
    await screen.findByRole('button', { name: 'Tìm kiếm' });

    for (const init of keys) press(init);
    await settle();

    expect(router.state.location.pathname).toBe('/');
    expect(palette()).toBeNull();
  });

  it.each<[number, string]>([
    [1000, '/transactions'],
    [1001, '/'],
  ])('E14: a T %i ms after the G leads to %s', async (gap, path) => {
    const router = renderApp();
    await screen.findByRole('button', { name: 'Tìm kiếm' });
    const now = vi.spyOn(Date, 'now').mockReturnValue(1_000_000);
    press({ key: 'g' });
    now.mockReturnValue(1_000_000 + gap);
    press({ key: 't' });
    now.mockRestore();
    await settle();

    expect(router.state.location.pathname).toBe(path);
  });

  it.each<[string, () => HTMLElement]>([
    ['an input', () => document.createElement('input')],
    ['a text area', () => document.createElement('textarea')],
    ['a select', () => document.createElement('select')],
    [
      'editable text',
      () => {
        const element = document.createElement('div');
        element.setAttribute('contenteditable', 'true');
        return element;
      },
    ],
  ])('E14: leaves G and T to %s', async (_case, create) => {
    const router = renderApp();
    await screen.findByRole('button', { name: 'Tìm kiếm' });
    const element = document.body.appendChild(create());
    try {
      press({ key: 'g' }, element);
      press({ key: 't' }, element);
      await settle();

      expect(router.state.location.pathname).toBe('/');
    } finally {
      element.remove();
    }
  });

  it('E14: leaves G and T alone while a dialog is open', async () => {
    const user = userEvent.setup();
    const router = renderApp();
    await openPalette(user);

    press({ key: 'g' });
    press({ key: 't' });
    await settle();

    expect(router.state.location.pathname).toBe('/');
    expect(palette()).not.toBeNull();
  });
});

describe('every provider failed (ADR-023)', () => {
  const failed = (
    name: string,
    outcome: QuickAddAttempt['outcome'] = 'timeout',
    httpStatus: number | null = null,
  ): QuickAddAttempt => ({
    id: id(900 + name.length),
    name,
    outcome,
    httpStatus,
  });
  const BOTH = () => [
    failed('Claude'),
    failed('Gemini Flash', 'http_error', 500),
  ];
  const notice = () =>
    within(dialog()).queryByRole('region', { name: 'AI không dùng được' });
  const parses = () => server.parsed.length;
  const hint = () => button(/để phân tích/);
  const ctrlEnter = () =>
    fireEvent.keyDown(field(), { key: 'Enter', ctrlKey: true });

  /** S02 with the result of a parse in which both providers failed. */
  async function fallback(user: UserEvent, text = 'cf 35k') {
    server.attempts = BOTH();
    renderApp();
    await parseSentence(user, text);
  }

  it('says who failed and who was tried, above the items', async () => {
    const user = userEvent.setup();
    await fallback(user);

    const region = notice()!;
    expect(within(region).getByRole('status').textContent).toBe(
      'Claude không phản hồiĐã thử Gemini Flash rồi dùng bộ quy tắc có sẵn. Kết quả có thể kém chính xác hơn.',
    );
    expect(
      region.compareDocumentPosition(within(dialog()).getByRole('list')) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).not.toBe(0);
    // The pill still names what was used.
    expect(within(dialog()).getByText('Bộ quy tắc')).toBeTruthy();
    expect(button('Lưu 1 giao dịch')).toBeTruthy();
  });

  it.each<[string, QuickAddAttempt[], string | null]>([
    ['nothing was tried', [], null],
    [
      'a later provider answered',
      [failed('Claude'), failed('Gemini Flash', 'success', 200)],
      'Gemini Flash',
    ],
  ])('says nothing when %s', async (_case, attempts, used) => {
    const user = userEvent.setup();
    server.attempts = attempts;
    server.parsedBy = used === null ? null : { id: id(901), name: used };
    renderApp();

    await parseSentence(user, 'cf 35k');

    expect(notice()).toBeNull();
    expect(
      within(dialog()).getByText(used ?? 'Bộ quy tắc', { selector: 'span' }),
    ).toBeTruthy();
  });

  it('goes away when its result is taken, and the items can be saved', async () => {
    const user = userEvent.setup();
    await fallback(user);

    await user.click(button('Dùng kết quả này'));

    expect(notice()).toBeNull();
    expect(parses()).toBe(1);
    await pickCategory(user, 'cf', 'Cà phê');
    await user.click(button('Lưu 1 giao dịch'));
    await waitFor(() => expect(server.saved).toHaveLength(1));
  });

  it('parses the sentence in the field again, which replaces the edits', async () => {
    const user = userEvent.setup();
    await fallback(user);
    await pickCategory(user, 'cf', 'Cà phê');
    await user.clear(field());
    await user.type(field(), 'grab 52k');
    server.attempts = [];
    server.parsedBy = { id: id(901), name: 'Claude' };

    await user.click(button('Thử lại AI'));

    await within(dialog()).findByText('từ “grab 52k”');
    expect(server.parsed).toEqual(['cf 35k', 'grab 52k']);
    expect(within(dialog()).queryByText('từ “cf 35k”')).toBeNull();
    expect(notice()).toBeNull();
    expect(within(dialog()).getByText('Claude')).toBeTruthy();
  });

  it('comes back when a later parse fails the same way', async () => {
    const user = userEvent.setup();
    await fallback(user);
    await user.click(button('Dùng kết quả này'));

    ctrlEnter();

    await waitFor(() => expect(notice()).not.toBeNull());
    expect(parses()).toBe(2);
  });

  it('stays, with the items, when a retry cannot be sent', async () => {
    const user = userEvent.setup();
    await fallback(user);
    server.parseAnswers.push(() => Promise.reject(new TypeError('offline')));

    await user.click(button('Thử lại AI'));

    expect((await within(dialog()).findByRole('alert')).textContent).toContain(
      'Không kết nối được',
    );
    expect(notice()).not.toBeNull();
    expect(within(dialog()).getAllByRole('listitem')).toHaveLength(1);
    expect(button('Thử lại')).toBeTruthy();
  });

  it('gives up on a silent retry after 60 seconds, with one request', async () => {
    const user = userEvent.setup();
    await fallback(user);
    server.parseAnswers.push(silent);

    vi.useFakeTimers();
    try {
      fireEvent.click(button('Thử lại AI'));
      await act(() => vi.advanceTimersByTimeAsync(59_999));
      expect(within(dialog()).queryByRole('alert')).toBeNull();
      await act(() => vi.advanceTimersByTimeAsync(1));
    } finally {
      vi.useRealTimers();
    }

    expect(within(dialog()).getByRole('alert').textContent).toContain(
      'Không kết nối được',
    );
    expect(notice()).not.toBeNull();
    expect(parses()).toBe(2);
  });

  it.each<[string, () => Answer]>([
    ['is on its way', () => silent],
    [
      'may or may not have happened',
      () => () => apiError('INTERNAL_ERROR', 500),
    ],
  ])('is locked while a save %s', async (_case, answer) => {
    const user = userEvent.setup();
    await fallback(user);
    await pickCategory(user, 'cf', 'Cà phê');
    server.saveAnswers.push(answer());

    await user.click(button('Lưu 1 giao dịch'));
    await waitFor(() => expect(server.saved).toHaveLength(1));

    await waitFor(() =>
      expect(button('Thử lại AI').matches(':disabled')).toBe(true),
    );
    expect(button('Dùng kết quả này').matches(':disabled')).toBe(true);
    ctrlEnter();
    expect(parses()).toBe(1);
  });

  it('shows on the results view of a phone, and is locked there too', async () => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn((query: string) => ({
        matches: query.includes('max-width'),
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
      })),
    );
    const user = userEvent.setup();
    await fallback(user);
    expect(button('Quay lại câu đã nhập')).toBeTruthy();
    expect(
      notice()!.compareDocumentPosition(within(dialog()).getByRole('list')) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).not.toBe(0);
    await pickCategory(user, 'cf', 'Cà phê');
    server.saveAnswers.push(silent);

    await user.click(button(/^Lưu 1 giao dịch · −/));
    await waitFor(() => expect(server.saved).toHaveLength(1));

    expect(button('Thử lại AI').matches(':disabled')).toBe(true);
    expect(button('Dùng kết quả này').matches(':disabled')).toBe(true);
  });

  it('never cuts the title of a phone for a long name in the pill', async () => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn((query: string) => ({
        matches: query.includes('max-width'),
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
      })),
    );
    const user = userEvent.setup();
    server.parsedBy = { id: id(901), name: 'Một cái tên hồ sơ rất là dài' };
    renderApp();
    await parseSentence(user, 'cf 35k');

    const title = within(dialog()).getByRole('heading', {
      name: '1 khoản đã nhận ra',
    });
    // jsdom lays nothing out, so this holds the rules that keep the width.
    expect(title.className).toContain('shrink-0');
    expect(title.className).not.toContain('truncate');
    const pill = within(dialog()).getByText('Một cái tên hồ sơ rất là dài')
      .parentElement!.parentElement!;
    expect(pill.className).toContain('min-w-0');
    expect(pill.className).not.toContain('max-w-');
  });

  describe('one parse at a time', () => {
    /** Two presses before the screen is drawn again. */
    const twice = (target: () => void) =>
      act(() => {
        target();
        target();
      });

    it.each<[string, () => void]>([
      ['Thử lại AI', () => fireEvent.click(button('Thử lại AI'))],
      ['the hint', () => fireEvent.click(hint())],
      ['Ctrl+Enter', ctrlEnter],
    ])(
      'sends once for two presses of %s in one frame',
      async (_case, press) => {
        const user = userEvent.setup();
        await fallback(user);
        server.parseAnswers.push(silent);

        twice(press);
        await settle();

        expect(parses()).toBe(2);
      },
    );

    it.each<[string, () => void]>([
      ['Phân tích', () => fireEvent.click(button('Phân tích'))],
      ['Ctrl+Enter', ctrlEnter],
      ['the hint', () => fireEvent.click(hint())],
    ])(
      'sends once for two presses of %s before the first result',
      async (_case, press) => {
        const user = userEvent.setup();
        renderApp();
        await openQuickAdd(user);
        await user.type(field(), 'cf 35k');
        await waitFor(() => expect(button('Phân tích').disabled).toBe(false));
        server.parseAnswers.push(silent);

        twice(press);
        await settle();

        expect(parses()).toBe(1);
      },
    );

    it('sends once for two presses of Thử lại after a failure', async () => {
      const user = userEvent.setup();
      await fallback(user);
      server.parseAnswers.push(() => Promise.reject(new TypeError('offline')));
      await user.click(button('Thử lại AI'));
      await within(dialog()).findByRole('alert');
      server.parseAnswers.push(silent);

      const retry = button('Thử lại');
      twice(() => fireEvent.click(retry));
      await settle();

      expect(parses()).toBe(3);
    });

    it('sends nothing more while it parses, and again after the answer', async () => {
      const user = userEvent.setup();
      const wait = held();
      await fallback(user);
      server.parseAnswers.push(wait.answer);
      await user.click(button('Thử lại AI'));
      await within(dialog()).findByText('Đang phân tích…');

      ctrlEnter();
      fireEvent.click(hint());
      await settle();
      expect(parses()).toBe(2);
      expect(wait.aborted()).toBe(false);

      await act(async () => wait.release(server.parseResponse('cf 35k')));
      await within(dialog()).findByRole('list');
      ctrlEnter();
      await waitFor(() => expect(parses()).toBe(3));
    });
  });

  it('shows in S02 for a sentence that the palette handed over', async () => {
    const user = userEvent.setup();
    server.attempts = BOTH();
    renderApp();
    await openPalette(user);
    await typeCertain(user);

    // The parse differs from the preview, so S02 takes it as it is.
    server.parseAnswers.push(() => server.parseResponse('cf 40k'));
    enter();

    await quickAddScreen();
    await within(dialog()).findByRole('list');
    expect(notice()).not.toBeNull();
    expect(parses()).toBe(1);
  });
});

const phone = () =>
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({
      matches: query.includes('max-width'),
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    })),
  );

// AC-6 of the pending-items run, and ADR-031.
describe('saving the ready items and leaving the rest (AC-6)', () => {
  it('shows the second button only with a ready and an unready item', async () => {
    const user = userEvent.setup();
    renderApp();
    await parseSentence(user, 'cf 35k, trà 5k');

    expect(button('Lưu 1 khoản đã chắc').disabled).toBe(false);
    expect(button('Lưu 2 giao dịch').disabled).toBe(true);
    expect(within(dialog()).getByText('+1 khoản chờ chọn')).toBeTruthy();

    await pickCategory(user, 'trà', COFFEE);
    expect(
      within(dialog()).queryByRole('button', { name: 'Lưu 1 khoản đã chắc' }),
    ).toBeNull();
    expect(button('Lưu 2 giao dịch').disabled).toBe(false);
  });

  it('sends the ready items and the others as pending in one request', async () => {
    const user = userEvent.setup();
    renderApp();
    await parseSentence(user, 'cf 35k, lẩu 420k chia 4');
    expect(button('Lưu 1 khoản đã chắc')).toBeTruthy();

    await user.click(button('Lưu 1 khoản đã chắc'));

    expect(await screen.findByText('Đã lưu 1 giao dịch')).toBeTruthy();
    expect(screen.getByText('1 khoản chờ ở mục Cần xác nhận.')).toBeTruthy();
    expect(server.saved).toHaveLength(1);
    const sent = server.saved[0] as unknown as {
      items: SentItem[];
      pending: { index: number; option: null; amount: string | null }[];
    };
    expect(sent.items.map(({ index }) => index)).toEqual([0]);
    expect(sent.pending).toMatchObject([
      { index: 1, option: null, amount: '420000', categoryId: null },
    ]);
    expect(
      server.saved[0] && 'learn' in server.saved[0] && server.saved[0].learn,
    ).toBe(true);
  });

  it('keeps what the user chose on the waiting item', async () => {
    const user = userEvent.setup();
    renderApp();
    await parseSentence(user, 'cf 35k, trà 5k');
    await pickFrom(user, 'trà', 'Ví', 'MoMo');

    await user.click(button('Lưu 1 khoản đã chắc'));

    await waitFor(() => expect(server.saved).toHaveLength(1));
    const sent = server.saved[0] as unknown as {
      pending: { walletId: string; categoryId: string | null }[];
    };
    expect(sent.pending).toMatchObject([{ walletId: id(2), categoryId: null }]);
  });

  it('sends one request for a double press in one frame', async () => {
    const user = userEvent.setup();
    renderApp();
    await parseSentence(user, 'cf 35k, trà 5k');
    server.saveAnswers.push(silent);
    const partial = button('Lưu 1 khoản đã chắc');

    act(() => {
      partial.click();
      partial.click();
    });

    await waitFor(() => expect(server.saved).toHaveLength(1));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(server.saved).toHaveLength(1);
  });

  it('sends the same save again with the same button after a lost answer', async () => {
    const user = userEvent.setup();
    renderApp();
    await parseSentence(user, 'cf 35k, trà 5k');
    server.saveAnswers.push(() => apiError('INTERNAL_ERROR', 500));

    await user.click(button('Lưu 1 khoản đã chắc'));

    expect((await within(dialog()).findByRole('alert')).textContent).toContain(
      'Chưa rõ đã lưu hay chưa.',
    );
    expect(button('Lưu 1 khoản đã chắc').disabled).toBe(false);
    expect(button('Lưu 2 giao dịch').disabled).toBe(true);

    await user.click(button('Lưu 1 khoản đã chắc'));

    expect(await screen.findByText('Đã lưu 1 giao dịch')).toBeTruthy();
    expect(server.saved).toHaveLength(2);
    expect(server.saved[1]).toEqual(server.saved[0]);
  });

  it('turns a second save of a saved parse into the earlier-save message', async () => {
    const user = userEvent.setup();
    renderApp();
    await parseSentence(user, 'cf 35k, trà 5k');
    server.saveAnswers.push(() => apiError('CONFLICT', 409));

    await user.click(button('Lưu 1 khoản đã chắc'));

    expect(
      await screen.findByText('Lần nhập này đã được lưu trước đó'),
    ).toBeTruthy();
  });

  it('names the waiting items when a lost save turns out to be committed', async () => {
    const user = userEvent.setup();
    renderApp();
    await parseSentence(user, 'cf 35k, trà 5k');
    server.saveAnswers.push(() => apiError('INTERNAL_ERROR', 500));
    await user.click(button('Lưu 1 khoản đã chắc'));
    await within(dialog()).findByRole('alert');
    // The first try did commit: the API now lists the waiting item.
    const sent = server.saved[0] as unknown as {
      pending: Record<string, unknown>[];
    };
    server.pendingItems = sent.pending.map((item) => ({
      ...item,
      parseId: PARSE_ID,
      text: 'trà 5k',
      parsed: {
        kind: 'expense',
        amount: '5000',
        merchant: 'trà',
        categoryId: null,
        walletId: id(1),
        occurredAt: getTodayIsoDate(TIMEZONE),
        split: null,
        confidence: 0,
        question: null,
      },
      createdAt: '2026-11-28T03:00:00.000Z',
    }));
    server.saveAnswers.push(() => apiError('CONFLICT', 409));

    await user.click(button('Lưu 1 khoản đã chắc'));

    expect(
      await screen.findByText('Lần nhập này đã được lưu trước đó'),
    ).toBeTruthy();
    expect(screen.getByText('1 khoản chờ ở mục Cần xác nhận.')).toBeTruthy();
    // Both tries sent the same body, so nothing could be saved twice.
    expect(server.saved).toHaveLength(2);
    expect(server.saved[1]).toEqual(server.saved[0]);
  });

  it('lets the label of an option wrap inside the card', async () => {
    const user = userEvent.setup();
    renderApp();
    await parseSentence(user, 'lẩu 420k chia 4');

    const option = card('lẩu').getByRole('button', { name: /^Phần tôi/ });

    // jsdom lays nothing out, so this holds the rules that keep the width.
    // `overflow-wrap: anywhere` lets an unbroken label shrink to the card.
    expect(option.className).toContain('[overflow-wrap:anywhere]');
    expect(option.className).not.toContain('break-words');
    expect(option.className).toContain('whitespace-normal');
    expect(option.className).toContain('min-h-11');
    expect(option.className).not.toContain('whitespace-nowrap');
    expect(option.className).not.toMatch(/(^| )h-11/);
  });

  it('puts Lưu M khoản beside Lưu cả N on a phone', async () => {
    phone();
    const user = userEvent.setup();
    renderApp();
    await parseSentence(user, 'cf 35k, trà 5k');

    expect(button('Lưu 1 khoản').disabled).toBe(false);
    expect(button('Lưu cả 2').disabled).toBe(true);

    await pickCategory(user, 'trà', COFFEE);

    expect(
      within(dialog()).queryByRole('button', { name: 'Lưu 1 khoản' }),
    ).toBeNull();
    // The one save of a phone says what it writes.
    expect(button(/^Lưu 2 giao dịch · −[\d.]+ ₫$/).disabled).toBe(false);
  });
});
