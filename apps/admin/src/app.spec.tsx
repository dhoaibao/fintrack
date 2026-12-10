import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeAuthClient, setSession } from './test/fake-auth.js';
import {
  account,
  fakeApi,
  OWN_ID,
  page,
  refusal,
  renderAt,
} from './test/helpers.js';

vi.mock('./lib/auth-client.js', async () => ({
  authClient: (await import('./test/fake-auth.js')).fakeAuthClient,
}));

beforeEach(() => {
  vi.clearAllMocks();
  setSession(null);
  window.localStorage.clear();
});

afterEach(() => vi.unstubAllGlobals());

const NOT_ADMIN = 'Tài khoản này không có quyền quản trị.';

const signInHeading = () =>
  screen.findByRole('heading', { name: 'Đăng nhập quản trị' });

async function fillAndSubmit(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText('Email'), ' admin@example.com ');
  await user.type(screen.getByLabelText('Mật khẩu'), 'a-long-password');
  await user.click(screen.getByRole('button', { name: 'Đăng nhập' }));
}

describe('the sign-in screen', () => {
  it('offers email and password only, and asks for no admin data', async () => {
    const calls = fakeApi(() => page([]));
    renderAt('/');

    expect(await signInHeading()).toBeDefined();
    expect(screen.getByText('FinTrack Quản trị')).toBeDefined();
    expect(
      screen.getByText(/chỉ hỗ trợ đăng nhập bằng email và mật khẩu/),
    ).toBeDefined();
    expect(screen.getAllByRole('button')).toHaveLength(1);
    expect(screen.queryByRole('link')).toBeNull();
    expect(calls).toEqual([]);
  });

  it('asks for both fields before it sends anything', async () => {
    renderAt('/sign-in');
    await signInHeading();

    await userEvent
      .setup()
      .click(screen.getByRole('button', { name: 'Đăng nhập' }));

    expect(screen.getByText('Vui lòng nhập email.')).toBeDefined();
    expect(screen.getByText('Vui lòng nhập mật khẩu.')).toBeDefined();
    expect(fakeAuthClient.signIn.email).not.toHaveBeenCalled();
  });

  it('shows a refused sign-in in the danger callout', async () => {
    fakeAuthClient.signIn.email.mockResolvedValue({
      error: { code: 'INVALID_EMAIL_OR_PASSWORD' },
    });
    const user = userEvent.setup();
    renderAt('/sign-in');
    await signInHeading();

    await fillAndSubmit(user);

    expect((await screen.findByRole('alert')).textContent).toBe(
      'Email hoặc mật khẩu không đúng.',
    );
  });

  it('leads an admin to the users', async () => {
    fakeApi(() => page([account()]));
    fakeAuthClient.signIn.email.mockImplementation(async () => {
      setSession(OWN_ID);
      return { error: null };
    });
    const user = userEvent.setup();
    renderAt('/sign-in');
    await signInHeading();

    await fillAndSubmit(user);

    expect(
      await screen.findByRole('heading', { name: 'Người dùng' }),
    ).toBeDefined();
    expect(fakeAuthClient.signIn.email).toHaveBeenCalledWith({
      email: 'admin@example.com',
      password: 'a-long-password',
    });
  });
});

describe('the admin gate', () => {
  beforeEach(() => setSession(OWN_ID));

  it('holds the screens back until the server has answered', async () => {
    fakeApi(() => new Promise<Response>(() => {}));
    renderAt('/');

    expect(
      await screen.findByRole('main', { name: 'Đang tải phiên đăng nhập' }),
    ).toBeDefined();
    expect(screen.queryByRole('banner')).toBeNull();
  });

  it('tells an account that is not an admin, and signs it out', async () => {
    fakeApi(() => refusal('FORBIDDEN', 403));
    const user = userEvent.setup();
    renderAt('/');

    expect(await screen.findByText(NOT_ADMIN)).toBeDefined();
    expect(screen.queryByRole('banner')).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Đăng xuất' }));

    expect(await signInHeading()).toBeDefined();
    expect(fakeAuthClient.signOut).toHaveBeenCalled();
  });

  it('signs out and asks to sign in again after a 401', async () => {
    fakeApi(() => refusal('UNAUTHORIZED', 401));
    renderAt('/');

    expect(await signInHeading()).toBeDefined();
    expect(fakeAuthClient.signOut).toHaveBeenCalledTimes(1);
  });

  it('offers another try when the server fails', async () => {
    let fail = true;
    fakeApi(() => (fail ? refusal('INTERNAL_ERROR', 500) : page([account()])));
    const user = userEvent.setup();
    renderAt('/');

    const retry = await screen.findByRole('button', { name: 'Thử lại' });
    fail = false;
    await user.click(retry);

    expect(await screen.findByText('lan@example.com')).toBeDefined();
  });

  it('has a header with the theme choice and the way out', async () => {
    fakeApi(() => page([account()]));
    const user = userEvent.setup();
    renderAt('/');
    const header = await screen.findByRole('banner');
    expect(document.documentElement.dataset.theme).toBe('light');

    const themes = within(header).getByRole('radiogroup', {
      name: 'Giao diện',
    });
    expect(
      within(themes)
        .getAllByRole('radio')
        .map((radio) => radio.textContent),
    ).toEqual(['Sáng', 'Tối', 'Hệ thống']);
    await user.click(within(themes).getByRole('radio', { name: 'Tối' }));
    expect(document.documentElement.dataset.theme).toBe('dark');

    await user.click(within(header).getByRole('button', { name: 'Đăng xuất' }));

    expect(await signInHeading()).toBeDefined();
    expect(fakeAuthClient.signOut).toHaveBeenCalled();
  });
});
