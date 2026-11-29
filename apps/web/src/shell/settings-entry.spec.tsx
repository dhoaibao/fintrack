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

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn(createAiServer([profile(1)]).fetch));
});

afterEach(() => vi.unstubAllGlobals());

function renderAt(path: string) {
  const router = createAppRouter(
    createMemoryHistory({ initialEntries: [path] }),
  );
  render(<App router={router} />);
  return router;
}

const bottomBar = () =>
  screen.getByRole('navigation', { name: 'Điều hướng dưới' }).parentElement!;

describe('the ways into the settings', () => {
  it.each([
    ['of the desktop top bar', 0],
    ['of the phone header', 1],
  ])('opens S07 from the avatar %s', async (_where, index) => {
    const user = userEvent.setup();
    const router = renderAt('/budget');
    const avatars = await screen.findAllByRole('link', { name: 'Cài đặt' });
    expect(avatars.map((avatar) => avatar.textContent)).toEqual(['MA', 'MA']);

    await user.click(avatars[index]!);

    expect(
      await screen.findByRole('list', { name: 'Thứ tự dự phòng' }),
    ).toBeTruthy();
    expect(router.state.location.pathname).toBe('/settings/ai-providers');
  });

  it('keeps the way to sign out beside the avatar', async () => {
    renderAt('/');

    expect(
      await screen.findAllByRole('button', { name: 'Đăng xuất' }),
    ).toHaveLength(2);
  });

  it('opens S07 from the command palette, which shows no shortcut for it', async () => {
    const user = userEvent.setup();
    const router = renderAt('/budget');
    await user.click(await screen.findByRole('button', { name: 'Tìm' }));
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
    const user = userEvent.setup();
    renderAt('/settings/ai-providers');
    await screen.findByRole('list', { name: 'Thứ tự dự phòng' });
    const phoneHeader = () =>
      screen.getByText('Xin chào').closest('header')!.className.split(' ');

    expect(phoneHeader()).toContain('hidden');
    expect(bottomBar().className.split(' ')).toContain('hidden');

    await user.click(
      within(screen.getByRole('navigation', { name: 'Điều hướng' })).getByRole(
        'link',
        { name: 'Tổng quan' },
      ),
    );

    await waitFor(() => expect(phoneHeader()).not.toContain('hidden'));
    expect(bottomBar().className.split(' ')).not.toContain('hidden');
  });
});
