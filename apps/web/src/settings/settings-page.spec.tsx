import { createMemoryHistory } from '@tanstack/react-router';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createAiServer, profile } from '../ai-providers/test-api.js';
import { App } from '../app.js';
import { createAppRouter } from '../routes.js';

const flags = vi.hoisted(() => ({
  themeChoice: true,
  walletManagement: true,
  languageChoice: false,
}));
const account = vi.hoisted(() => ({ language: 'vi' }));
const updateUserMock = vi.hoisted(() => vi.fn());

vi.mock('../lib/features.js', () => ({ FEATURES: flags }));

vi.mock('../lib/auth-client.js', () => ({
  authClient: {
    useSession: () => ({
      data: {
        user: {
          id: 'u1',
          name: 'Minh Anh',
          email: 'a@example.com',
          language: account.language,
        },
      },
      isPending: false,
      isRefetching: false,
      error: null,
    }),
    signUp: { email: vi.fn() },
    signIn: { email: vi.fn() },
    signOut: vi.fn(),
    sendVerificationEmail: vi.fn(),
    updateUser: updateUserMock,
  },
}));

const setWidth = (width: number) =>
  Object.defineProperty(window, 'innerWidth', {
    value: width,
    writable: true,
    configurable: true,
  });

function renderAt(path: string, width = 1440) {
  setWidth(width);
  const router = createAppRouter(
    createMemoryHistory({ initialEntries: [path] }),
  );
  render(<App router={router} />);
  return { router, user: userEvent.setup() };
}

const rows = async () =>
  within(await screen.findByRole('main')).findByRole('list');

beforeEach(() => {
  window.localStorage.clear();
  delete document.documentElement.dataset.theme;
  flags.themeChoice = true;
  flags.walletManagement = true;
  flags.languageChoice = false;
  account.language = 'vi';
  updateUserMock.mockReset();
  updateUserMock.mockResolvedValue({ data: {}, error: null });
  vi.stubGlobal('fetch', vi.fn(createAiServer([profile(1)]).fetch));
});

afterEach(() => {
  setWidth(1024);
  vi.unstubAllGlobals();
});

describe('the page "Cài đặt"', () => {
  it('lists the AI providers, the notifications, and the theme', async () => {
    renderAt('/settings');
    const list = await rows();

    expect(
      within(screen.getByRole('main')).getByRole('heading', {
        level: 1,
        name: 'Cài đặt',
      }),
    ).toBeTruthy();
    const items = within(list).getAllByRole('listitem');
    expect(items).toHaveLength(3);
    expect(items[0]!.textContent).toContain('Nhà cung cấp AI');
    expect(items[0]!.textContent).toContain(
      'Kết nối mô hình để nhập nhanh bằng câu tự nhiên.',
    );
    expect(items[1]!.textContent).toContain('Thông báo');
    expect(items[1]!.textContent).toContain(
      'Cảnh báo ngân sách, nhắc hạn trả nợ và email.',
    );
    expect(
      within(items[2]!)
        .getAllByRole('radio')
        .map((radio) => radio.textContent),
    ).toEqual(['Sáng', 'Tối', 'Hệ thống']);
  });

  it.each([
    [/^Nhà cung cấp AI/, '/settings/ai-providers'],
    [/^Thông báo/, '/settings/notifications'],
  ])('leads %s to %s', async (name, path) => {
    const { router, user } = renderAt('/settings');

    await user.click(within(await rows()).getByRole('link', { name }));

    await waitFor(() => expect(router.state.location.pathname).toBe(path));
  });

  it('applies the theme at once and keeps it on the device', async () => {
    const { user } = renderAt('/settings');
    const group = within(await rows()).getByRole('radiogroup', {
      name: 'Giao diện',
    });

    await user.click(within(group).getByRole('radio', { name: 'Tối' }));

    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(window.localStorage.getItem('fintrack.theme')).toBe('dark');
    expect(
      within(group)
        .getByRole('radio', { name: 'Tối' })
        .getAttribute('aria-checked'),
    ).toBe('true');
  });

  it('leaves the theme out while its flag is off', async () => {
    flags.themeChoice = false;
    renderAt('/settings');
    const list = await rows();

    expect(within(list).getAllByRole('listitem')).toHaveLength(2);
    expect(within(list).queryByRole('radiogroup')).toBeNull();
  });

  it('is a sub-page on a phone whose back leads to "Tài khoản"', async () => {
    const { router, user } = renderAt('/settings', 390);
    await rows();

    expect(
      screen.queryByRole('navigation', { name: 'Điều hướng dưới' }),
    ).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Quay lại' }));

    await waitFor(() =>
      expect(router.state.location.pathname).toBe('/account'),
    );
  });

  it('leaves search to the side from 768px', async () => {
    renderAt('/settings');
    await rows();

    expect(
      within(screen.getByRole('main')).queryByRole('button', {
        name: /^Tìm kiếm/,
      }),
    ).toBeNull();
  });
});

describe('the language of the page "Cài đặt" (ADR-090)', () => {
  it('shows no choice and stays Vietnamese while the flag is off', async () => {
    account.language = 'en';
    renderAt('/settings');
    const list = await rows();

    expect(screen.getByRole('heading', { name: 'Cài đặt' })).toBeTruthy();
    expect(within(list).getAllByRole('listitem')).toHaveLength(3);
    expect(within(list).queryByRole('radio', { name: 'English' })).toBeNull();
  });

  it('offers both languages by their own names, the one in effect picked', async () => {
    flags.languageChoice = true;
    renderAt('/settings');
    const group = within(await rows()).getByRole('radiogroup', {
      name: 'Ngôn ngữ',
    });

    expect(
      within(group)
        .getAllByRole('radio')
        .map((radio) => [
          radio.textContent,
          radio.getAttribute('aria-checked'),
        ]),
    ).toEqual([
      ['Tiếng Việt', 'true'],
      ['English', 'false'],
    ]);
  });

  it('keeps a choice on the account and the device', async () => {
    flags.languageChoice = true;
    const { user } = renderAt('/settings');
    await rows();

    await user.click(screen.getByRole('radio', { name: 'English' }));

    expect(updateUserMock).toHaveBeenCalledWith({ language: 'en' });
    await waitFor(() =>
      expect(window.localStorage.getItem('fintrack.language')).toBe('en'),
    );
  });

  it('says so when the account does not take a choice', async () => {
    flags.languageChoice = true;
    updateUserMock.mockResolvedValue({ error: { status: 500 } });
    const { user } = renderAt('/settings');
    await rows();

    await user.click(screen.getByRole('radio', { name: 'English' }));

    expect(
      await screen.findByText('Chưa lưu được ngôn ngữ. Vui lòng thử lại.'),
    ).toBeTruthy();
    expect(window.localStorage.getItem('fintrack.language')).toBe('vi');
  });

  it('reads English from the account, with the frame around it', async () => {
    flags.languageChoice = true;
    account.language = 'en';
    const { user } = renderAt('/settings');
    const list = await rows();

    expect(screen.getByRole('heading', { name: 'Settings' })).toBeTruthy();
    expect(list.textContent).toContain('AI providers');
    expect(list.textContent).toContain('Budget alerts, debt reminders');
    expect(
      within(list)
        .getByRole('radio', { name: 'English' })
        .getAttribute('aria-checked'),
    ).toBe('true');
    expect(
      within(list).getByRole('radiogroup', { name: 'Theme' }),
    ).toBeTruthy();
    const nav = screen.getByRole('navigation', { name: 'Navigation' });
    for (const name of ['Overview', 'Transactions', 'Wallets', 'Goals']) {
      expect(within(nav).getByRole('link', { name })).toBeTruthy();
    }
    expect(document.documentElement.lang).toBe('en');

    await user.keyboard('{Control>}k{/Control}');

    const palette = await screen.findByRole('dialog', { name: 'Quick find' });
    expect(
      within(palette).getByRole('option', { name: 'Notification settings' }),
    ).toBeTruthy();

    // An amount is offered to quick add, which alone reads it (ADR-096).
    await user.keyboard('cf 35k');
    expect(within(palette).getAllByRole('option')[0]!.textContent).toBe(
      'Quick addAI reads this, and you check it before saving↵ Read',
    );
  });
});
