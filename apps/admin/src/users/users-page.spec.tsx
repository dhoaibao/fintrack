import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setSession } from '../test/fake-auth.js';
import {
  account,
  fakeApi,
  OTHER_ID,
  OWN_ID,
  page,
  refusal,
  renderAt,
  type Call,
} from '../test/helpers.js';

vi.mock('../lib/auth-client.js', async () => ({
  authClient: (await import('../test/fake-auth.js')).fakeAuthClient,
}));

beforeEach(() => setSession(OWN_ID));
afterEach(() => vi.unstubAllGlobals());

const USERS = [
  account(),
  account({
    id: OWN_ID,
    name: 'An Trần',
    email: 'an@example.com',
    role: 'admin',
  }),
  account({
    id: '0197a3c4-0000-7000-8000-000000000003',
    email: 'off@example.com',
    disabled: true,
    emailVerified: false,
  }),
  account({
    id: '0197a3c4-0000-7000-8000-000000000004',
    email: 'new@example.com',
    emailVerified: false,
  }),
];

const row = async (email: string) =>
  (await screen.findByText(email)).closest('a')!;

/** The searches sent to the list, without the one of the gate. */
const asked = (calls: Call[]) =>
  calls.map(({ url }) => url.search).filter((search) => search !== '');

describe('the list of users', () => {
  it('shows name, email, badges, and the created date', async () => {
    fakeApi(() => page(USERS));
    renderAt('/');

    const plain = within(await row('lan@example.com'));
    expect(plain.getByText('Lan Nguyễn')).toBeDefined();
    expect(plain.getByText('Đang hoạt động')).toBeDefined();
    // 20:00 UTC is the next day in Vietnam.
    expect(plain.getByText('03/01/2026')).toBeDefined();
    expect(plain.queryByText('Quản trị viên')).toBeNull();

    const admin = within(await row('an@example.com'));
    expect(admin.getByText('Quản trị viên')).toBeDefined();

    const off = within(await row('off@example.com'));
    expect(off.getByText('Đã vô hiệu hóa')).toBeDefined();
    expect(off.queryByText('Chưa xác thực email')).toBeNull();

    const unverified = within(await row('new@example.com'));
    expect(unverified.getByText('Chưa xác thực email')).toBeDefined();
    expect(unverified.queryByText('Đang hoạt động')).toBeNull();
  });

  it.each([
    ['Quản trị viên', 'admin'],
    ['Đã vô hiệu hóa', 'disabled'],
    ['Chưa xác thực', 'unverified'],
  ])(
    'asks for the chip %s and keeps it in the address',
    async (label, value) => {
      const calls = fakeApi(() => page(USERS));
      const user = userEvent.setup();
      const router = renderAt('/');
      const chip = await screen.findByRole('button', { name: label });

      await user.click(chip);

      await waitFor(() => expect(asked(calls)).toContain(`?filter=${value}`));
      expect(chip.getAttribute('aria-pressed')).toBe('true');
      expect(
        screen
          .getByRole('button', { name: 'Tất cả' })
          .getAttribute('aria-pressed'),
      ).toBe('false');
      expect(router.state.location.search).toEqual({ filter: value });
    },
  );

  it('searches once typing stops, and keeps the search with the user', async () => {
    const calls = fakeApi(() => page(USERS));
    const user = userEvent.setup();
    const router = renderAt('/');

    await user.type(
      await screen.findByRole('searchbox', {
        name: 'Tìm theo tên hoặc email',
      }),
      'lan',
    );

    await waitFor(() =>
      expect(router.state.location.search).toEqual({ q: 'lan' }),
    );
    await waitFor(() => expect(asked(calls)).toContain('?query=lan'));
    expect(asked(calls)).toEqual(['?query=lan']);
    expect((await row('lan@example.com')).getAttribute('href')).toBe(
      `/users/${OTHER_ID}?q=lan`,
    );
  });

  it('starts from the search and filter of the address', async () => {
    const calls = fakeApi(() => page(USERS));
    renderAt('/?q=an&filter=admin');

    const field = await screen.findByRole('searchbox');
    expect((field as HTMLInputElement).value).toBe('an');
    await waitFor(() =>
      expect(asked(calls)).toContain('?query=an&filter=admin'),
    );
  });

  it('loads the next page with the cursor of the one before', async () => {
    const calls = fakeApi(({ url }) =>
      url.searchParams.has('cursor')
        ? page([account({ id: OWN_ID, email: 'later@example.com' })])
        : page([account()], OTHER_ID),
    );
    const user = userEvent.setup();
    renderAt('/');

    await user.click(await screen.findByRole('button', { name: 'Xem thêm' }));

    expect(await screen.findByText('later@example.com')).toBeDefined();
    expect(screen.getByText('lan@example.com')).toBeDefined();
    expect(asked(calls)).toContain(`?cursor=${OTHER_ID}`);
    expect(screen.queryByRole('button', { name: 'Xem thêm' })).toBeNull();
  });

  it('loads and fails by itself, with another try', async () => {
    let answer: () => Response | Promise<Response> = () => page(USERS);
    fakeApi(({ url }) =>
      url.searchParams.get('filter') === 'admin' ? answer() : page(USERS),
    );
    const user = userEvent.setup();
    renderAt('/');
    await row('lan@example.com');

    answer = () => refusal('INTERNAL_ERROR', 500);
    await user.click(screen.getByRole('button', { name: 'Quản trị viên' }));
    expect(
      await screen.findByRole('status', { name: 'Đang tải…' }),
    ).toBeDefined();
    const retry = await screen.findByRole('button', { name: 'Thử lại' });

    answer = () => page([account({ email: 'only@example.com' })]);
    await user.click(retry);
    expect(await screen.findByText('only@example.com')).toBeDefined();
  });

  it('says when nothing matches', async () => {
    fakeApi(() => page([]));
    renderAt('/?q=zzz');

    expect(
      await screen.findByText('Không tìm thấy người dùng nào.'),
    ).toBeDefined();
  });
});
