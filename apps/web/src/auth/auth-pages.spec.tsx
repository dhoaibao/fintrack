import { createMemoryHistory } from '@tanstack/react-router';
import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../app.js';
import { THEME_KEY } from '../lib/theme.js';
import { createAppRouter } from '../routes.js';
import { mapAuthErrorMessage } from './auth-errors.js';

const useSessionMock = vi.fn();
const signUpEmailMock = vi.fn();
const signInEmailMock = vi.fn();
const signInSocialMock = vi.fn();
const fetchMock = vi.fn();
const sendVerificationEmailMock = vi.fn();
const flags = vi.hoisted(() => ({
  themeChoice: false,
  walletManagement: false,
  languageChoice: false,
}));

vi.mock('../lib/features.js', () => ({ FEATURES: flags }));

vi.mock('../lib/auth-client.js', () => ({
  authClient: {
    useSession: () => useSessionMock(),
    signUp: { email: (...args: unknown[]) => signUpEmailMock(...args) },
    signIn: {
      email: (...args: unknown[]) => signInEmailMock(...args),
      social: (...args: unknown[]) => signInSocialMock(...args),
    },
    signOut: vi.fn(),
    sendVerificationEmail: (...args: unknown[]) =>
      sendVerificationEmailMock(...args),
  },
}));

const PANEL_TITLE = 'Gõ như nhắn tin, sổ chi tiêu tự cập nhật.';
const CALLBACK = () => `${window.location.origin}/verify-email`;
const SESSION = {
  data: { user: { id: 'u1', name: 'Bảo', email: 'bao@example.com' } },
  isPending: false,
  isRefetching: false,
  error: null,
};

function setWidth(width: number) {
  Object.defineProperty(window, 'innerWidth', {
    value: width,
    writable: true,
    configurable: true,
  });
}

function renderAt(path: string, width = 1440) {
  setWidth(width);
  const router = createAppRouter(
    createMemoryHistory({ initialEntries: [path] }),
  );
  render(<App router={router} />);
  return router;
}

describe('Auth pages', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockImplementation(async () => Response.json({ google: false }));
    flags.themeChoice = false;
    window.localStorage.clear();
    delete document.documentElement.dataset.theme;
    useSessionMock.mockReturnValue({
      data: null,
      isPending: false,
      isRefetching: false,
      error: null,
    });
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it.each([
    ['/sign-in', 'Đăng nhập'],
    ['/sign-up', 'Đăng ký'],
  ])(
    'starts Google on %s without submitting email and handles a rejected initiation',
    async (path, passwordButton) => {
      fetchMock.mockResolvedValue(Response.json({ google: true }));
      let finish!: (value: unknown) => void;
      signInSocialMock.mockImplementation(
        () =>
          new Promise((resolve) => {
            finish = resolve;
          }),
      );
      const user = userEvent.setup();
      renderAt(path);

      const google = await screen.findByRole('button', {
        name: 'Tiếp tục với Google',
      });
      const email = screen.getByRole('button', { name: passwordButton });
      expect(google.getAttribute('type')).toBe('button');
      await user.click(google);
      await user.click(google);
      expect(google.hasAttribute('disabled')).toBe(true);
      expect(google.getAttribute('aria-busy')).toBe('true');
      expect(email.hasAttribute('disabled')).toBe(true);
      expect(signInSocialMock).toHaveBeenCalledOnce();
      expect(signInSocialMock).toHaveBeenCalledWith({
        provider: 'google',
        callbackURL: `${window.location.origin}/`,
        errorCallbackURL: `${window.location.origin}${path}`,
      });
      expect(signInEmailMock).not.toHaveBeenCalled();
      expect(signUpEmailMock).not.toHaveBeenCalled();
      await act(async () => finish({ error: { message: 'provider detail' } }));
      expect(screen.getByRole('alert').textContent).toContain(
        'Không thể đăng nhập bằng Google',
      );
      expect(screen.queryByText('provider detail')).toBeNull();
      expect(google.hasAttribute('disabled')).toBe(false);
      expect(email.hasAttribute('disabled')).toBe(false);
    },
  );

  it.each([
    ['/sign-in', 'Đăng nhập'],
    ['/sign-up', 'Đăng ký'],
  ])(
    'stays pending on %s while leaving for Google, until Back restores the page',
    async (path, passwordButton) => {
      fetchMock.mockResolvedValue(Response.json({ google: true }));
      signInSocialMock.mockResolvedValue({
        data: { redirect: true, url: 'https://accounts.google.com/o/oauth2' },
        error: null,
      });
      const user = userEvent.setup();
      renderAt(path);

      const google = await screen.findByRole('button', {
        name: 'Tiếp tục với Google',
      });
      const email = screen.getByRole('button', { name: passwordButton });
      await user.click(google);
      await user.click(google);
      expect(google.hasAttribute('disabled')).toBe(true);
      expect(google.getAttribute('aria-busy')).toBe('true');
      expect(email.hasAttribute('disabled')).toBe(true);
      expect(signInSocialMock).toHaveBeenCalledOnce();

      // The first showing of a page is not a restore.
      act(() => {
        window.dispatchEvent(new PageTransitionEvent('pageshow'));
      });
      expect(google.hasAttribute('disabled')).toBe(true);

      act(() => {
        window.dispatchEvent(
          new PageTransitionEvent('pageshow', { persisted: true }),
        );
      });
      expect(google.hasAttribute('disabled')).toBe(false);
      expect(google.hasAttribute('aria-busy')).toBe(false);
      expect(email.hasAttribute('disabled')).toBe(false);
      expect(screen.queryByRole('alert')).toBeNull();
      await user.click(google);
      expect(signInSocialMock).toHaveBeenCalledTimes(2);
    },
  );

  it.each([
    ['/sign-in', 'Đăng nhập', 'answers without an address'],
    ['/sign-up', 'Đăng ký', 'answers without an address'],
    ['/sign-in', 'Đăng nhập', 'throws'],
    ['/sign-up', 'Đăng ký', 'throws'],
  ])(
    'releases both buttons on %s (%s) when the start %s',
    async (path, passwordButton, outcome) => {
      fetchMock.mockResolvedValue(Response.json({ google: true }));
      if (outcome === 'throws') {
        signInSocialMock.mockRejectedValue(new Error('provider detail'));
      } else {
        signInSocialMock.mockResolvedValue({
          data: { redirect: false },
          error: null,
        });
      }
      const user = userEvent.setup();
      renderAt(path);

      const google = await screen.findByRole('button', {
        name: 'Tiếp tục với Google',
      });
      await user.click(google);
      expect((await screen.findByRole('alert')).textContent).toContain(
        'Không thể đăng nhập bằng Google',
      );
      expect(screen.queryByText('provider detail')).toBeNull();
      expect(google.hasAttribute('disabled')).toBe(false);
      expect(
        screen
          .getByRole('button', { name: passwordButton })
          .hasAttribute('disabled'),
      ).toBe(false);
    },
  );

  it.each(['/sign-in', '/sign-up'])(
    'shows the Google logo on %s until the start is pending',
    async (path) => {
      fetchMock.mockResolvedValue(Response.json({ google: true }));
      signInSocialMock.mockImplementation(() => new Promise(() => {}));
      const user = userEvent.setup();
      renderAt(path);

      const google = await screen.findByRole('button', {
        name: 'Tiếp tục với Google',
      });
      const logos = google.querySelectorAll('svg');
      expect(logos).toHaveLength(1);
      expect(logos[0]?.getAttribute('aria-hidden')).toBe('true');
      expect(google.querySelector('path[fill="#4285F4"]')).not.toBeNull();

      await user.click(google);
      expect(google.querySelector('path[fill="#4285F4"]')).toBeNull();
      expect(google.querySelectorAll('svg')).toHaveLength(1);
      expect(google.querySelector('svg.animate-button-spin')).not.toBeNull();
    },
  );

  it('keeps password sign-in and recovery available when the Google capability request fails', async () => {
    fetchMock.mockRejectedValue(new Error('Unavailable'));
    renderAt('/sign-in');
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/auth-config',
        expect.anything(),
      ),
    );
    expect(
      screen.queryByRole('button', { name: 'Tiếp tục với Google' }),
    ).toBeNull();
    expect(
      screen
        .getByRole('button', { name: 'Đăng nhập' })
        .hasAttribute('disabled'),
    ).toBe(false);
    expect(
      screen.getByRole('link', { name: 'Quên mật khẩu?' }).getAttribute('href'),
    ).toBe('/forgot-password');
  });

  it('shows a generic callback failure even if Google has since been disabled', async () => {
    renderAt('/sign-up?google=failed');
    expect((await screen.findByRole('alert')).textContent).toContain(
      'Không thể đăng nhập bằng Google',
    );
    expect(
      screen.getByRole('button', { name: 'Đăng ký' }).hasAttribute('disabled'),
    ).toBe(false);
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

  it('tells a disabled user so, with no way to resend', async () => {
    signInEmailMock.mockResolvedValueOnce({
      data: null,
      error: { code: 'BANNED_USER', status: 403 },
    });
    const user = userEvent.setup();
    renderAt('/sign-in');

    await user.type(await screen.findByLabelText('Email'), 'anh@example.com');
    await user.type(screen.getByLabelText('Mật khẩu'), 'matkhau123');
    await user.click(screen.getByRole('button', { name: 'Đăng nhập' }));

    expect(
      await screen.findByText(
        'Tài khoản của bạn đã bị vô hiệu hóa. Vui lòng liên hệ quản trị viên.',
      ),
    ).toBeTruthy();
    expect(
      screen.queryByRole('button', { name: 'Gửi lại email xác thực' }),
    ).toBeNull();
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
    expect(screen.getByText('Xác thực thành công')).toBeTruthy();
    expect(
      screen.getByText('Đăng nhập để mở không gian làm việc của bạn.'),
    ).toBeTruthy();
    expect(
      screen.getByRole('link', { name: 'Đăng nhập' }).getAttribute('href'),
    ).toBe('/sign-in');
    expect(router.state.location.pathname).toBe('/verify-email');
  });

  it.each([1440, 1024])(
    'draws the band panel beside the form at %ipx, without the sample card',
    async (width) => {
      renderAt('/sign-in', width);
      expect(await screen.findByText(PANEL_TITLE)).toBeTruthy();
      expect(
        screen.getByText(`© ${new Date().getFullYear()} FinTrack`),
      ).toBeTruthy();
      expect(screen.queryByText('Nhập nhanh')).toBeNull();
    },
  );

  it.each([900, 390])(
    'draws the logo row and no panel at %ipx',
    async (width) => {
      renderAt('/sign-up', width);
      expect(
        await screen.findByRole('heading', { name: 'Tạo tài khoản' }),
      ).toBeTruthy();
      expect(screen.getByText('FinTrack')).toBeTruthy();
      expect(screen.queryByText(PANEL_TITLE)).toBeNull();
    },
  );

  it('keeps the drawn controls with no behavior hidden', async () => {
    renderAt('/sign-in');
    await screen.findByRole('heading', { name: 'Đăng nhập' });
    expect(screen.queryByText('Ghi nhớ đăng nhập')).toBeNull();
    // "Quên mật khẩu?" is built since ADR-063; it is a link.
    expect(screen.getByRole('link', { name: 'Quên mật khẩu?' })).toBeTruthy();
    // The only button of the form sends it; no eye in the password field.
    expect(screen.getAllByRole('button')).toHaveLength(1);
  });

  it('checks the sign-in fields before sending anything', async () => {
    const user = userEvent.setup();
    renderAt('/sign-in');
    await user.click(await screen.findByRole('button', { name: 'Đăng nhập' }));
    expect(screen.getByText('Vui lòng nhập email.')).toBeTruthy();
    expect(screen.getByText('Vui lòng nhập mật khẩu.')).toBeTruthy();
    expect(signInEmailMock).not.toHaveBeenCalled();
  });

  it('resends from the unverified callout, keeping what was typed', async () => {
    signInEmailMock.mockResolvedValue({
      data: null,
      error: { code: 'EMAIL_NOT_VERIFIED', status: 403 },
    });
    sendVerificationEmailMock.mockResolvedValueOnce({
      data: { status: true },
      error: null,
    });
    const user = userEvent.setup();
    renderAt('/sign-in', 390);

    const email = await screen.findByLabelText('Email');
    await user.type(email, '  anh@example.com ');
    await user.type(screen.getByLabelText('Mật khẩu'), 'matkhau123');
    await user.click(screen.getByRole('button', { name: 'Đăng nhập' }));

    const callout = await screen.findByRole('alert');
    expect(signInEmailMock).toHaveBeenCalledWith({
      email: 'anh@example.com',
      password: 'matkhau123',
    });
    // The callout and the field around it are the ones that were there.
    expect(screen.getByLabelText('Email')).toBe(email);
    // The alert reads the message alone; the way to resend stands under it.
    expect(within(callout).queryByRole('button')).toBeNull();
    const resend = screen.getByRole('button', {
      name: 'Gửi lại email xác thực',
    });
    expect(callout.parentElement!.contains(resend)).toBe(true);

    await user.click(resend);
    expect(await screen.findByText('Đã gửi lại email xác thực')).toBeTruthy();
    expect(sendVerificationEmailMock).toHaveBeenCalledWith({
      email: 'anh@example.com',
      callbackURL: CALLBACK(),
    });

    sendVerificationEmailMock.mockRejectedValueOnce(new Error('offline'));
    await user.click(
      screen.getByRole('button', { name: 'Gửi lại email xác thực' }),
    );
    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toContain(
        mapAuthErrorMessage(null),
      );
    });
  });

  it('replaces the route with / after a sign-in, and redirects a session', async () => {
    signInEmailMock.mockImplementation(async () => {
      useSessionMock.mockReturnValue(SESSION);
      return { data: { user: SESSION.data.user }, error: null };
    });
    const user = userEvent.setup();
    const router = renderAt('/sign-in');
    await user.type(await screen.findByLabelText('Email'), 'bao@example.com');
    await user.type(screen.getByLabelText('Mật khẩu'), 'matkhau123');
    await user.click(screen.getByRole('button', { name: 'Đăng nhập' }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/');
    });
    expect(router.history.length).toBe(1);
  });

  it('keeps the sign-up checks and shows a failed sign-up in the callout', async () => {
    signUpEmailMock.mockResolvedValue({
      data: null,
      error: { code: 'USER_ALREADY_EXISTS', status: 422 },
    });
    const user = userEvent.setup();
    renderAt('/sign-up');
    await user.click(await screen.findByRole('button', { name: 'Đăng ký' }));
    expect(screen.getByText('Vui lòng nhập họ và tên.')).toBeTruthy();
    expect(screen.getByText('Vui lòng nhập email.')).toBeTruthy();
    expect(signUpEmailMock).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText('Họ và tên'), 'Bảo');
    await user.type(screen.getByLabelText('Email'), 'bao@example.com');
    await user.type(screen.getByLabelText('Mật khẩu'), 'matkhau123');
    await user.click(screen.getByRole('button', { name: 'Đăng ký' }));
    expect((await screen.findByRole('alert')).textContent).toBe(
      mapAuthErrorMessage({ code: 'USER_ALREADY_EXISTS', status: 422 }),
    );
    expect(screen.getByLabelText<HTMLInputElement>('Họ và tên').value).toBe(
      'Bảo',
    );
  });

  it('reads the check-your-inbox state, with a failed resend above the button', async () => {
    signUpEmailMock.mockResolvedValue({
      data: { user: { id: 'u1' } },
      error: null,
    });
    sendVerificationEmailMock.mockResolvedValue({
      data: null,
      error: { status: 429 },
    });
    const user = userEvent.setup();
    renderAt('/sign-up', 390);
    await user.type(await screen.findByLabelText('Họ và tên'), 'Bảo');
    await user.type(screen.getByLabelText('Email'), 'bao@example.com');
    await user.type(screen.getByLabelText('Mật khẩu'), 'matkhau123');
    await user.click(screen.getByRole('button', { name: 'Đăng ký' }));

    expect(await screen.findByText('Đã gửi tới bao@example.com')).toBeTruthy();
    expect(
      screen.getByText('Mở liên kết trong email để xác thực rồi đăng nhập.'),
    ).toBeTruthy();
    expect(
      screen
        .getByRole('link', { name: 'Quay lại đăng nhập' })
        .getAttribute('href'),
    ).toBe('/sign-in');

    const resend = screen.getByRole('button', {
      name: 'Gửi lại email xác thực',
    });
    await user.click(resend);
    const failure = await screen.findByRole('alert');
    expect(failure.textContent).toContain('Bạn thao tác quá nhanh');
    expect(
      failure.compareDocumentPosition(resend) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it('puts the error code of a link in the callout, over the resend form', async () => {
    const user = userEvent.setup();
    renderAt('/verify-email?error=token_expired', 390);
    const callout = await screen.findByRole('alert');
    expect(callout.textContent).toBe(
      `${mapAuthErrorMessage({ code: 'TOKEN_EXPIRED' })}Nhập email để nhận liên kết mới.`,
    );
    await user.click(
      screen.getByRole('button', { name: 'Gửi lại email xác thực' }),
    );
    expect(
      screen.getByText('Vui lòng nhập email để nhận liên kết mới.'),
    ).toBeTruthy();
    expect(sendVerificationEmailMock).not.toHaveBeenCalled();
  });

  it('holds the verification screen while the session is read', async () => {
    useSessionMock.mockReturnValue({
      data: null,
      isPending: true,
      isRefetching: false,
      error: null,
    });
    renderAt('/verify-email');
    expect(
      await screen.findByRole('status', { name: 'Đang kiểm tra xác thực' }),
    ).toBeTruthy();
    expect(
      screen.getByRole('heading', { name: 'Đang kiểm tra xác thực' }),
    ).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Đăng nhập' })).toBeNull();
  });

  it('leaves the theme alone while the choice is closed, and applies it once open', async () => {
    window.localStorage.setItem(THEME_KEY, 'dark');
    renderAt('/sign-in');
    await screen.findByRole('heading', { name: 'Đăng nhập' });
    expect(document.documentElement.dataset.theme).toBeUndefined();

    cleanup();
    flags.themeChoice = true;
    renderAt('/sign-in');
    await screen.findByRole('heading', { name: 'Đăng nhập' });
    expect(document.documentElement.dataset.theme).toBe('dark');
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

describe('the language of the auth pages (ADR-090)', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockImplementation(async () => Response.json({ google: true }));
    flags.languageChoice = true;
    window.localStorage.clear();
    useSessionMock.mockReturnValue({
      data: null,
      isPending: false,
      isRefetching: false,
      error: null,
    });
    signUpEmailMock.mockResolvedValue({ data: {}, error: null });
  });

  afterEach(() => {
    cleanup();
    flags.languageChoice = false;
    window.localStorage.clear();
    vi.unstubAllGlobals();
  });

  async function fillSignUp(
    user: ReturnType<typeof userEvent.setup>,
    labels: { name: string; password: string; submit: string },
  ) {
    await user.type(await screen.findByLabelText(labels.name), 'Bảo');
    await user.type(screen.getByLabelText('Email'), 'bao@example.com');
    await user.type(screen.getByLabelText(labels.password), 'Password123!');
    await user.click(screen.getByRole('button', { name: labels.submit }));
  }

  it('offers no choice and sends no language while the flag is off', async () => {
    flags.languageChoice = false;
    window.localStorage.setItem('fintrack.language', 'en');
    const user = userEvent.setup();
    renderAt('/sign-up');

    await fillSignUp(user, {
      name: 'Họ và tên',
      password: 'Mật khẩu',
      submit: 'Đăng ký',
    });

    expect(signUpEmailMock).toHaveBeenCalledWith({
      name: 'Bảo',
      email: 'bao@example.com',
      password: 'Password123!',
      callbackURL: CALLBACK(),
    });
    expect(screen.queryByRole('radio', { name: 'English' })).toBeNull();
  });

  it('switches the screen at once and keeps the choice on the device', async () => {
    const user = userEvent.setup();
    renderAt('/sign-in');
    await screen.findByRole('radiogroup', { name: 'Ngôn ngữ' });

    await user.click(screen.getByRole('radio', { name: 'English' }));

    expect(
      await screen.findByRole('heading', { name: 'Sign in' }),
    ).toBeTruthy();
    expect(screen.getByRole('radiogroup', { name: 'Language' })).toBeTruthy();
    expect(screen.getByLabelText('Password')).toBeTruthy();
    expect(window.localStorage.getItem('fintrack.language')).toBe('en');
  });

  it.each([
    ['en', { name: 'Full name', password: 'Password', submit: 'Sign up' }],
    ['vi', { name: 'Họ và tên', password: 'Mật khẩu', submit: 'Đăng ký' }],
  ])('sends %s with an email sign-up', async (language, labels) => {
    window.localStorage.setItem('fintrack.language', language);
    const user = userEvent.setup();
    renderAt('/sign-up');

    await fillSignUp(user, labels);

    expect(signUpEmailMock).toHaveBeenCalledWith(
      expect.objectContaining({ language }),
    );
  });

  it('sends the language with a Google sign-in', async () => {
    window.localStorage.setItem('fintrack.language', 'en');
    signInSocialMock.mockResolvedValue({ error: { message: 'detail' } });
    const user = userEvent.setup();
    renderAt('/sign-up');

    await user.click(
      await screen.findByRole('button', { name: 'Continue with Google' }),
    );

    expect(signInSocialMock).toHaveBeenCalledWith(
      expect.objectContaining({ additionalData: { language: 'en' } }),
    );
    expect(screen.getByRole('alert').textContent).toContain(
      'Could not sign in with Google',
    );
  });

  it('words a refused sign-in in English', async () => {
    window.localStorage.setItem('fintrack.language', 'en');
    signInEmailMock.mockResolvedValue({
      error: { code: 'INVALID_EMAIL_OR_PASSWORD', status: 401 },
    });
    const user = userEvent.setup();
    renderAt('/sign-in');

    await user.type(await screen.findByLabelText('Email'), 'bao@example.com');
    await user.type(screen.getByLabelText('Password'), 'wrong-password');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    expect((await screen.findByRole('alert')).textContent).toBe(
      'Wrong email or password.',
    );
  });

  it.each([
    ['/forgot-password', 'Forgot password'],
    ['/reset-password?token=t', 'Set a new password'],
    ['/reset-password?error=INVALID_TOKEN', 'Could not reset the password'],
    ['/verify-email', 'Email verified'],
    ['/verify-email?error=token_expired', 'Verification not completed'],
  ])('writes %s in English', async (path, heading) => {
    window.localStorage.setItem('fintrack.language', 'en');
    renderAt(path);

    expect(await screen.findByRole('heading', { name: heading })).toBeTruthy();
  });

  it('words the failure of a link in English on its first paint', async () => {
    window.localStorage.setItem('fintrack.language', 'en');
    renderAt('/verify-email?error=token_expired');

    expect((await screen.findByRole('alert')).textContent).toContain(
      'The verification link has expired.',
    );
  });
});
