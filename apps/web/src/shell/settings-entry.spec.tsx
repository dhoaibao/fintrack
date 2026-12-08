import { createMemoryHistory } from '@tanstack/react-router';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createAiServer, profile } from '../ai-providers/test-api.js';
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

const setWidth = (width: number) =>
  Object.defineProperty(window, 'innerWidth', {
    value: width,
    writable: true,
    configurable: true,
  });

beforeEach(() => {
  window.localStorage.clear();
  vi.stubGlobal('fetch', vi.fn(createAiServer([profile(1)]).fetch));
});

afterEach(() => {
  setWidth(1024);
  vi.unstubAllGlobals();
});

function renderAt(path: string, width = 1440) {
  setWidth(width);
  const router = createAppRouter(
    createMemoryHistory({ initialEntries: [path] }),
  );
  render(<App router={router} />);
  return router;
}

const profiles = () => screen.findByRole('list', { name: 'Thứ tự dự phòng' });

describe('the ways into the settings', () => {
  it.each([
    ['the user block of the sidebar', '/debts', 1440],
    ['the avatar of the rail', '/debts', 1024],
    // The other screens with a phone header of their own leave the avatar out.
    ['the avatar of the overview on a phone', '/', 390],
  ])('opens "Cài đặt", then S07, from %s', async (_where, path, width) => {
    const user = userEvent.setup();
    const router = renderAt(path, width);

    await user.click(await screen.findByRole('button', { name: 'Tài khoản' }));
    await user.click(await screen.findByRole('button', { name: 'Cài đặt' }));

    await waitFor(() =>
      expect(router.state.location.pathname).toBe('/settings'),
    );
    await user.click(
      await screen.findByRole('link', { name: /^Nhà cung cấp AI/ }),
    );
    expect(await profiles()).toBeTruthy();
    expect(router.state.location.pathname).toBe('/settings/ai-providers');
  });

  it.each([1440, 1024])(
    'leaves "Quản lý ví" to the sidebar at %ipx',
    async (width) => {
      const user = userEvent.setup();
      renderAt('/debts', width);
      // The open menu hides the rest of the page from the tree.
      expect(
        within(
          await screen.findByRole('navigation', { name: 'Điều hướng' }),
        ).getByRole('link', { name: 'Ví' }),
      ).toBeTruthy();

      await user.click(
        await screen.findByRole('button', { name: 'Tài khoản' }),
      );
      const menu = await screen.findByRole('dialog', { name: 'Tài khoản' });

      expect(
        within(menu).getByRole('button', { name: 'Cài đặt' }),
      ).toBeTruthy();
      expect(
        within(menu).queryByRole('button', { name: 'Quản lý ví' }),
      ).toBeNull();
    },
  );

  it.each([1440, 1024, 390])(
    'leaves "Quản lý ví" out at %ipx and marks Cài đặt with its icon',
    async (width) => {
      const user = userEvent.setup();
      renderAt('/', width);

      await user.click(
        await screen.findByRole('button', { name: 'Tài khoản' }),
      );
      const menu = await screen.findByRole('dialog', { name: 'Tài khoản' });

      expect(
        within(menu).queryByRole('button', { name: 'Quản lý ví' }),
      ).toBeNull();
      // The icon of the sidebar, the rail, and the palette (ADR-084).
      expect(
        within(menu)
          .getByRole('button', { name: 'Cài đặt' })
          .querySelector('svg')!
          .getAttribute('class'),
      ).toContain('lucide-settings');
    },
  );

  it.each([
    [1440, 'Cài đặt'],
    [1024, 'Cài đặt'],
  ])('opens "Cài đặt" from its entry at %ipx', async (width, name) => {
    const user = userEvent.setup();
    const router = renderAt('/debts', width);

    await user.click(
      within(
        await screen.findByRole('navigation', { name: 'Điều hướng' }),
      ).getByRole('link', { name }),
    );

    await waitFor(() =>
      expect(router.state.location.pathname).toBe('/settings'),
    );
  });

  it('keeps the way to sign out in the same menu', async () => {
    const user = userEvent.setup();
    renderAt('/');

    await user.click(await screen.findByRole('button', { name: 'Tài khoản' }));

    expect(
      await screen.findByRole('button', { name: 'Đăng xuất' }),
    ).toBeTruthy();
  });

  it('opens S07 from the command palette, which shows no shortcut for it', async () => {
    const user = userEvent.setup();
    const router = renderAt('/debts');
    await user.click(await screen.findByRole('button', { name: 'Tìm kiếm' }));
    const palette = await screen.findByRole('dialog', { name: 'Tìm nhanh' });
    const row = within(palette).getByRole('option', {
      name: 'Nhà cung cấp AI',
    });
    expect(row.querySelector('kbd')).toBeNull();

    await user.click(row);

    await waitFor(() =>
      expect(router.state.location.pathname).toBe('/settings/ai-providers'),
    );
  });

  it('hides the phone header and bottom bar on S07 only', async () => {
    const router = renderAt('/settings/ai-providers', 390);
    await profiles();
    const header = () => screen.queryByRole('button', { name: 'Tài khoản' });
    const bar = () =>
      screen.queryByRole('navigation', { name: 'Điều hướng dưới' });

    expect(header()).toBeNull();
    expect(bar()).toBeNull();

    await router.navigate({ to: '/' });

    await waitFor(() => expect(header()).not.toBeNull());
    expect(bar()).not.toBeNull();
  });
});
