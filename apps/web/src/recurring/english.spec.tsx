import { QueryClient } from '@tanstack/react-query';
import { createMemoryHistory } from '@tanstack/react-router';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../app.js';
import { phoneMedia } from '../overview/test-data.js';
import { createAppRouter } from '../routes.js';
import { RECURRING_RULES_PATH } from './path.js';
import { buildSchedule, describeSchedule, newSchedule } from './schedule.js';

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

const id = (n: number) =>
  `abcdef00-0000-4000-8000-${String(n).padStart(12, '0')}`;
const WS_ID = id(100);

const rule = (n: number, changes: Record<string, unknown> = {}) => ({
  id: id(700 + n),
  kind: 'expense',
  amount: '7000000',
  walletId: id(1),
  categoryId: id(11),
  title: `Rule ${n}`,
  note: null,
  rrule: 'FREQ=WEEKLY',
  startsOn: '2026-12-06',
  nextRunOn: '2027-02-07',
  status: 'active',
  pausedAt: null,
  pauseReason: null,
  ...changes,
});

const RULES = [
  rule(1),
  rule(2, {
    status: 'paused',
    pauseReason: 'wallet_invalid',
    pausedAt: '2026-11-01T00:00:00.000Z',
  }),
];

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status });

function open(width: number) {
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
      if (url.endsWith('/categories')) return json({ categories: [] });
      if (url.endsWith('/recurring-rules')) return json({ rules: RULES });
      return json({ code: 'NOT_FOUND', message: 'none' }, 404);
    }),
  );
  render(
    <App
      router={createAppRouter(
        createMemoryHistory({ initialEntries: [RECURRING_RULES_PATH] }),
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

describe('the words of a schedule in English', () => {
  it.each([
    ['FREQ=DAILY', '2026-12-05', 'Daily'],
    ['FREQ=WEEKLY', '2026-12-06', 'Weekly · Sunday'],
    ['FREQ=WEEKLY;INTERVAL=2', '2026-11-30', 'Every 2 weeks · Monday'],
    ['FREQ=MONTHLY;BYMONTHDAY=5', '2026-12-05', 'Monthly · day 5'],
    [
      'FREQ=MONTHLY;BYMONTHDAY=-1',
      '2026-12-05',
      'Monthly · last day of the month',
    ],
    [
      'FREQ=YEARLY;INTERVAL=2;UNTIL=20311231',
      '2027-03-15',
      'Every 2 years · 15/03 · until 31/12/2031',
    ],
  ])('says %s', (rrule, startsOn, words) => {
    expect(describeSchedule(rrule, startsOn, 'en')).toBe(words);
  });

  it('names what is wrong', () => {
    expect(
      buildSchedule(
        { ...newSchedule('2026-12-05'), interval: '0' },
        '2026-11-30',
        'en',
      ),
    ).toEqual({
      ok: false,
      errors: { interval: 'Enter a number from 1 to 365.' },
    });
  });
});

describe.each([1440, 390])(
  'the recurring rules in English at %ipx',
  (width) => {
    it('draws the list and the form of a rule', async () => {
      const user = userEvent.setup();
      open(width);
      const list = await screen.findByRole('list', {
        name: 'Recurring schedules',
      });
      const main = within(screen.getByRole('main'));

      expect(
        main.getByRole('heading', { level: 1, name: 'Recurring transactions' }),
      ).toBeTruthy();
      expect(main.getByText('2 recurring schedules')).toBeTruthy();
      expect(within(list).getAllByText('Weekly · Sunday')).toHaveLength(2);
      expect(within(list).getByText('Next 07/02/2027')).toBeTruthy();
      expect(
        within(list).getByText(
          'The wallet can no longer be used. Change the wallet, then resume.',
        ),
      ).toBeTruthy();

      await user.click(
        main.getByRole('button', { name: 'Add recurring schedule' }),
      );
      const dialog = within(
        await screen.findByRole('dialog', { name: 'Add recurring schedule' }),
      );
      expect(dialog.getByRole('radio', { name: 'Expense' })).toBeTruthy();
      expect(dialog.getByLabelText('Transaction name')).toBeTruthy();
      expect(dialog.getByText('month')).toBeTruthy();
      expect(
        dialog.getByRole('button', { name: 'Save schedule' }),
      ).toBeTruthy();
    });
  },
);
