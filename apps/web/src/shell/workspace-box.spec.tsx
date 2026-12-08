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
import {
  chooseWorkspace,
  resetWorkspaceChoiceForTests,
} from '../lib/workspace-choice.js';
import { createAppRouter } from '../routes.js';

vi.mock('../lib/auth-client.js', () => ({
  authClient: {
    useSession: () => ({
      data: { user: { id: 'u1', name: 'Minh Anh', email: 'anh@example.com' } },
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

const PERSONAL = '11111111-1111-4111-8111-111111111111';
const FAMILY = '11111111-1111-4111-8111-111111111112';
const CAT = '33333333-3333-4333-8333-333333333331';
const TX = '44444444-4444-4444-8444-444444444441';
const GOAL = 'abcdef00-0000-4000-8000-000000000901';

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function summary(id: string, name: string, personal: boolean) {
  return {
    id,
    name,
    currency: 'VND',
    timezone: 'Asia/Ho_Chi_Minh',
    monthStartDay: 1,
    role: 'owner',
    personal,
  };
}

const walletOf = (workspaceId: string) =>
  `22222222-2222-4222-8222-${workspaceId.slice(-12)}`;

/** Two workspaces; only the personal one has a transaction. */
function createServer(options: { extra?: number; createStatus?: number } = {}) {
  const list = [
    summary(PERSONAL, 'Cá nhân', true),
    summary(FAMILY, 'Gia đình', false),
    ...Array.from({ length: options.extra ?? 0 }, (_, index) =>
      summary(
        `11111111-1111-4111-8111-11111111112${index}`,
        `Thêm ${index + 1}`,
        false,
      ),
    ),
  ];
  let active = [
    {
      id: TX,
      kind: 'expense',
      amount: '35000',
      walletId: walletOf(PERSONAL),
      toWalletId: null,
      categoryId: CAT,
      occurredAt: '2026-11-26T08:15:00+07:00',
      title: 'Cà phê sáng',
      note: null,
      split: null,
      source: 'manual',
    },
  ];

  const fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = input.toString();
    const method = init?.method ?? 'GET';
    if (url === '/api/workspaces' && method === 'POST') {
      if (options.createStatus === 409) {
        return json({ code: 'CONFLICT', message: 'limit' }, 409);
      }
      const { name } = JSON.parse(String(init?.body)) as { name: string };
      const created = summary(
        '11111111-1111-4111-8111-111111111199',
        name,
        false,
      );
      list.push(created);
      return json(created, 201);
    }
    if (url === '/api/workspaces') return json({ workspaces: list });

    const match = url.match(/^\/api\/workspaces\/([^/]+)(\/[^?]*)?/);
    const workspaceId = match?.[1] ?? '';
    const path = match?.[2] ?? '';
    if (path === '/wallets') {
      return json({
        wallets: [
          {
            id: walletOf(workspaceId),
            type: 'cash',
            name: 'Tiền mặt',
            openingBalance: '0',
            creditLimit: null,
            balance: '0',
          },
        ],
      });
    }
    if (path === '/categories') {
      return json({
        categories: [
          {
            id: CAT,
            parentId: null,
            name: 'Cà phê',
            kind: 'expense',
            icon: 'coffee',
            colorToken: 'blue',
          },
        ],
      });
    }
    if (path === '/merchant-rules') return json({ rules: [] });
    if (path.startsWith('/transactions') && method === 'GET') {
      const shown = workspaceId === PERSONAL ? active : [];
      return json({
        days: shown.length
          ? [
              {
                date: '2026-11-26',
                income: '0',
                expense: '35000',
                transactions: shown,
              },
            ]
          : [],
      });
    }
    if (method === 'DELETE' && path === `/transactions/${TX}`) {
      active = [];
      return new Response(null, { status: 204 });
    }
    return json({ code: 'NOT_FOUND', message: 'Not found' }, 404);
  });
  return { fetch, list };
}

function renderAt(path: string, width = 1440) {
  Object.defineProperty(window, 'innerWidth', {
    value: width,
    writable: true,
    configurable: true,
  });
  const router = createAppRouter(
    createMemoryHistory({ initialEntries: [path] }),
  );
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(<App router={router} queryClient={queryClient} />);
  return { router, user: userEvent.setup() };
}

const box = () => screen.findByRole('button', { name: /^Không gian: / });

async function openSwitcher(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await box());
  return screen.findByRole('menu', { name: 'Chọn không gian' });
}

function requestsAfter(fetch: ReturnType<typeof vi.fn>, from: number) {
  return fetch.mock.calls.slice(from).map(([input]) => String(input));
}

beforeEach(() => {
  resetWorkspaceChoiceForTests();
  window.localStorage.clear();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('the workspace menu (AC-8)', () => {
  it('lists the workspaces with the current one checked and the new one last', async () => {
    vi.stubGlobal('fetch', createServer().fetch);
    const { user } = renderAt('/transactions');
    expect((await box()).textContent).toContain('Cá nhân');

    const menu = await openSwitcher(user);
    expect(
      within(menu)
        .getAllByRole('menuitem')
        .map((item) => item.textContent),
    ).toEqual(['Cá nhân (đang dùng)', 'Gia đình', 'Tạo không gian mới']);
  });

  it('disables the new one at five owned and says why', async () => {
    vi.stubGlobal('fetch', createServer({ extra: 3 }).fetch);
    const { user } = renderAt('/transactions');
    const menu = await openSwitcher(user);

    const full = within(menu).getByRole('menuitem', {
      name: 'Đã có tối đa 5 không gian',
    });
    expect(full.getAttribute('aria-disabled')).toBe('true');
  });

  it('checks the name before sending, then creates and switches with a toast', async () => {
    const server = createServer();
    vi.stubGlobal('fetch', server.fetch);
    const { user } = renderAt('/transactions');
    await screen.findByText('Cà phê sáng');

    await user.click(
      within(await openSwitcher(user)).getByRole('menuitem', {
        name: 'Tạo không gian mới',
      }),
    );
    const dialog = await screen.findByRole('dialog', {
      name: 'Tạo không gian mới',
    });
    const field = within(dialog).getByLabelText('Tên không gian');
    const save = within(dialog).getByRole('button', { name: 'Tạo không gian' });

    await user.click(save);
    expect(within(dialog).getByText('Nhập tên không gian.')).toBeTruthy();
    fireEvent.change(field, { target: { value: 'a'.repeat(101) } });
    await user.click(save);
    expect(
      within(dialog).getByText('Tên không gian tối đa 100 ký tự.'),
    ).toBeTruthy();
    expect(
      server.fetch.mock.calls.some(([, init]) => init?.method === 'POST'),
    ).toBe(false);

    await user.clear(field);
    await user.type(field, 'Du lịch');
    await user.click(save);

    expect(
      await screen.findByText('Đã tạo và chuyển sang Du lịch'),
    ).toBeTruthy();
    await waitFor(() =>
      expect(
        screen.queryByRole('dialog', { name: 'Tạo không gian mới' }),
      ).toBeNull(),
    );
    await waitFor(async () =>
      expect((await box()).textContent).toContain('Du lịch'),
    );
    await waitFor(() => expect(screen.queryByText('Cà phê sáng')).toBeNull());
  });

  it('shows a refused create under the name', async () => {
    vi.stubGlobal('fetch', createServer({ createStatus: 409 }).fetch);
    const { user } = renderAt('/transactions');
    await user.click(
      within(await openSwitcher(user)).getByRole('menuitem', {
        name: 'Tạo không gian mới',
      }),
    );
    const dialog = await screen.findByRole('dialog', {
      name: 'Tạo không gian mới',
    });
    await user.type(within(dialog).getByLabelText('Tên không gian'), 'Sáu');
    await user.click(
      within(dialog).getByRole('button', { name: 'Tạo không gian' }),
    );

    expect(
      await within(dialog).findByText('Bạn đã có tối đa 5 không gian.'),
    ).toBeTruthy();
    // The open dialog hides the rest from the accessibility tree.
    expect(
      screen.getByRole('button', {
        name: /^Không gian: Cá nhân/,
        hidden: true,
      }),
    ).toBeTruthy();
  });
});

describe('a switch of workspace (AC-6)', () => {
  it.each(['/', '/budget'])(
    'reads %s again for the new workspace only',
    async (path) => {
      const server = createServer();
      vi.stubGlobal('fetch', server.fetch);
      const { router, user } = renderAt(path);
      await waitFor(() =>
        expect(
          server.fetch.mock.calls.some(([input]) =>
            String(input).includes(PERSONAL),
          ),
        ).toBe(true),
      );

      const from = server.fetch.mock.calls.length;
      await user.click(
        within(await openSwitcher(user)).getByRole('menuitem', {
          name: 'Gia đình',
        }),
      );
      await waitFor(() =>
        expect(
          requestsAfter(server.fetch, from).some((url) => url.includes(FAMILY)),
        ).toBe(true),
      );
      expect(
        requestsAfter(server.fetch, from).filter((url) =>
          url.includes(PERSONAL),
        ),
      ).toEqual([]);
      expect(router.state.location.pathname).toBe(path);
    },
  );

  it('shows only the new workspace and names the former one in no request', async () => {
    const server = createServer();
    vi.stubGlobal('fetch', server.fetch);
    const { router, user } = renderAt('/transactions');
    await screen.findByText('Cà phê sáng');

    const from = server.fetch.mock.calls.length;
    await user.click(
      within(await openSwitcher(user)).getByRole('menuitem', {
        name: 'Gia đình',
      }),
    );

    await waitFor(async () =>
      expect((await box()).textContent).toContain('Gia đình'),
    );
    await waitFor(() => expect(screen.queryByText('Cà phê sáng')).toBeNull());
    expect(router.state.location.pathname).toBe('/transactions');
    await waitFor(() =>
      expect(
        requestsAfter(server.fetch, from).some((url) => url.includes(FAMILY)),
      ).toBe(true),
    );
    expect(
      requestsAfter(server.fetch, from).filter((url) => url.includes(PERSONAL)),
    ).toEqual([]);
    expect(window.localStorage.getItem('fintrack:workspace:u1')).toBe(FAMILY);
  });

  // An open overlay keeps the switcher out of reach, so these switch as a
  // create in another overlay would: through the choice itself.
  const switchToFamily = () =>
    act(() => {
      chooseWorkspace('u1', FAMILY);
    });

  it('closes an open form and drops the undo toast of the former one', async () => {
    vi.stubGlobal('fetch', createServer().fetch);
    const { user } = renderAt('/transactions');
    await user.click(await screen.findByText('Cà phê sáng'));
    await user.click(
      await screen.findByRole('button', { name: 'Xóa giao dịch' }),
    );
    expect(
      await screen.findByRole('button', { name: 'Hoàn tác' }),
    ).toBeTruthy();
    await user.click(
      screen.getAllByRole('button', { name: /^Thêm giao dịch/ })[0]!,
    );
    expect(await screen.findByRole('dialog')).toBeTruthy();

    await switchToFamily();

    await waitFor(async () =>
      expect((await box()).textContent).toContain('Gia đình'),
    );
    expect(screen.queryByRole('button', { name: 'Hoàn tác' })).toBeNull();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('closes the command palette', async () => {
    vi.stubGlobal('fetch', createServer().fetch);
    const { user } = renderAt('/transactions');
    await box();
    await user.keyboard('{Control>}k{/Control}');
    expect(await screen.findByRole('dialog')).toBeTruthy();

    await switchToFamily();

    await waitFor(async () =>
      expect((await box()).textContent).toContain('Gia đình'),
    );
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('closes the notification list', async () => {
    vi.stubGlobal('fetch', createServer().fetch);
    // The bell is in the header of a phone.
    const { user } = renderAt('/goals', 390);
    await user.click(await screen.findByRole('button', { name: /^Thông báo/ }));
    expect(await screen.findByRole('dialog')).toBeTruthy();

    await switchToFamily();

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(
      await screen.findByRole('button', { name: /^Thông báo/ }),
    ).toBeTruthy();
  });

  it.each([
    [`/goals/${GOAL}`, '/goals', {}],
    ['/transactions?tx=' + TX, '/transactions', {}],
    ['/settings/ai-providers?provider=abc', '/settings/ai-providers', {}],
  ])('leaves %s for %s', async (start, pathname, search) => {
    vi.stubGlobal('fetch', createServer().fetch);
    const { router, user } = renderAt(start);
    await user.click(
      within(await openSwitcher(user)).getByRole('menuitem', {
        name: 'Gia đình',
      }),
    );
    await waitFor(() => expect(router.state.location.pathname).toBe(pathname));
    expect(router.state.location.search).toEqual(search);
    await waitFor(async () =>
      expect((await box()).textContent).toContain('Gia đình'),
    );
  });

  it('switches from the account menu at 1024px', async () => {
    vi.stubGlobal('fetch', createServer().fetch);
    const { user } = renderAt('/transactions', 1024);
    // With the theme row the account menu is a dialog of buttons (ADR-059).
    await user.click(await screen.findByRole('button', { name: 'Tài khoản' }));
    const menu = await screen.findByRole('dialog', { name: 'Tài khoản' });
    await user.click(within(menu).getByRole('button', { name: 'Gia đình' }));

    await user.click(await screen.findByRole('button', { name: 'Tài khoản' }));
    const again = await screen.findByRole('dialog', { name: 'Tài khoản' });
    expect(
      within(again).getByRole('button', { name: 'Gia đình (đang dùng)' }),
    ).toBeTruthy();
  });
});
