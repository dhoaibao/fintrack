import { QueryClient } from '@tanstack/react-query';
import { createMemoryHistory } from '@tanstack/react-router';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../app.js';
import { overviewFetch, phoneMedia } from '../overview/test-data.js';
import { createAppRouter } from '../routes.js';
import { archiveText, typeNames } from './copy.js';

const flags = vi.hoisted(() => ({
  themeChoice: true,
  walletManagement: true,
  languageChoice: true,
}));

vi.mock('../lib/features.js', () => ({ FEATURES: flags }));

vi.mock('../lib/auth-client.js', () => ({
  authClient: {
    useSession: () => ({
      data: {
        user: {
          id: 'u1',
          name: 'Minh Anh',
          email: 'a@example.com',
          language: 'en',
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
    updateUser: vi.fn(),
  },
}));

function open(width: number) {
  Object.defineProperty(window, 'innerWidth', {
    value: width,
    writable: true,
    configurable: true,
  });
  if (width < 768) vi.stubGlobal('matchMedia', phoneMedia());
  vi.stubGlobal('fetch', overviewFetch());
  const router = createAppRouter(
    createMemoryHistory({ initialEntries: ['/wallets'] }),
  );
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(<App router={router} queryClient={queryClient} />);
  return userEvent.setup();
}

beforeEach(() => {
  flags.languageChoice = true;
  window.localStorage.clear();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('the words of S10 in English', () => {
  it('writes the sentences with counts and types', () => {
    expect(archiveText(1, 2, 'en')).toBe(
      'The wallet will be hidden when you add a transaction. Old transactions stay as they are. 1 recurring schedule that uses this wallet will pause until you change the wallet. 2 goals that take money from this wallet will stop contributing automatically.',
    );
    const held = [
      { type: 'ewallet' },
      { type: 'bank' },
    ] as unknown as Parameters<typeof typeNames>[0];
    expect(typeNames(held, 'en')).toBe('Bank, e-wallet');
  });
});

describe('S10 in English', () => {
  it('lists the wallets and checks the form on a wide screen', async () => {
    const user = open(1440);
    const list = await screen.findByRole('list', { name: 'In use' });

    expect(
      screen.getByRole('heading', { level: 1, name: 'Manage wallets' }),
    ).toBeTruthy();
    expect(screen.getByText('2 wallets in use')).toBeTruthy();
    expect(
      screen.getByRole('region', { name: 'Total assets · 2 wallets' }),
    ).toBeTruthy();
    expect(
      within(list).getByRole('button', { name: 'Edit wallet Vietcombank' }),
    ).toBeTruthy();
    expect(
      within(list).getByRole('button', {
        name: 'More actions for wallet Vietcombank',
      }),
    ).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Add wallet' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add wallet' });
    expect(within(dialog).getByRole('radio', { name: 'Indigo' })).toBeTruthy();
    await user.click(
      within(dialog).getByRole('button', { name: 'Add wallet' }),
    );
    expect(within(dialog).getByText('Enter a wallet name.')).toBeTruthy();
  });

  it('draws the phone', async () => {
    open(390);
    await screen.findByRole('list', { name: 'In use' });

    expect(screen.getByRole('button', { name: 'Back' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Add wallet' })).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'Move wallet Vietcombank' }),
    ).toBeTruthy();
    expect(screen.getByText('185.400.000')).toBeTruthy();
  });

  it('stays Vietnamese while the choice is closed', async () => {
    flags.languageChoice = false;
    open(1440);

    expect(await screen.findByRole('list', { name: 'Đang dùng' })).toBeTruthy();
    expect(screen.getByText('2 ví đang dùng')).toBeTruthy();
  });
});
