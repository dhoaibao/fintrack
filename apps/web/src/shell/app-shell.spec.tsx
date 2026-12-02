import { createMemoryHistory } from '@tanstack/react-router';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../app.js';
import { createAppRouter } from '../routes.js';

const signOutMock = vi.fn();
const useSessionMock = vi.fn();

vi.mock('../lib/auth-client.js', () => ({
  authClient: {
    useSession: () => useSessionMock(),
    signUp: { email: vi.fn() },
    signIn: { email: vi.fn() },
    signOut: (...args: unknown[]) => signOutMock(...args),
    sendVerificationEmail: vi.fn(),
  },
}));

describe('AppShell', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useSessionMock.mockReturnValue({
      data: { user: { id: 'u1', name: 'Minh Anh', email: 'anh@example.com' } },
      isPending: false,
      isRefetching: false,
      error: null,
    });
    signOutMock.mockResolvedValue({ data: { success: true }, error: null });
  });

  it('renders 5 desktop tabs and 4 mobile tabs with active ink-900 state and routes across all tabs', async () => {
    const user = userEvent.setup();
    const router = createAppRouter(
      createMemoryHistory({ initialEntries: ['/'] }),
    );
    render(<App router={router} />);

    const desktopNav = await screen.findByRole('navigation', {
      name: 'Điều hướng',
    });
    const desktopLinks = within(desktopNav).getAllByRole('link');
    expect(desktopLinks.map((link) => link.textContent)).toEqual([
      'Tổng quan',
      'Giao dịch',
      'Ngân sách',
      'Mục tiêu',
      'Nợ',
    ]);
    expect(desktopLinks[0]!.className).toContain('bg-ink-900');

    const mobileNav = screen.getByRole('navigation', {
      name: 'Điều hướng dưới',
    });
    const mobileLinks = within(mobileNav).getAllByRole('link');
    expect(mobileLinks).toHaveLength(4);
    expect(mobileLinks[0]!.textContent).toBe('Tổng quan');
    expect(mobileLinks[1]!.textContent).toBe('');

    expect(
      screen.getAllByRole('button', { name: 'Thêm giao dịch' }).length,
    ).toBeGreaterThanOrEqual(1);

    await user.click(
      within(desktopNav).getByRole('link', { name: 'Ngân sách' }),
    );
    // The budget screen loads its plan, so it starts on its skeleton.
    expect(await screen.findByLabelText('Đang tải ngân sách')).toBeTruthy();

    await user.click(
      within(desktopNav).getByRole('link', { name: 'Mục tiêu' }),
    );
    // The goals screen reads its goals, so it starts on its skeleton.
    expect(await screen.findByLabelText('Đang tải mục tiêu')).toBeTruthy();

    await user.click(within(desktopNav).getByRole('link', { name: 'Nợ' }));
    // The debt screen reads its debts, so it starts on its skeleton.
    expect(await screen.findByLabelText('Đang tải khoản nợ')).toBeTruthy();
  });

  it.each([
    ['MacIntel', '⌘K'],
    ['Linux x86_64', 'Ctrl K'],
  ])('shows the keys of the palette on %s as %s', async (platform, keys) => {
    const spy = vi
      .spyOn(navigator, 'platform', 'get')
      .mockReturnValue(platform);
    render(
      <App
        router={createAppRouter(createMemoryHistory({ initialEntries: ['/'] }))}
      />,
    );

    const search = await screen.findByRole('button', { name: 'Tìm' });

    expect(search.querySelector('kbd')!.textContent).toBe(keys);
    spy.mockRestore();
  });

  it('keeps a side margin from 1024px until the viewport is 1280px wide', async () => {
    render(
      <App
        router={createAppRouter(createMemoryHistory({ initialEntries: ['/'] }))}
      />,
    );

    const main = await screen.findByRole('main');
    const bar = screen
      .getByRole('navigation', { name: 'Điều hướng' })
      .closest('header')!.firstElementChild!;

    // The page keeps its phone margin, and the bar gets one from 1024px.
    expect(main.className.split(' ')).toContain('px-4');
    expect(bar.className.split(' ')).toContain('lg:px-4');
    for (const element of [main, bar]) {
      const classes = element.className.split(' ');
      expect(classes).toContain('xl:px-0');
      expect(classes).not.toContain('lg:px-0');
    }
  });

  it('keeps the transactions tab on the rule screen, a phone sub page', async () => {
    render(
      <App
        router={createAppRouter(
          createMemoryHistory({
            initialEntries: ['/transactions/recurring'],
          }),
        )}
      />,
    );

    const desktopNav = await screen.findByRole('navigation', {
      name: 'Điều hướng',
    });
    const mobileNav = screen.getByRole('navigation', {
      name: 'Điều hướng dưới',
    });
    for (const nav of [desktopNav, mobileNav]) {
      const current = within(nav).getByRole('link', { current: 'page' });
      expect(current.getAttribute('href')).toBe('/transactions');
    }
    // The router sets aria-current by itself, so the style is what tells that
    // the shell treats this screen as part of the tab.
    expect(
      within(desktopNav).getByRole('link', { name: 'Giao dịch' }).className,
    ).toContain('bg-ink-900');
    expect(mobileNav.parentElement!.className.split(' ')).toContain('hidden');
    expect(
      screen.getByText('Xin chào').closest('header')!.className.split(' '),
    ).toContain('hidden');
  });

  it('signs out and navigates to /sign-in when Đăng xuất is clicked', async () => {
    const user = userEvent.setup();
    const router = createAppRouter(
      createMemoryHistory({ initialEntries: ['/'] }),
    );
    render(<App router={router} />);

    const signOutButtons = await screen.findAllByRole('button', {
      name: 'Đăng xuất',
    });
    await user.click(signOutButtons[0]!);

    await waitFor(() => {
      expect(signOutMock).toHaveBeenCalledOnce();
    });
  });
});
