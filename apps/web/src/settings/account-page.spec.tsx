import { QueryClient } from '@tanstack/react-query';
import { createMemoryHistory } from '@tanstack/react-router';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../app.js';
import { resetWorkspaceChoiceForTests } from '../lib/workspace-choice.js';
import { createAppRouter } from '../routes.js';

const flags = vi.hoisted(() => ({
  themeChoice: true,
  walletManagement: true,
  languageChoice: false,
}));
const session = vi.hoisted(() => ({ signedIn: true, language: 'vi' }));
const signOutMock = vi.fn();

vi.mock('../lib/features.js', () => ({ FEATURES: flags }));

vi.mock('../lib/auth-client.js', () => ({
  authClient: {
    useSession: () => ({
      data: session.signedIn
        ? {
            user: {
              id: 'u1',
              name: 'Minh Anh',
              email: 'anh@example.com',
              language: session.language,
            },
          }
        : null,
      isPending: false,
      isRefetching: false,
      error: null,
    }),
    signUp: { email: vi.fn() },
    signIn: { email: vi.fn() },
    signOut: (...args: unknown[]) => signOutMock(...args),
    sendVerificationEmail: vi.fn(),
  },
}));

const PERSONAL = '11111111-1111-4111-8111-111111111111';
const FAMILY = '11111111-1111-4111-8111-111111111112';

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

/** The workspaces, as many as asked, and nothing else. */
function serve(count = 2) {
  const list = [
    summary(PERSONAL, 'Cá nhân', true),
    summary(FAMILY, 'Gia đình', false),
    ...Array.from({ length: count - 2 }, (_, index) =>
      summary(
        `11111111-1111-4111-8111-11111111112${index}`,
        `Thêm ${index + 1}`,
        false,
      ),
    ),
  ];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      if (input.toString() === '/api/workspaces') {
        return json({ workspaces: list });
      }
      return json({ code: 'NOT_FOUND', message: 'Not found' }, 404);
    }),
  );
}

function renderAt(path: string, width = 390) {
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

const main = () => within(screen.getByRole('main'));
const workspaces = async () =>
  within(await screen.findByRole('region', { name: 'Không gian' }));

beforeEach(() => {
  resetWorkspaceChoiceForTests();
  window.localStorage.clear();
  flags.walletManagement = true;
  session.signedIn = true;
  signOutMock.mockImplementation(async () => {
    session.signedIn = false;
    return { data: { success: true }, error: null };
  });
});

afterEach(() => {
  Object.defineProperty(window, 'innerWidth', {
    value: 1024,
    writable: true,
    configurable: true,
  });
  vi.unstubAllGlobals();
});

describe('the page "Tài khoản" (ADR-084)', () => {
  it('shows the account, the workspaces, the wallets, the settings, and the way out', async () => {
    serve();
    renderAt('/account');
    const spaces = await workspaces();

    expect(
      main().getByRole('heading', { level: 1, name: 'Tài khoản' }),
    ).toBeTruthy();
    const avatar = screen.getByText('MA');
    expect(avatar.className.split(' ')).toContain('size-10');
    expect(main().getByText('Minh Anh')).toBeTruthy();
    expect(main().getByText('anh@example.com')).toBeTruthy();
    expect(
      // The label, without the initial of the icon box.
      spaces
        .getAllByRole('button')
        .map((button) => button.lastElementChild!.textContent),
    ).toEqual(['Cá nhân (đang dùng)', 'Gia đình', 'Tạo không gian mới']);
    expect(main().getByRole('link', { name: 'Ví' })).toBeTruthy();
    expect(main().getByRole('link', { name: 'Cài đặt' })).toBeTruthy();
    expect(main().getByRole('button', { name: 'Đăng xuất' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Quay lại/ })).toBeNull();
  });

  it('marks the current workspace, and shows the others by their initial', async () => {
    serve();
    renderAt('/account');
    const spaces = await workspaces();
    const box = (name: string | RegExp) =>
      spaces
        .getByRole('button', { name })
        .querySelector('[aria-hidden="true"]')!;

    const current = box('Cá nhân (đang dùng)');
    expect(current.className.split(' ')).toContain('bg-primary-soft');
    expect(current.querySelector('svg')!.getAttribute('class')).toContain(
      'lucide-check',
    );
    const other = box('Gia đình');
    expect(other.className.split(' ')).toContain('bg-surface-2');
    expect(other.textContent).toBe('G');
    const create = box('Tạo không gian mới');
    expect(create.className.split(' ')).toContain('bg-primary-soft');
    expect(create.querySelector('svg')).not.toBeNull();
  });

  it('leaves Ví out while the wallets are closed', async () => {
    flags.walletManagement = false;
    serve();
    renderAt('/account');
    await workspaces();

    expect(main().queryByRole('link', { name: 'Ví' })).toBeNull();
    expect(main().getByRole('link', { name: 'Cài đặt' })).toBeTruthy();
  });

  it.each([
    ['Ví', '/wallets'],
    ['Cài đặt', '/settings'],
  ])('leads %s to %s', async (name, path) => {
    serve();
    const { router, user } = renderAt('/account');
    await workspaces();

    await user.click(main().getByRole('link', { name }));

    await waitFor(() => expect(router.state.location.pathname).toBe(path));
  });

  it('turns "Tạo không gian mới" off at five owned', async () => {
    serve(5);
    renderAt('/account');
    const spaces = await workspaces();

    const full = await spaces.findByRole('button', {
      name: 'Đã có tối đa 5 không gian',
    });
    expect((full as HTMLButtonElement).disabled).toBe(true);
  });

  it('switches the workspace and stays on the page', async () => {
    serve();
    const { router, user } = renderAt('/account');
    const spaces = await workspaces();

    await user.click(spaces.getByRole('button', { name: 'Gia đình' }));

    expect(
      await (
        await workspaces()
      ).findByRole('button', {
        name: 'Gia đình (đang dùng)',
      }),
    ).toBeTruthy();
    expect(router.state.location.pathname).toBe('/account');
  });

  it('signs out and goes to /sign-in', async () => {
    serve();
    const { router, user } = renderAt('/account');
    await workspaces();

    await user.click(main().getByRole('button', { name: 'Đăng xuất' }));

    await waitFor(() => expect(signOutMock).toHaveBeenCalledOnce());
    await waitFor(() =>
      expect(router.state.location.pathname).toBe('/sign-in'),
    );
  });

  it('is the same page from 768px, with its own title', async () => {
    serve();
    renderAt('/account', 1440);
    await workspaces();

    expect(
      main().getByRole('heading', { level: 1, name: 'Tài khoản' }),
    ).toBeTruthy();
    const side = screen.getByRole('navigation', {
      name: 'Điều hướng',
    });
    expect(side.querySelector('[aria-current="page"]')).toBeNull();
  });
});

describe('the page "Tài khoản" in English (ADR-090)', () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetWorkspaceChoiceForTests();
    flags.languageChoice = true;
    session.signedIn = true;
    session.language = 'en';
    serve();
  });

  afterEach(() => {
    flags.languageChoice = false;
    session.language = 'vi';
    vi.unstubAllGlobals();
  });

  it('writes the page and the bottom bar in English', async () => {
    renderAt('/account');

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Account' }),
    ).toBeTruthy();
    expect(
      await screen.findByRole('button', { name: 'Cá nhân (current)' }),
    ).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'Create a workspace' }),
    ).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeTruthy();
    const bar = screen.getByRole('navigation', { name: 'Bottom navigation' });
    for (const name of ['Overview', 'Transactions', 'Plan', 'Account']) {
      expect(within(bar).getByRole('link', { name })).toBeTruthy();
    }
  });
});
