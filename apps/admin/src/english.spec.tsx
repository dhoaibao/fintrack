import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LANGUAGE_KEY } from './lib/language.js';
import { fakeAuthClient, setSession } from './test/fake-auth.js';
import {
  account,
  fakeApi,
  json,
  OTHER_ID,
  OWN_ID,
  page,
  refusal,
  renderAt,
} from './test/helpers.js';

const flags = vi.hoisted(() => ({ languageChoice: true }));

vi.mock('./lib/features.js', () => ({ FEATURES: flags }));
vi.mock('./lib/auth-client.js', async () => ({
  authClient: (await import('./test/fake-auth.js')).fakeAuthClient,
}));

const setWidth = (width: number) =>
  Object.defineProperty(window, 'innerWidth', {
    value: width,
    writable: true,
    configurable: true,
  });

const admin = account({ id: OWN_ID, role: 'admin' });
const other = account({ role: 'admin' });

/** The list, one's own account, and an admin whose revoke is refused. */
function serve() {
  fakeApi(({ method, url }) => {
    if (method === 'POST') return refusal('LAST_ADMIN', 409);
    if (url.pathname.endsWith(OWN_ID)) return json(admin);
    if (url.pathname.endsWith(OTHER_ID)) return json(other);
    return page([admin, other]);
  });
}

beforeEach(() => {
  window.localStorage.clear();
  flags.languageChoice = true;
  setWidth(1440);
  fakeAuthClient.signIn.email.mockReset();
});

afterEach(() => {
  setWidth(1024);
  vi.unstubAllGlobals();
  setSession(null);
});

describe('the signed-out screen in English (ADR-090)', () => {
  it.each([1440, 390])(
    'changes language at once, with the failure on it, at %ipx',
    async (width) => {
      setWidth(width);
      setSession(null);
      fakeAuthClient.signIn.email.mockResolvedValue({
        error: { code: 'INVALID_EMAIL_OR_PASSWORD' },
      });
      const user = userEvent.setup();
      renderAt('/sign-in');
      await user.type(await screen.findByLabelText('Email'), 'a@example.com');
      await user.type(screen.getByLabelText('Mật khẩu'), 'wrong-password');
      await user.click(screen.getByRole('button', { name: 'Đăng nhập' }));
      expect((await screen.findByRole('alert')).textContent).toBe(
        'Email hoặc mật khẩu không đúng.',
      );

      await user.click(screen.getByRole('radio', { name: 'English' }));

      expect(
        screen.getByRole('heading', { name: 'Admin sign in' }),
      ).toBeTruthy();
      expect(screen.getByRole('alert').textContent).toBe(
        'Wrong email or password.',
      );
      expect(window.localStorage.getItem(LANGUAGE_KEY)).toBe('en');
      expect(fakeAuthClient.signIn.email).toHaveBeenCalledWith({
        email: 'a@example.com',
        password: 'wrong-password',
      });

      await user.click(screen.getByRole('radio', { name: 'Tiếng Việt' }));
      expect(screen.getByRole('alert').textContent).toBe(
        'Email hoặc mật khẩu không đúng.',
      );
    },
  );
});

describe('the screens of an English account (ADR-090)', () => {
  beforeEach(() => {
    window.localStorage.setItem(LANGUAGE_KEY, 'vi');
    setSession(OWN_ID, 'en');
    serve();
  });

  it.each([1440, 390])(
    'lists the users in English at %ipx, with no language control',
    async (width) => {
      setWidth(width);
      renderAt('/');

      expect(
        await screen.findByRole('heading', { name: 'Users' }),
      ).toBeTruthy();
      expect(screen.getByRole('radiogroup', { name: 'Theme' })).toBeTruthy();
      expect(screen.queryByRole('radio', { name: 'English' })).toBeNull();
      expect(screen.getByRole('button', { name: 'Sign out' })).toBeTruthy();
      expect(screen.getByText('FinTrack Admin')).toBeTruthy();
      expect(document.title).toBe('FinTrack Admin');
      expect(document.documentElement.lang).toBe('en');
      expect(window.localStorage.getItem(LANGUAGE_KEY)).toBe('en');
      await waitFor(() =>
        expect(screen.getAllByText('Active')).toHaveLength(2),
      );
      expect(screen.getAllByText('03/01/2026')).toHaveLength(2);
    },
  );

  it('says in English why an action is off on your own account', async () => {
    renderAt(`/users/${OWN_ID}`);

    expect(
      await screen.findByRole('heading', { name: 'User details' }),
    ).toBeTruthy();
    expect(await screen.findByText('Signs in with')).toBeTruthy();
    expect(
      screen.getAllByText('You cannot do this to your own account.'),
    ).toHaveLength(3);
  });

  it('words a refusal of the server in English', async () => {
    const user = userEvent.setup();
    renderAt(`/users/${OTHER_ID}`);

    await user.click(
      await screen.findByRole('button', { name: 'Revoke admin' }),
    );
    const dialog = await screen.findByRole('alertdialog', {
      name: 'Revoke admin?',
    });
    expect(within(dialog).getByRole('button', { name: 'Cancel' })).toBeTruthy();
    await user.click(
      within(dialog).getByRole('button', { name: 'Revoke admin' }),
    );

    expect((await within(dialog).findByRole('alert')).textContent).toBe(
      'At least one admin has to remain.',
    );
  });

  it('stays Vietnamese while the choice is closed', async () => {
    flags.languageChoice = false;
    renderAt('/');

    expect(
      await screen.findByRole('heading', { name: 'Người dùng' }),
    ).toBeTruthy();
    expect(screen.getByText('FinTrack Quản trị')).toBeTruthy();
  });
});

describe('the rest of an English admin app (ADR-090)', () => {
  beforeEach(() => setSession(OWN_ID, 'en'));

  it('says that the session is loading, then that access is refused', async () => {
    let answer!: (response: Response) => void;
    fakeApi(
      () =>
        new Promise<Response>((resolve) => {
          answer = resolve;
        }),
    );
    renderAt('/');

    expect(
      await screen.findByRole('main', { name: 'Loading your session' }),
    ).toBeTruthy();
    answer(refusal('FORBIDDEN', 403));

    expect(
      await screen.findByText('This account has no admin access.'),
    ).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeTruthy();
  });

  it('says that a region did not load, and offers to try again', async () => {
    fakeApi(() => json({}, 500));
    renderAt('/');

    expect(
      (await screen.findByRole('alert', {}, { timeout: 4000 })).textContent,
    ).toBe('Could not complete the request right now. Please try again.');
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
  });

  it.each([1440, 390])('confirms an action at %ipx', async (width) => {
    setWidth(width);
    fakeApi(({ url }) =>
      url.pathname.includes(OTHER_ID) ? json(other) : page([admin, other]),
    );
    const user = userEvent.setup();
    renderAt(`/users/${OTHER_ID}`);

    await user.click(
      await screen.findByRole('button', { name: 'Revoke admin' }),
    );
    await user.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', {
        name: 'Revoke admin',
      }),
    );

    expect(await screen.findByText('Admin revoked.')).toBeTruthy();
  });

  it.each([
    [account({ role: 'admin' }), 'Revoke the admin role before disabling'],
    [account({ emailVerified: false }), 'Only an active account'],
  ])('says in English why an action is off for %#', async (target, reason) => {
    fakeApi(({ url }) =>
      url.pathname.includes(OTHER_ID) ? json(target) : page([admin, target]),
    );
    renderAt(`/users/${OTHER_ID}`);

    expect(await screen.findByText(new RegExp(reason))).toBeTruthy();
  });
});
