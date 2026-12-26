import type { BudgetView } from '@fintrack/shared';
import { QueryClient } from '@tanstack/react-query';
import { createMemoryHistory } from '@tanstack/react-router';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../app.js';
import {
  BUDGET,
  CATEGORIES,
  NO_PLAN,
  WALLETS,
  WS_ID,
  json,
  phoneMedia,
} from '../overview/test-data.js';
import { createAppRouter } from '../routes.js';
import { cardPaceText, monthLine, shortVnd } from './copy.js';

vi.mock('../lib/features.js', () => ({
  FEATURES: {
    themeChoice: true,
    walletManagement: true,
    languageChoice: true,
  },
}));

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

const base = `/api/workspaces/${WS_ID}`;

function open(width: number, view: BudgetView = BUDGET) {
  Object.defineProperty(window, 'innerWidth', {
    value: width,
    writable: true,
    configurable: true,
  });
  if (width < 768) vi.stubGlobal('matchMedia', phoneMedia());
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const url = input.toString();
      if (url === '/api/workspaces') {
        return json({
          workspaces: [
            {
              id: WS_ID,
              name: 'Cá nhân',
              currency: 'VND',
              timezone: 'Asia/Ho_Chi_Minh',
              monthStartDay: 1,
              role: 'owner',
            },
          ],
        });
      }
      if (url === `${base}/wallets`) return json(WALLETS);
      if (url === `${base}/categories`) {
        return json({ categories: CATEGORIES });
      }
      if (url === `${base}/budget`) return json(view);
      return json({ code: 'NOT_FOUND', message: 'Not found' }, 404);
    }),
  );
  render(
    <App
      router={createAppRouter(
        createMemoryHistory({ initialEntries: ['/budget'] }),
      )}
      queryClient={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    />,
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('the words of the budget in English', () => {
  it('writes short amounts and sentences', () => {
    expect(shortVnd(2_330_000n, 'en')).toBe('2,33m');
    expect(shortVnd(2_330_000n)).toBe('2,33 tr');
    expect(
      cardPaceText('on_pace', 1_000_000n, 3_000_000n, 2_000_000n, 'en'),
    ).toBe('On pace · 2,00m left');
    expect(
      cardPaceText('on_pace', 1_000_000n, 3_000_000n, 3_000_000n, 'en', true),
    ).toBe('2,00m left');
    expect(monthLine('2026-11', 'jars', 'en')).toBe('November · 6 jars');
  });
});

describe.each([1440, 390])('the budget in English at %ipx', (width) => {
  it('draws the plan and a setting', async () => {
    open(width);
    const actions = userEvent.setup();
    await screen.findByText('What is pace?');

    expect(screen.getByRole('heading', { level: 1, name: 'Budget' }));
    expect(screen.getByText('Left this month')).toBeTruthy();
    expect(screen.getByRole('group', { name: 'Method' })).toBeTruthy();
    for (const name of ['November income', 'Assign categories']) {
      expect(screen.getByRole('region', { name })).toBeTruthy();
    }

    const settings = screen.getByRole('region', { name: 'Budget settings' });
    await actions.click(
      within(settings).getByRole('button', { name: 'Add limit' }),
    );
    const dialog = await screen.findByRole('dialog', { name: 'Add limit' });
    expect(within(dialog).getByRole('button', { name: 'Add' })).toBeTruthy();
  });

  it('draws the setup', async () => {
    open(width, NO_PLAN);

    expect(
      await screen.findByRole('heading', { name: 'November income' }),
    ).toBeTruthy();
    expect(
      screen.getByRole('heading', { level: 1, name: 'Set up budget' }),
    ).toBeTruthy();
    expect(screen.getByText('Recommended')).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'Start with 6 jars' }),
    ).toBeTruthy();
  });

  it('previews the jars under their English names', async () => {
    open(width, NO_PLAN);
    await screen.findByRole('heading', { name: 'November income' });

    for (const name of [
      'Essentials',
      'Savings',
      'Education',
      'Enjoyment',
      'Financial freedom',
      'Giving',
    ]) {
      expect(screen.getByText(name)).toBeTruthy();
    }
    expect(screen.queryByText('Thiết yếu')).toBeNull();
  });
});
