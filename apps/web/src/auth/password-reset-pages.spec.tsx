import { createMemoryHistory } from '@tanstack/react-router';
import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../app.js';
import { createAppRouter } from '../routes.js';

const useSessionMock = vi.fn();
const requestResetMock = vi.fn();
const resetMock = vi.fn();
const refetchMock = vi.fn();

vi.mock('../lib/auth-client.js', () => ({
  authClient: {
    useSession: () => useSessionMock(),
    signUp: { email: vi.fn() },
    signIn: { email: vi.fn() },
    signOut: vi.fn(),
    sendVerificationEmail: vi.fn(),
    requestPasswordReset: (...args: unknown[]) => requestResetMock(...args),
    resetPassword: (...args: unknown[]) => resetMock(...args),
  },
}));

const OK = { data: { status: true }, error: null };
const LINK_ERROR = 'Liên kết đặt lại mật khẩu không hợp lệ hoặc đã hết hạn.';

function renderAt(path: string) {
  const router = createAppRouter(
    createMemoryHistory({ initialEntries: [path] }),
  );
  render(<App router={router} />);
  return router;
}

beforeEach(() => {
  vi.resetAllMocks();
  useSessionMock.mockReturnValue({
    data: null,
    isPending: false,
    isRefetching: false,
    error: null,
    refetch: refetchMock,
  });
  requestResetMock.mockResolvedValue(OK);
  resetMock.mockResolvedValue(OK);
});

afterEach(() => vi.useRealTimers());

describe('Forgot password', () => {
  it('is reached from sign-in, and asks for an address before it sends', async () => {
    const user = userEvent.setup();
    const router = renderAt('/sign-in');
    await user.click(
      await screen.findByRole('link', { name: 'Quên mật khẩu?' }),
    );

    expect(router.state.location.pathname).toBe('/forgot-password');
    await user.click(
      await screen.findByRole('button', { name: 'Gửi liên kết đặt lại' }),
    );

    expect(screen.getByText('Vui lòng nhập email.')).toBeTruthy();
    expect(requestResetMock).not.toHaveBeenCalled();
  });

  it('shows the sent state, and offers to send again after 45 seconds', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    renderAt('/forgot-password');
    fireEvent.change(await screen.findByLabelText('Email'), {
      target: { value: ' bao@example.com ' },
    });
    fireEvent.click(
      screen.getByRole('button', { name: 'Gửi liên kết đặt lại' }),
    );

    expect(
      await screen.findByText('Nếu bao@example.com có tài khoản FinTrack'),
    ).toBeTruthy();
    expect(requestResetMock).toHaveBeenCalledWith({
      email: 'bao@example.com',
      redirectTo: `${window.location.origin}/reset-password`,
    });
    const waiting = screen.getByRole<HTMLButtonElement>('button', {
      name: /^Gửi lại sau 4[45] giây$/,
    });
    expect(waiting.disabled).toBe(true);

    await act(() => vi.advanceTimersByTimeAsync(44_000));
    expect(screen.queryByRole('button', { name: 'Gửi lại liên kết' })).toBe(
      null,
    );
    await act(() => vi.advanceTimersByTimeAsync(1_500));
    fireEvent.click(screen.getByRole('button', { name: 'Gửi lại liên kết' }));

    expect(await screen.findByText('Đã gửi lại liên kết')).toBeTruthy();
    expect(requestResetMock).toHaveBeenCalledTimes(2);
    expect(
      screen.getByRole<HTMLButtonElement>('button', {
        name: /^Gửi lại sau \d+ giây$/,
      }).disabled,
    ).toBe(true);
  });

  it('says that a request came too soon, and stays on the form', async () => {
    requestResetMock.mockResolvedValue({ data: null, error: { status: 429 } });
    const user = userEvent.setup();
    renderAt('/forgot-password');
    await user.type(await screen.findByLabelText('Email'), 'bao@example.com');

    await user.click(
      screen.getByRole('button', { name: 'Gửi liên kết đặt lại' }),
    );

    expect((await screen.findByRole('alert')).textContent).toBe(
      'Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại.',
    );
    expect(screen.getByLabelText('Email')).toBeTruthy();
  });

  it('sends a signed-in user to the overview', async () => {
    useSessionMock.mockReturnValue({
      data: { user: { id: 'u1', name: 'Bảo', email: 'bao@example.com' } },
      isPending: false,
      isRefetching: false,
      error: null,
    });
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('{}', { status: 404 })),
    );

    const router = renderAt('/forgot-password');

    await vi.waitFor(() => expect(router.state.location.pathname).toBe('/'));
    vi.unstubAllGlobals();
  });
});

describe('Reset password', () => {
  async function fill(password: string, again: string) {
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText('Mật khẩu mới'), password);
    await user.type(screen.getByLabelText('Nhập lại mật khẩu'), again);
    await user.click(screen.getByRole('button', { name: 'Đặt lại mật khẩu' }));
    return user;
  }

  it.each([
    ['short', 'short', 'Mật khẩu cần ít nhất 8 ký tự.'],
    ['Password123!', 'Password123?', 'Hai mật khẩu chưa khớp.'],
  ])('checks %s and %s before sending', async (password, again, message) => {
    renderAt('/reset-password?token=tok_1');

    await fill(password, again);

    expect(screen.getByText(message)).toBeTruthy();
    expect(resetMock).not.toHaveBeenCalled();
  });

  it('sets the password, reads the session again, and leads to sign-in', async () => {
    const router = renderAt('/reset-password?token=tok_1');

    const user = await fill('Password123!', 'Password123!');

    expect(await screen.findByText('Đã đặt mật khẩu mới')).toBeTruthy();
    expect(resetMock).toHaveBeenCalledWith({
      newPassword: 'Password123!',
      token: 'tok_1',
    });
    expect(refetchMock).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole('link', { name: 'Đăng nhập' }));
    expect(router.state.location.pathname).toBe('/sign-in');
  });

  it.each(['/reset-password?error=INVALID_TOKEN', '/reset-password'])(
    'shows the error look for %s, with a way to ask again',
    async (path) => {
      const user = userEvent.setup();
      const router = renderAt(path);

      expect((await screen.findByRole('alert')).textContent).toContain(
        LINK_ERROR,
      );
      expect(screen.queryByLabelText('Mật khẩu mới')).toBeNull();
      await user.click(screen.getByRole('link', { name: 'Gửi liên kết mới' }));
      expect(router.state.location.pathname).toBe('/forgot-password');
    },
  );

  it('shows the error look when the API refuses the token', async () => {
    resetMock.mockResolvedValue({
      data: null,
      error: { status: 400, code: 'INVALID_TOKEN' },
    });
    renderAt('/reset-password?token=used');

    await fill('Password123!', 'Password123!');

    expect((await screen.findByRole('alert')).textContent).toContain(
      LINK_ERROR,
    );
    expect(refetchMock).not.toHaveBeenCalled();
  });

  it('keeps the form and what was typed after another failure', async () => {
    resetMock.mockRejectedValue(new Error('offline'));
    renderAt('/reset-password?token=tok_1');

    await fill('Password123!', 'Password123!');

    expect((await screen.findByRole('alert')).textContent).toBe(
      'Không thể thực hiện yêu cầu lúc này. Vui lòng thử lại.',
    );
    expect(screen.getByLabelText<HTMLInputElement>('Mật khẩu mới').value).toBe(
      'Password123!',
    );
  });
});
