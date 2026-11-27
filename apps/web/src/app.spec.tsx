import { createMemoryHistory } from '@tanstack/react-router';
import { render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './app.js';
import { createAppRouter } from './routes.js';

const useSessionMock = vi.fn();

vi.mock('./lib/auth-client.js', () => ({
  authClient: {
    useSession: () => useSessionMock(),
    signIn: { email: vi.fn() },
    signUp: { email: vi.fn() },
    signOut: vi.fn(),
    sendVerificationEmail: vi.fn(),
  },
}));

describe('App routing and session guard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('redirects signed-out visitors from /transactions to /sign-in', async () => {
    useSessionMock.mockReturnValue({
      data: null,
      isPending: false,
      isRefetching: false,
      error: null,
    });

    const router = createAppRouter(
      createMemoryHistory({ initialEntries: ['/transactions'] }),
    );
    render(<App router={router} />);

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/sign-in');
    });
    expect(
      await screen.findByRole('heading', { name: 'Đăng nhập' }),
    ).toBeTruthy();
  });

  it('renders a loading skeleton while the session is pending', async () => {
    useSessionMock.mockReturnValue({
      data: null,
      isPending: true,
      isRefetching: false,
      error: null,
    });

    const router = createAppRouter(
      createMemoryHistory({ initialEntries: ['/'] }),
    );
    render(<App router={router} />);

    const main = await screen.findByLabelText('Đang tải phiên đăng nhập');
    expect(
      main.querySelectorAll('[aria-hidden="true"]').length,
    ).toBeGreaterThan(0);
  });
});
