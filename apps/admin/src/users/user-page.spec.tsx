import type { AdminUser } from '@fintrack/shared';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { UserAction } from '../lib/api.js';
import { setSession } from '../test/fake-auth.js';
import {
  account,
  fakeApi,
  json,
  OTHER_ID,
  OWN_ID,
  page,
  refusal,
  renderAt,
} from '../test/helpers.js';

vi.mock('../lib/auth-client.js', async () => ({
  authClient: (await import('../test/fake-auth.js')).fakeAuthClient,
}));

beforeEach(() => setSession(OWN_ID));
afterEach(() => vi.unstubAllGlobals());

const SELF =
  'Bạn không thể thực hiện thao tác này với chính tài khoản của mình.';
const IS_ADMIN =
  'Hãy thu hồi quyền quản trị trước khi vô hiệu hóa tài khoản này.';
const NOT_VERIFIED =
  'Chỉ cấp quyền cho tài khoản đã xác thực email và đang hoạt động.';
const OTHER = 'Không thể thực hiện yêu cầu lúc này. Vui lòng thử lại.';

/** Serves one account; a POST answers `onAction`. */
function serve(target: AdminUser, onAction?: () => Response) {
  return fakeApi(({ method, url }) => {
    if (method === 'POST') return onAction ? onAction() : json(target);
    if (url.pathname === '/api/admin/users') return page([target]);
    return json(target);
  });
}

async function open(target: AdminUser, search = '') {
  renderAt(`/users/${target.id}${search}`);
  await screen.findByText(target.email);
}

const button = (name: string) => screen.getByRole('button', { name });

const isOff = (name: string) => (button(name) as HTMLButtonElement).disabled;

const reasonUnder = (name: string) =>
  document.getElementById(
    button(name).getAttribute('aria-describedby') ?? 'none',
  )?.textContent;

const fields = () =>
  Object.fromEntries(
    screen
      .getAllByRole('term')
      .map((term) => [term.textContent, term.nextElementSibling?.textContent]),
  );

describe('the detail of a user', () => {
  it('shows the fields of the account', async () => {
    const target = account({ signInMethods: ['password', 'google'] });
    serve(target);

    await open(target);

    expect(fields()).toEqual({
      Tên: 'Lan Nguyễn',
      Email: 'lan@example.com',
      'Đăng nhập bằng': 'Mật khẩu, Google',
      'Ngày tạo': '03/01/2026',
      'Hoạt động gần nhất': '04/03/2026',
      'Số không gian': '2',
      'Vai trò': 'Người dùng',
      'Trạng thái': 'Đang hoạt động',
    });
  });

  it('shows the reason of a disabled account, and a dash where there is nothing', async () => {
    const target = account({
      disabled: true,
      disableReason: 'spam',
      lastActiveAt: null,
      signInMethods: [],
    });
    serve(target);

    await open(target);

    expect(fields()).toMatchObject({
      'Đăng nhập bằng': '—',
      'Hoạt động gần nhất': '—',
      'Trạng thái': 'Đã vô hiệu hóa',
      'Lý do vô hiệu hóa': 'spam',
    });
    expect(isOff('Kích hoạt lại')).toBe(false);
    expect(isOff('Cấp quyền quản trị')).toBe(true);
    expect(reasonUnder('Cấp quyền quản trị')).toBe(NOT_VERIFIED);
  });

  it('turns every action off on your own account', async () => {
    const target = account({ id: OWN_ID, role: 'admin' });
    serve(target);

    await open(target);

    for (const name of [
      'Vô hiệu hóa',
      'Đăng xuất mọi thiết bị',
      'Thu hồi quyền quản trị',
    ]) {
      expect(isOff(name)).toBe(true);
      expect(reasonUnder(name)).toBe(SELF);
    }
  });

  it('keeps another admin from being disabled', async () => {
    const target = account({ role: 'admin' });
    serve(target);

    await open(target);

    expect(isOff('Vô hiệu hóa')).toBe(true);
    expect(reasonUnder('Vô hiệu hóa')).toBe(IS_ADMIN);
    expect(isOff('Đăng xuất mọi thiết bị')).toBe(false);
    expect(isOff('Thu hồi quyền quản trị')).toBe(false);
  });

  it('grants no rights to an unverified account', async () => {
    const target = account({ emailVerified: false });
    serve(target);

    await open(target);

    expect(isOff('Cấp quyền quản trị')).toBe(true);
    expect(reasonUnder('Cấp quyền quản trị')).toBe(NOT_VERIFIED);
    expect(isOff('Vô hiệu hóa')).toBe(false);
  });

  it('leads back to the list with its search', async () => {
    const target = account();
    serve(target);

    await open(target, '?q=lan&filter=disabled');

    expect(
      screen.getByRole('link', { name: 'Người dùng' }).getAttribute('href'),
    ).toBe('/?q=lan&filter=disabled');
  });
});

const DIALOGS: [UserAction, Partial<AdminUser>, string, string, string][] = [
  [
    'disable',
    {},
    'Vô hiệu hóa',
    'Vô hiệu hóa tài khoản này?',
    'Đã vô hiệu hóa tài khoản.',
  ],
  [
    'enable',
    { disabled: true },
    'Kích hoạt lại',
    'Kích hoạt lại tài khoản này?',
    'Đã kích hoạt lại tài khoản.',
  ],
  [
    'sign-out-all',
    {},
    'Đăng xuất mọi thiết bị',
    'Đăng xuất mọi thiết bị?',
    'Đã đăng xuất mọi thiết bị.',
  ],
  [
    'grant-admin',
    {},
    'Cấp quyền quản trị',
    'Cấp quyền quản trị?',
    'Đã cấp quyền quản trị.',
  ],
  [
    'revoke-admin',
    { role: 'admin' },
    'Thu hồi quyền quản trị',
    'Thu hồi quyền quản trị?',
    'Đã thu hồi quyền quản trị.',
  ],
];

const toast = (title: string) =>
  screen.findByText(title, { selector: '[data-toast-title]' });

describe('the actions', () => {
  it.each(DIALOGS)(
    '%s is confirmed before it is sent',
    async (action, state, label, title, done) => {
      const target = account(state);
      const calls = serve(target);
      const user = userEvent.setup();
      await open(target);
      const sent = () => calls.filter(({ method }) => method === 'POST');

      await user.click(button(label));
      let dialog = await screen.findByRole('alertdialog', { name: title });
      await user.click(within(dialog).getByRole('button', { name: 'Hủy' }));
      expect(screen.queryByRole('alertdialog')).toBeNull();
      expect(sent()).toEqual([]);

      await user.click(button(label));
      dialog = await screen.findByRole('alertdialog', { name: title });
      await user.click(within(dialog).getByRole('button', { name: label }));

      expect(await toast(done)).toBeDefined();
      expect(screen.queryByRole('alertdialog')).toBeNull();
      expect(sent().map(({ url }) => url.pathname)).toEqual([
        `/api/admin/users/${OTHER_ID}/${action}`,
      ]);
    },
  );

  it('sends the reason of a disable and shows the account as it now is', async () => {
    const target = account();
    const disabled = account({ disabled: true, disableReason: 'spam' });
    const calls = serve(target, () => json(disabled));
    const user = userEvent.setup();
    await open(target);

    await user.click(button('Vô hiệu hóa'));
    const dialog = await screen.findByRole('alertdialog');
    expect(dialog.textContent).toContain('Dữ liệu của họ được giữ nguyên.');
    const reason = within(dialog).getByLabelText(
      'Lý do (chỉ quản trị viên thấy)',
    );
    expect(reason.getAttribute('maxlength')).toBe('200');
    await user.type(reason, 'spam');
    await user.click(
      within(dialog).getByRole('button', { name: 'Vô hiệu hóa' }),
    );

    expect(
      await screen.findByRole('button', { name: 'Kích hoạt lại' }),
    ).toBeDefined();
    expect(fields()['Lý do vô hiệu hóa']).toBe('spam');
    expect(calls.find(({ method }) => method === 'POST')?.body).toBe(
      '{"reason":"spam"}',
    );
  });

  it.each([
    ['SELF_ACTION', 409, SELF],
    ['TARGET_IS_ADMIN', 409, IS_ADMIN],
    ['NOT_VERIFIED', 409, NOT_VERIFIED],
    ['TARGET_DISABLED', 409, NOT_VERIFIED],
    ['LAST_ADMIN', 409, 'Cần giữ lại ít nhất một quản trị viên.'],
    ['INTERNAL_ERROR', 500, OTHER],
  ] as const)(
    'keeps the dialog open on %s and says why',
    async (code, status, message) => {
      const target = account();
      serve(target, () => refusal(code, status));
      const user = userEvent.setup();
      await open(target);

      await user.click(button('Cấp quyền quản trị'));
      const dialog = await screen.findByRole('alertdialog');
      await user.click(
        within(dialog).getByRole('button', { name: 'Cấp quyền quản trị' }),
      );

      expect((await within(dialog).findByRole('alert')).textContent).toBe(
        message,
      );
      expect(screen.getByRole('alertdialog')).toBe(dialog);
    },
  );

  it('shows the not-admin screen when the right is taken away', async () => {
    const target = account();
    serve(target, () => refusal('FORBIDDEN', 403));
    const user = userEvent.setup();
    await open(target);

    await user.click(button('Đăng xuất mọi thiết bị'));
    const dialog = await screen.findByRole('alertdialog');
    await user.click(
      within(dialog).getByRole('button', { name: 'Đăng xuất mọi thiết bị' }),
    );

    expect(
      await screen.findByText('Tài khoản này không có quyền quản trị.'),
    ).toBeDefined();
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
  });
});
