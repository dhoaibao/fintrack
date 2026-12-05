import { QueryClient } from '@tanstack/react-query';
import { createMemoryHistory } from '@tanstack/react-router';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../app.js';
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
const PARSE_ID = id(200);
const CASH = id(1);
const MOMO = id(2);
const COFFEE = id(11);
const NEW_CATEGORY = id(14);
const TIMEZONE = 'Asia/Ho_Chi_Minh';

const wallets = [
  { id: CASH, type: 'cash', name: 'Tiền mặt' },
  { id: MOMO, type: 'ewallet', name: 'MoMo' },
].map((wallet) => ({
  ...wallet,
  openingBalance: '0',
  creditLimit: null,
  balance: '0',
}));
const categories = [
  { id: COFFEE, name: 'Cà phê', kind: 'expense', icon: 'coffee' },
].map((category) => ({ ...category, parentId: null, colorToken: 'amber' }));

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status });

interface Waiting {
  /** An expense unless it says otherwise. */
  kind?: 'expense' | 'income';
  index: number;
  title: string;
  amount: string;
  categoryId: string | null;
  walletId: string | null;
}

const wire = ({
  index,
  title,
  amount,
  categoryId,
  walletId,
  kind = 'expense',
}: Waiting) => ({
  parseId: PARSE_ID,
  index,
  option: null,
  kind,
  amount,
  title,
  categoryId,
  walletId,
  occurredAt: '2026-11-28',
  split: null,
  text: `${title} ${amount}`,
  parsed: {
    kind: 'expense',
    amount,
    merchant: title,
    categoryId: null,
    walletId: CASH,
    occurredAt: '2026-11-28',
    split: null,
    confidence: 0.5,
    question: null,
  },
  createdAt: '2026-11-28T03:00:00.000Z',
});

type Answer = () => Response | Promise<Response>;

function createServer(initial: Waiting[]) {
  const server = {
    waiting: [...initial],
    confirms: [] as { index: number; body: Record<string, unknown> }[],
    discards: [] as number[],
    pendingReads: 0,
    createdCategories: [] as Record<string, unknown>[],
    confirmAnswers: [] as Answer[],
    discardAnswers: [] as Answer[],
    fetch: async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = input.toString();
      const method = init?.method ?? 'GET';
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
      if (url === `${base}/wallets`) return json({ wallets });
      if (url === `${base}/categories`) {
        if (method === 'POST') {
          const sent = JSON.parse(init!.body as string);
          server.createdCategories.push(sent);
          return json({ ...sent, id: NEW_CATEGORY, parentId: null }, 201);
        }
        const created = server.createdCategories.map((sent) => ({
          ...sent,
          id: NEW_CATEGORY,
          parentId: null,
        }));
        return json({ categories: [...categories, ...created] });
      }
      if (url === `${base}/merchant-rules`) return json({ rules: [] });
      if (url === `${base}/quick-add/parses/pending`) {
        server.pendingReads += 1;
        return json({ items: server.waiting.map(wire) });
      }
      const pending = new RegExp(
        `^${base}/quick-add/parses/${PARSE_ID}/pending/(\\d+)(/confirm)?$`,
      ).exec(url);
      if (pending) {
        const index = Number(pending[1]);
        if (pending[2]) {
          server.confirms.push({
            index,
            body: JSON.parse(init!.body as string),
          });
          const answer = server.confirmAnswers.shift();
          if (answer) return answer();
          server.waiting = server.waiting.filter(
            (item) => item.index !== index,
          );
          return json({ transactions: [] }, 201);
        }
        server.discards.push(index);
        const answer = server.discardAnswers.shift();
        if (answer) return answer();
        server.waiting = server.waiting.filter((item) => item.index !== index);
        return new Response(null, { status: 204 });
      }
      if (url.startsWith(`${base}/transactions`) && method === 'GET') {
        return json({ days: [] });
      }
      if (url === `${base}/overview`) {
        return json({
          totalAssets: '0',
          monthIncome: '0',
          monthExpense: '0',
          todayTransactions: [],
        });
      }
      return json({ code: 'NOT_FOUND', message: 'NOT_FOUND' }, 404);
    },
  };
  return server;
}

let server: ReturnType<typeof createServer>;

function useServer(initial: Waiting[]) {
  server = createServer(initial);
  vi.stubGlobal('fetch', vi.fn(server.fetch));
}

beforeEach(() => {
  useServer([]);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const TEA: Waiting = {
  index: 1,
  title: 'trà',
  amount: '5000',
  categoryId: null,
  walletId: CASH,
};
const READY: Waiting = {
  index: 2,
  title: 'cơm',
  amount: '50000',
  categoryId: COFFEE,
  walletId: CASH,
};

function renderTransactions() {
  const router = createAppRouter(
    createMemoryHistory({ initialEntries: ['/transactions'] }),
  );
  render(
    <App
      router={router}
      queryClient={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    />,
  );
}

const section = () => screen.findByRole('region', { name: /Cần xác nhận/ });
const card = (list: HTMLElement, name: string) =>
  within(within(list).getByRole('listitem', { name }));

// AC-7 of the pending-items run, and ADR-031.
describe('the Cần xác nhận section of the transactions screen (AC-7)', () => {
  it('shows nothing when no item waits', async () => {
    renderTransactions();

    await screen.findByRole('heading', { name: 'Giao dịch' });
    await waitFor(() => expect(server.pendingReads).toBeGreaterThan(0));
    expect(screen.queryByText('Cần xác nhận')).toBeNull();
  });

  it('lists the waiting items above an empty month', async () => {
    useServer([TEA, READY]);
    renderTransactions();

    const list = await section();

    expect(within(list).getByText('2 khoản')).toBeTruthy();
    expect(
      within(list).getByText(
        'Chưa tính vào số dư và tổng thu chi cho tới khi bạn lưu.',
      ),
    ).toBeTruthy();
    expect(card(list, 'trà').getByText('Cần bạn xác nhận')).toBeTruthy();
    expect(card(list, 'cơm')).toBeTruthy();
    // The cards take the look of the redesigned page (ADR-054).
    expect(
      within(list).getByRole('listitem', { name: 'trà' }).className.split(' '),
    ).toEqual(expect.arrayContaining(['rounded-card', 'bg-surface']));
    // The month is empty, and its notice comes after the section.
    const empty = await screen.findByText(/Chưa có giao dịch/);
    expect(
      list.compareDocumentPosition(empty) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).not.toBe(0);
  });

  it('enables Lưu giao dịch only for a ready item, and sends one request per press', async () => {
    useServer([TEA, READY]);
    const user = userEvent.setup();
    renderTransactions();
    const list = await section();
    const save = (name: string) =>
      card(list, name).getByRole<HTMLButtonElement>('button', {
        name: 'Lưu giao dịch',
      });

    expect(save('trà').disabled).toBe(true);
    expect(save('cơm').disabled).toBe(false);

    await user.click(
      card(list, 'trà').getByRole('button', { name: /^Danh mục/ }),
    );
    await user.click(screen.getByRole('option', { name: 'Cà phê' }));
    expect(save('trà').disabled).toBe(false);
    await user.click(save('trà'));

    expect(await screen.findByText('Đã lưu 1 giao dịch')).toBeTruthy();
    expect(server.confirms).toHaveLength(1);
    expect(server.confirms[0]).toMatchObject({
      index: 1,
      body: { amount: '5000', categoryId: COFFEE, walletId: CASH },
    });
    expect('index' in server.confirms[0]!.body).toBe(false);
    await waitFor(() =>
      expect(within(list).queryByRole('listitem', { name: 'trà' })).toBeNull(),
    );
    expect(within(list).getByText('1 khoản')).toBeTruthy();
  });

  it('removes the section after the last item is saved', async () => {
    useServer([READY]);
    const user = userEvent.setup();
    renderTransactions();
    const list = await section();

    await user.click(
      card(list, 'cơm').getByRole('button', { name: 'Lưu giao dịch' }),
    );

    await waitFor(() => expect(screen.queryByText('Cần xác nhận')).toBeNull());
  });

  it('sends one request for a double press in one frame', async () => {
    useServer([READY]);
    server.confirmAnswers.push(() => new Promise<Response>(() => {}));
    renderTransactions();
    const list = await section();
    const save = card(list, 'cơm').getByRole<HTMLButtonElement>('button', {
      name: 'Lưu giao dịch',
    });

    act(() => {
      save.click();
      save.click();
    });

    await waitFor(() => expect(server.confirms).toHaveLength(1));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(server.confirms).toHaveLength(1);
  });

  it('says that an item is no longer waiting, and reads the list again', async () => {
    useServer([READY]);
    const user = userEvent.setup();
    renderTransactions();
    const list = await section();
    const reads = server.pendingReads;
    // Another tab confirmed it first.
    server.confirmAnswers.push(() => {
      server.waiting = [];
      return json({ code: 'NOT_FOUND', message: 'NOT_FOUND' }, 404);
    });

    await user.click(
      card(list, 'cơm').getByRole('button', { name: 'Lưu giao dịch' }),
    );

    expect(
      await screen.findByText('Khoản này không còn chờ xác nhận'),
    ).toBeTruthy();
    await waitFor(() => expect(server.pendingReads).toBeGreaterThan(reads));
    await waitFor(() => expect(screen.queryByText('Cần xác nhận')).toBeNull());
  });

  it('shows a failure on the card, and a retry can go through', async () => {
    useServer([READY]);
    const user = userEvent.setup();
    renderTransactions();
    const list = await section();
    server.confirmAnswers.push(() =>
      Promise.reject(new TypeError('Failed to fetch')),
    );
    const save = () =>
      card(list, 'cơm').getByRole('button', { name: 'Lưu giao dịch' });

    await user.click(save());

    const alert = await card(list, 'cơm').findByRole('alert');
    expect(alert.textContent).toBe(
      'Không kết nối được. Kiểm tra mạng rồi thử lại.',
    );
    expect(server.confirms).toHaveLength(1);

    await user.click(save());

    expect(await screen.findByText('Đã lưu 1 giao dịch')).toBeTruthy();
    expect(server.confirms).toHaveLength(2);
    expect(server.confirms[1]).toEqual(server.confirms[0]);
  });

  it('discards an item without a transaction', async () => {
    useServer([TEA, READY]);
    const user = userEvent.setup();
    renderTransactions();
    const list = await section();

    await user.click(
      card(list, 'trà').getByRole('button', { name: 'Bỏ khoản này' }),
    );

    expect(await screen.findByText('Đã bỏ 1 khoản chờ')).toBeTruthy();
    expect(server.discards).toEqual([1]);
    expect(server.confirms).toEqual([]);
    await waitFor(() =>
      expect(within(list).queryByRole('listitem', { name: 'trà' })).toBeNull(),
    );
  });

  it('creates an income category on a card and confirms with it (ADR-071)', async () => {
    useServer([{ ...TEA, kind: 'income' }]);
    const user = userEvent.setup();
    renderTransactions();
    const list = await section();
    const chip = () =>
      card(list, 'trà').getByRole('button', { name: /^Danh mục/ });

    await user.click(chip());
    await user.click(screen.getByRole('option', { name: 'Tạo danh mục mới' }));
    const form = await screen.findByRole('dialog', {
      name: 'Tạo danh mục mới',
    });
    await user.type(
      within(form).getByRole('textbox', { name: 'Tên danh mục' }),
      'Cho thuê',
    );
    await user.click(
      within(form).getByRole('button', { name: 'Tạo danh mục' }),
    );

    await waitFor(() => expect(document.activeElement).toBe(chip()));
    expect(chip().textContent).toBe('Cho thuê');
    expect(server.createdCategories).toMatchObject([
      { name: 'Cho thuê', kind: 'income' },
    ]);
    await user.click(
      card(list, 'trà').getByRole('button', { name: 'Lưu giao dịch' }),
    );

    await waitFor(() => expect(server.confirms).toHaveLength(1));
    expect(server.confirms[0]!.body).toMatchObject({
      kind: 'income',
      categoryId: NEW_CATEGORY,
    });
  });

  it('shows a wallet or category that is no longer there as empty', async () => {
    useServer([{ ...READY, categoryId: id(999), walletId: id(998) }]);
    renderTransactions();
    const list = await section();
    const item = card(list, 'cơm');

    for (const [name, words] of [
      [/^Danh mục/, 'Chọn danh mục'],
      [/^Ví/, 'Chọn ví'],
    ] as const) {
      const chip = item.getByRole('button', { name });
      expect(chip.textContent).toBe(words);
      expect(chip.className.split(' ')).toContain('bg-warning-soft');
    }
    expect(
      item.getByRole<HTMLButtonElement>('button', { name: 'Lưu giao dịch' })
        .disabled,
    ).toBe(true);
  });
});
