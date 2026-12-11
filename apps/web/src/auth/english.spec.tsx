/** A note on a screen before a session follows the language (ADR-090). */
import { createMemoryHistory } from '@tanstack/react-router';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../app.js';
import { createAppRouter } from '../routes.js';

const signUpEmailMock = vi.fn();
const signInEmailMock = vi.fn();
const signInSocialMock = vi.fn();
const sendVerificationEmailMock = vi.fn();
const requestResetMock = vi.fn();
const resetMock = vi.fn();
const fetchMock = vi.fn();

vi.mock('../lib/auth-client.js', () => ({
  authClient: {
    useSession: () => ({
      data: null,
      isPending: false,
      isRefetching: false,
      error: null,
    }),
    signUp: { email: (...args: unknown[]) => signUpEmailMock(...args) },
    signIn: {
      email: (...args: unknown[]) => signInEmailMock(...args),
      social: (...args: unknown[]) => signInSocialMock(...args),
    },
    signOut: vi.fn(),
    sendVerificationEmail: (...args: unknown[]) =>
      sendVerificationEmailMock(...args),
    requestPasswordReset: (...args: unknown[]) => requestResetMock(...args),
    resetPassword: (...args: unknown[]) => resetMock(...args),
  },
}));

type User = ReturnType<typeof userEvent.setup>;

function renderAt(path: string) {
  const router = createAppRouter(
    createMemoryHistory({ initialEntries: [path] }),
  );
  render(<App router={router} />);
}

const english = (user: User) =>
  user.click(screen.getByRole('radio', { name: 'English' }));
const vietnamese = (user: User) =>
  user.click(screen.getByRole('radio', { name: 'Tiếng Việt' }));
const button = (name: string) => screen.findByRole('button', { name });
const valueOf = (label: string) =>
  screen.getByLabelText<HTMLInputElement>(label).value;

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubGlobal('fetch', fetchMock);
  fetchMock.mockImplementation(async () => Response.json({ google: false }));
  window.localStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('A note on an auth screen when the language changes', () => {
  it('rewords the missing field and the failure of sign-in', async () => {
    signInEmailMock.mockResolvedValue({
      error: { code: 'INVALID_EMAIL_OR_PASSWORD' },
    });
    const user = userEvent.setup();
    renderAt('/sign-in');

    await user.type(await screen.findByLabelText('Email'), 'bao@example.com');
    await user.click(await button('Đăng nhập'));
    expect(screen.getByText('Vui lòng nhập mật khẩu.')).toBeTruthy();
    await english(user);
    expect(screen.getByText('Please enter your password.')).toBeTruthy();
    expect(screen.queryByText('Vui lòng nhập mật khẩu.')).toBeNull();
    expect(valueOf('Email')).toBe('bao@example.com');

    await user.type(screen.getByLabelText('Password'), 'wrong-password');
    await user.click(await button('Sign in'));
    expect(screen.getByRole('alert').textContent).toContain(
      'Wrong email or password.',
    );
    await vietnamese(user);
    expect(screen.getByRole('alert').textContent).toContain(
      'Email hoặc mật khẩu không đúng.',
    );
    expect(valueOf('Mật khẩu')).toBe('wrong-password');
  });

  it('rewords the missing fields and the failure of sign-up', async () => {
    signUpEmailMock.mockRejectedValue(new Error('offline'));
    const user = userEvent.setup();
    renderAt('/sign-up');

    await user.type(await screen.findByLabelText('Email'), 'bao@example.com');
    await user.click(await button('Đăng ký'));
    await english(user);
    expect(screen.getByText('Please enter your name.')).toBeTruthy();
    expect(
      screen.getByText('A password needs at least 8 characters.'),
    ).toBeTruthy();
    expect(valueOf('Email')).toBe('bao@example.com');

    await user.type(screen.getByLabelText('Full name'), 'Bảo');
    await user.type(screen.getByLabelText('Password'), 'long-enough');
    await user.click(await button('Sign up'));
    expect(screen.getByRole('alert').textContent).toContain(
      'Could not complete the request right now.',
    );
    await vietnamese(user);
    expect(screen.getByRole('alert').textContent).toContain(
      'Không thể thực hiện yêu cầu lúc này.',
    );
    expect(valueOf('Họ và tên')).toBe('Bảo');
  });

  it('rewords the missing address and the failure of forgot-password', async () => {
    requestResetMock.mockResolvedValue({ error: { status: 429 } });
    const user = userEvent.setup();
    renderAt('/forgot-password');

    await user.click(await button('Gửi liên kết đặt lại'));
    await english(user);
    expect(screen.getByText('Please enter your email.')).toBeTruthy();

    await user.type(screen.getByLabelText('Email'), 'bao@example.com');
    await user.click(await button('Send reset link'));
    expect(screen.getByRole('alert').textContent).toContain(
      'You are going too fast.',
    );
    await vietnamese(user);
    expect(screen.getByRole('alert').textContent).toContain(
      'Bạn thao tác quá nhanh.',
    );
    expect(valueOf('Email')).toBe('bao@example.com');
  });

  it('rewords the wrong fields and the failure of reset-password', async () => {
    resetMock.mockResolvedValue({ error: { code: 'PASSWORD_TOO_LONG' } });
    const user = userEvent.setup();
    renderAt('/reset-password?token=abc');

    await user.type(await screen.findByLabelText('Mật khẩu mới'), 'short');
    await user.click(await button('Đặt lại mật khẩu'));
    await english(user);
    expect(
      screen.getByText('A password needs at least 8 characters.'),
    ).toBeTruthy();
    expect(screen.getByText('The two passwords do not match.')).toBeTruthy();
    expect(valueOf('New password')).toBe('short');

    await user.clear(screen.getByLabelText('New password'));
    await user.type(screen.getByLabelText('New password'), 'long-enough');
    await user.type(screen.getByLabelText('Enter it again'), 'long-enough');
    await user.click(await button('Reset password'));
    expect(screen.getByRole('alert').textContent).toContain(
      'A password has at most 128 characters.',
    );
    await vietnamese(user);
    expect(screen.getByRole('alert').textContent).toContain(
      'Mật khẩu tối đa 128 ký tự.',
    );
    expect(valueOf('Nhập lại mật khẩu')).toBe('long-enough');
  });

  it('rewords the link error, the missing address, and the failed resend of verify-email', async () => {
    sendVerificationEmailMock.mockRejectedValue(new Error('offline'));
    const user = userEvent.setup();
    renderAt('/verify-email?error=token_expired');

    await user.click(await button('Gửi lại email xác thực'));
    await english(user);
    expect(
      screen.getByText('Please enter your email to get a new link.'),
    ).toBeTruthy();
    expect(screen.getByText(/The verification link has expired/)).toBeTruthy();

    await user.type(
      screen.getByLabelText('Email for the new link'),
      'bao@example.com',
    );
    await user.click(await button('Resend verification email'));
    expect(
      screen.getByText(/Could not complete the request right now/),
    ).toBeTruthy();
    await vietnamese(user);
    expect(
      screen.getByText(/Không thể thực hiện yêu cầu lúc này/),
    ).toBeTruthy();
    expect(valueOf('Email nhận liên kết mới')).toBe('bao@example.com');
  });

  it('rewords the failure of a Google start', async () => {
    fetchMock.mockImplementation(async () => Response.json({ google: true }));
    signInSocialMock.mockResolvedValue({ error: {} });
    const user = userEvent.setup();
    renderAt('/sign-in');

    await user.click(await button('Tiếp tục với Google'));
    await english(user);

    expect(screen.getByRole('alert').textContent).toContain(
      'Could not sign in with Google.',
    );
  });
});
