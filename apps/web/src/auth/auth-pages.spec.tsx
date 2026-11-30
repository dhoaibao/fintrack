import { createMemoryHistory } from '@tanstack/react-router';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../app.js';
import { createAppRouter } from '../routes.js';

const useSessionMock = vi.fn();
const signUpEmailMock = vi.fn();
const signInEmailMock = vi.fn();
const sendVerificationEmailMock = vi.fn();

vi.mock('../lib/auth-client.js', () => ({
  authClient: {
    useSession: () => useSessionMock(),
    signUp: { email: (...args: unknown[]) => signUpEmailMock(...args) },
    signIn: { email: (...args: unknown[]) => signInEmailMock(...args) },
    signOut: vi.fn(),
    sendVerificationEmail: (...args: unknown[]) =>
      sendVerificationEmailMock(...args),
  },
}));

function renderAt(path: string) {
  const router = createAppRouter(
    createMemoryHistory({ initialEntries: [path] }),
  );
  render(<App router={router} />);
  return router;
}

describe('Auth pages', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useSessionMock.mockReturnValue({
      data: null,
      isPending: false,
      isRefetching: false,
      error: null,
    });
  });

  it('submits sign-up with web /verify-email callbackURL and shows check-email state with resend', async () => {
    signUpEmailMock.mockResolvedValue({
      data: { user: { id: 'u1' } },
      error: null,
    });
    sendVerificationEmailMock.mockResolvedValue({
      data: { status: true },
      error: null,
    });
    const user = userEvent.setup();
    renderAt('/sign-up');

    await user.type(await screen.findByLabelText('Họ và tên'), 'Minh Anh');
    await user.type(screen.getByLabelText('Email'), 'anh@example.com');
    await user.type(screen.getByLabelText('Mật khẩu'), 'matkhau123');
    await user.click(screen.getByRole('button', { name: 'Đăng ký' }));

    await waitFor(() => {
      expect(signUpEmailMock).toHaveBeenCalledWith({
        name: 'Minh Anh',
        email: 'anh@example.com',
        password: 'matkhau123',
        callbackURL: `${window.location.origin}/verify-email`,
      });
    });

    expect(await screen.findByText('Kiểm tra hộp thư của bạn')).toBeTruthy();

    await user.click(
      screen.getByRole('button', { name: 'Gửi lại email xác thực' }),
    );
    await waitFor(() => {
      expect(sendVerificationEmailMock).toHaveBeenCalledWith({
        email: 'anh@example.com',
        callbackURL: `${window.location.origin}/verify-email`,
      });
    });
  });

  it('maps sign-in errors (unverified, wrong password, rate limit) to Vietnamese copy', async () => {
    const user = userEvent.setup();
    renderAt('/sign-in');

    await user.type(await screen.findByLabelText('Email'), 'anh@example.com');
    await user.type(screen.getByLabelText('Mật khẩu'), 'matkhau123');

    signInEmailMock.mockResolvedValueOnce({
      data: null,
      error: { code: 'EMAIL_NOT_VERIFIED', status: 403 },
    });
    await user.click(screen.getByRole('button', { name: 'Đăng nhập' }));

    expect(await screen.findByText(/Email chưa được xác thực/)).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'Gửi lại email xác thực' }),
    ).toBeTruthy();

    signInEmailMock.mockResolvedValueOnce({
      data: null,
      error: { code: 'INVALID_EMAIL_OR_PASSWORD', status: 401 },
    });
    await user.click(screen.getByRole('button', { name: 'Đăng nhập' }));
    expect(
      await screen.findByText('Email hoặc mật khẩu không đúng.'),
    ).toBeTruthy();

    signInEmailMock.mockResolvedValueOnce({
      data: null,
      error: { status: 429 },
    });
    await user.click(screen.getByRole('button', { name: 'Đăng nhập' }));
    expect(await screen.findByText(/Bạn thao tác quá nhanh/)).toBeTruthy();
  });

  it('shows password length error in Vietnamese on sign-up', async () => {
    const user = userEvent.setup();
    renderAt('/sign-up');

    await user.type(await screen.findByLabelText('Họ và tên'), 'Bảo');
    await user.type(screen.getByLabelText('Email'), 'bao@example.com');
    await user.type(screen.getByLabelText('Mật khẩu'), '123');
    await user.click(screen.getByRole('button', { name: 'Đăng ký' }));

    expect(
      await screen.findByText('Mật khẩu cần ít nhất 8 ký tự.'),
    ).toBeTruthy();
    expect(signUpEmailMock).not.toHaveBeenCalled();
  });

  it('shows error and resend form on /verify-email?error=invalid_token', async () => {
    sendVerificationEmailMock.mockResolvedValue({
      data: { status: true },
      error: null,
    });
    const user = userEvent.setup();

    renderAt('/verify-email?error=invalid_token');
    expect(await screen.findByText('Xác thực chưa hoàn tất')).toBeTruthy();
    await user.type(
      screen.getByLabelText('Email nhận liên kết mới'),
      'bao@example.com',
    );
    await user.click(
      screen.getByRole('button', { name: 'Gửi lại email xác thực' }),
    );
    await waitFor(() => {
      expect(sendVerificationEmailMock).toHaveBeenCalledWith({
        email: 'bao@example.com',
        callbackURL: `${window.location.origin}/verify-email`,
      });
    });
  });

  it('shows verified confirmation with sign-in link when /verify-email loads without session', async () => {
    const router = renderAt('/verify-email');
    expect(await screen.findByText('Email đã được xác thực')).toBeTruthy();
    expect(
      screen.getByRole('link', { name: 'Đăng nhập' }).getAttribute('href'),
    ).toBe('/sign-in');
    expect(router.state.location.pathname).toBe('/verify-email');
  });

  it('redirects to Tổng quan when /verify-email loads with an active session', async () => {
    useSessionMock.mockReturnValue({
      data: { user: { id: 'u1', name: 'Bảo', email: 'bao@example.com' } },
      isPending: false,
      isRefetching: false,
      error: null,
    });

    const router = renderAt('/verify-email');
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/');
    });
    expect(
      // S01 greets by the hour on the workspace's clock.
      await screen.findByRole('heading', {
        name: /^Chào buổi (sáng|chiều|tối), Bảo$/,
      }),
    ).toBeTruthy();
  });
});
