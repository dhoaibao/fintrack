import { QueryClient } from '@tanstack/react-query';
import { createMemoryHistory } from '@tanstack/react-router';
import { render, screen, waitFor, within } from '@testing-library/react';
import { userEvent, type UserEvent } from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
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
const CREATED_ID = id(50);

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status });

function createServer() {
  const server = {
    categories: [
      { id: id(11), name: 'Cà phê', kind: 'expense', icon: 'coffee' },
      { id: id(12), name: 'Lương', kind: 'income', icon: 'briefcase' },
    ].map((category) => ({ ...category, parentId: null, colorToken: 'blue' })),
    /** Every write, by call, with what it sent. */
    writes: [] as { call: string; body: Record<string, unknown> }[],
    /** What the next create answers in place of storing. */
    refusal: null as Response | null,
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
              role: 'owner',
            },
          ],
        });
      }
      const path = url.replace(`/api/workspaces/${WS_ID}`, '');
      const body = init?.body
        ? (JSON.parse(init.body as string) as Record<string, unknown>)
        : {};
      if (method !== 'GET') {
        server.writes.push({ call: `${method} ${path}`, body });
      }
      if (method === 'POST' && path === '/categories') {
        if (server.refusal) {
          const refusal = server.refusal;
          server.refusal = null;
          return refusal;
        }
        const created = { ...body, id: CREATED_ID, parentId: null };
        server.categories = [...server.categories, created as never];
        return json(created, 201);
      }
      if (path === '/categories') {
        return json({ categories: server.categories });
      }
      if (path === '/wallets') {
        return json({
          wallets: [
            {
              id: id(1),
              type: 'cash',
              name: 'Tiền mặt',
              openingBalance: '0',
              creditLimit: null,
              balance: '0',
            },
          ],
        });
      }
      if (path === '/recurring-rules') return json({ rules: [] });
      if (path.startsWith('/transactions')) return json({ days: [] });
      return json({ code: 'NOT_FOUND', message: 'gone' }, 404);
    },
  };
  return server;
}

function open(path: string) {
  const server = createServer();
  vi.stubGlobal('fetch', vi.fn(server.fetch));
  render(
    <App
      router={createAppRouter(createMemoryHistory({ initialEntries: [path] }))}
      queryClient={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    />,
  );
  return server;
}

async function openForm(user: UserEvent, button: string, title: string) {
  // The screen holds its add button off until what the form needs is read.
  const ready = await waitFor(() => {
    const found = screen
      .getAllByRole<HTMLButtonElement>('button', { name: button })
      .find((each) => !each.disabled);
    expect(found).toBeTruthy();
    return found!;
  });
  await user.click(ready);
  return screen.findByRole('dialog', { name: title });
}

const categoryField = (form: HTMLElement) =>
  within(form).getByRole('button', { name: /^Danh mục/, hidden: true });

async function askForCategory(user: UserEvent, form: HTMLElement) {
  await user.click(categoryField(form));
  await user.click(
    await screen.findByRole('option', { name: 'Tạo danh mục mới' }),
  );
  return screen.findByRole('dialog', { name: 'Tạo danh mục mới' });
}

async function save(user: UserEvent, dialog: HTMLElement, name: string) {
  const field = within(dialog).getByRole('textbox', { name: 'Tên danh mục' });
  await user.clear(field);
  if (name) await user.type(field, name);
  await user.click(
    within(dialog).getByRole('button', { name: 'Tạo danh mục' }),
  );
}

const focusOnCategory = (form: HTMLElement) =>
  waitFor(() => expect(document.activeElement).toBe(categoryField(form)));

const closed = () =>
  waitFor(() =>
    expect(
      screen.queryByRole('dialog', { name: 'Tạo danh mục mới' }),
    ).toBeNull(),
  );

afterEach(() => vi.unstubAllGlobals());

describe('Creating a category from a picker', () => {
  it('picks the new expense category in the transaction form, and saves nothing else', async () => {
    const server = open('/transactions');
    const user = userEvent.setup();
    const form = await openForm(user, 'Thêm giao dịch', 'Thêm giao dịch');

    const dialog = await askForCategory(user, form);
    await user.click(within(dialog).getByRole('radio', { name: 'Quà tặng' }));
    await user.click(within(dialog).getByRole('radio', { name: 'Hồng' }));
    await save(user, dialog, 'Thú cưng');

    await closed();
    await waitFor(() =>
      expect(categoryField(form).textContent).toBe('Thú cưng'),
    );
    expect(server.writes).toEqual([
      {
        call: 'POST /categories',
        body: {
          name: 'Thú cưng',
          kind: 'expense',
          icon: 'gift',
          colorToken: 'pink',
        },
      },
    ]);
    expect(screen.getByRole('dialog', { name: 'Thêm giao dịch' })).toBe(form);
    await focusOnCategory(form);
  });

  it('gives the focus back to the field on a phone', async () => {
    vi.stubGlobal('innerWidth', 390);
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.startsWith('(max-width:'),
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
    open('/transactions/recurring');
    const user = userEvent.setup();
    const form = await openForm(user, 'Thêm lịch định kỳ', 'Thêm lịch định kỳ');
    const dialog = await askForCategory(user, form);

    await user.click(within(dialog).getByRole('button', { name: 'Hủy' }));

    await closed();
    await focusOnCategory(form);
  });

  it('creates an income category from the rule form, starting from the defaults', async () => {
    const server = open('/transactions/recurring');
    const user = userEvent.setup();
    const form = await openForm(user, 'Thêm lịch định kỳ', 'Thêm lịch định kỳ');
    await user.click(within(form).getByRole('radio', { name: 'Thu' }));

    const dialog = await askForCategory(user, form);
    await save(user, dialog, 'Cho thuê');

    await closed();
    await waitFor(() =>
      expect(categoryField(form).textContent).toBe('Cho thuê'),
    );
    expect(server.writes).toEqual([
      {
        call: 'POST /categories',
        body: {
          name: 'Cho thuê',
          kind: 'income',
          icon: 'ellipsis',
          colorToken: 'blue',
        },
      },
    ]);
  });

  it('asks for a name, and says under it that a name is taken', async () => {
    const server = open('/transactions');
    const user = userEvent.setup();
    const form = await openForm(user, 'Thêm giao dịch', 'Thêm giao dịch');
    const dialog = await askForCategory(user, form);

    await save(user, dialog, '');
    expect(within(dialog).getByText('Nhập tên danh mục.')).toBeTruthy();
    expect(server.writes).toEqual([]);

    server.refusal = json({ code: 'CONFLICT', message: 'taken' }, 409);
    await save(user, dialog, 'Cà phê');
    expect(
      await within(dialog).findByText('Đã có danh mục cùng tên.'),
    ).toBeTruthy();
    expect(
      within(dialog).getByRole<HTMLInputElement>('textbox', {
        name: 'Tên danh mục',
      }).value,
    ).toBe('Cà phê');
    expect(categoryField(form).textContent).toBe('Cà phê');
  });

  it('keeps the form and shows a notice when the write fails', async () => {
    const server = open('/transactions');
    const user = userEvent.setup();
    const form = await openForm(user, 'Thêm giao dịch', 'Thêm giao dịch');
    const dialog = await askForCategory(user, form);

    server.refusal = json({ code: 'INTERNAL_ERROR', message: 'boom' }, 500);
    await save(user, dialog, 'Thú cưng');

    expect((await within(dialog).findByRole('alert')).textContent).toBe(
      'Hệ thống đang gặp sự cố. Vui lòng thử lại sau.',
    );
    await user.click(within(dialog).getByRole('button', { name: 'Hủy' }));
    await closed();
    expect(categoryField(form).textContent).toBe('Cà phê');
  });
});
