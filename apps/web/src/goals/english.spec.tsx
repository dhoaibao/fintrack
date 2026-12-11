import { goalsViewSchema, type GoalsView } from '@fintrack/shared';
import { QueryClient } from '@tanstack/react-query';
import { createMemoryHistory } from '@tanstack/react-router';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { App } from '../app.js';
import { phoneMedia } from '../overview/test-data.js';
import { createAppRouter } from '../routes.js';
import {
  fundProjection,
  goalTransfer,
  shortMoney,
  subtitle,
  suggestionText,
} from './copy.js';
import { FORM_COPY } from './form-copy.js';
import { fund, id, sinking } from './test-data.js';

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

const WS_ID = id(100);

const VIEW: GoalsView = {
  emergency: fund(),
  goals: [sinking(1)],
  totals: {
    saved: 60_500_000n,
    count: 2,
    autoMonthly: 4_700_000n,
    autoCount: 2,
  },
  basis: { periods: [], average: 14_500_000n },
  recent: [
    {
      transactionId: id(701),
      goalId: id(900),
      kind: 'auto',
      amount: 3_200_000n,
      otherWalletId: id(1),
      occurredAt: '2026-11-04T17:00:00.000Z',
    },
  ],
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status });

function open(width: number, path = '/goals') {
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
      if (url.endsWith('/wallets')) return json({ wallets: [] });
      if (url.endsWith('/goals')) {
        return json(z.encode(goalsViewSchema, VIEW));
      }
      return json({ code: 'NOT_FOUND', message: 'none' }, 404);
    }),
  );
  render(
    <App
      router={createAppRouter(createMemoryHistory({ initialEntries: [path] }))}
      queryClient={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    />,
  );
}

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(new Date('2026-11-20T05:00:00Z'));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('the words of S05 in English', () => {
  it('writes short amounts, months, and sentences', () => {
    expect(shortMoney(15_000_000n, 'en')).toBe('15m');
    expect(shortMoney(2_050_000n, 'en')).toBe('2,05m');
    expect(fundProjection(fund(), 'en')).toBe('6 months covered by 06/2027');
    expect(subtitle([sinking(1)], 'en')).toBe(
      'The emergency fund always comes first. Other goals auto-contribute on day 5 of each month.',
    );
    expect(goalTransfer({ kind: 'auto' }, 'MoMo', '2026-09-05', 'en')).toEqual({
      title: 'September auto-contribution',
      line: 'from MoMo · 05/09',
    });
  });
});

describe.each([1440, 390])('S05 in English at %ipx', (width) => {
  const user = () => userEvent.setup({ advanceTimers: vi.advanceTimersByTime });

  it('draws the list and the form of a goal', async () => {
    open(width);
    await screen.findByRole('list', { name: 'Goals with a deadline' });
    const main = within(screen.getByRole('main'));

    expect(
      main.getByRole('heading', {
        level: 1,
        name: width < 768 ? 'Goals' : 'Goals & funds',
      }),
    ).toBeTruthy();
    expect(
      main.getByRole('link', {
        name: 'Emergency fund · covers 3,6 / 6 months',
      }),
    ).toBeTruthy();
    expect(main.getByText('Recent contributions')).toBeTruthy();
    expect(main.getByText('Needs more')).toBeTruthy();

    await user().click(screen.getByRole('button', { name: 'Create goal' }));
    const dialog = await screen.findByRole('dialog', { name: 'Create goal' });
    expect(await within(dialog).findByLabelText('Target amount')).toBeTruthy();
    expect(within(dialog).getByRole('radio', { name: 'Gift' })).toBeTruthy();
    expect(within(dialog).getByRole('button', { name: 'Save' })).toBeTruthy();
  });

  it('gives an amount example that the form reads', async () => {
    open(width);
    await screen.findByRole('list', { name: 'Goals with a deadline' });
    await user().click(screen.getByRole('button', { name: 'Create goal' }));
    const dialog = await screen.findByRole('dialog', { name: 'Create goal' });

    expect(
      (await within(dialog).findAllByPlaceholderText('For example: 1500k'))
        .length,
    ).toBeGreaterThan(0);
    expect(FORM_COPY.vi.amountPlaceholder).toBe('Ví dụ: 1tr5');
  });

  it('draws one goal', async () => {
    open(width, `/goals/${sinking(1).id}`);

    expect(
      await screen.findByText('of 15.000.000 ₫ · due 01/2027'),
    ).toBeTruthy();
    expect(screen.getByText('Needs 6.500.000 ₫ more')).toBeTruthy();
    expect(screen.getByText('Needed to be on time')).toBeTruthy();
    expect(screen.getByRole('img', { name: '56% reached' })).toBeTruthy();
  });
});

describe('the suggestion for a goal behind, in English', () => {
  it('joins what is set aside to what is needed, in one sentence', () => {
    expect(suggestionText(sinking(1), '2026-11-20', 'en')).toBe(
      'Auto-contributing 1.500.000 ₫/month, but 3.250.000 ₫/month is needed to reach 15.000.000 ₫ by 01/2027.',
    );
    expect(suggestionText(sinking(1, { auto: null }), '2026-11-20', 'en')).toBe(
      'Auto-contribution is off, but 3.250.000 ₫/month is needed to reach 15.000.000 ₫ by 01/2027.',
    );
  });
});
