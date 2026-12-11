import {
  debtsViewSchema,
  notificationListSchema,
  type NotificationList,
} from '@fintrack/shared';
import { QueryClient } from '@tanstack/react-query';
import { createMemoryHistory } from '@tanstack/react-router';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { App } from '../app.js';
import { id, sampleView } from '../debts/test-data.js';
import { phoneMedia } from '../overview/test-data.js';
import { createAppRouter } from '../routes.js';
import { rowWords } from './copy.js';
import { NOTIFICATION_SETTINGS_PATH } from './path.js';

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
          emailVerified: false,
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

const LIST: NotificationList = {
  notifications: [
    {
      id: id(1),
      payload: {
        type: 'debt_due',
        debtId: id(601),
        debtName: 'Thẻ VIB',
        kind: 'credit_card',
        dueOn: '2026-12-05',
        amount: 6_420_000n,
      },
      createdAt: '2026-12-02T01:00:00.000Z',
      read: false,
    },
    {
      id: id(2),
      payload: {
        type: 'jar_alert',
        bucketName: 'Thiết yếu',
        periodStart: '2026-11-01',
        periodEnd: '2026-11-30',
        spent: 15_840_000n,
        limit: 17_600_000n,
        percent: 90,
      },
      createdAt: '2026-11-28T10:30:00.000Z',
      read: true,
    },
  ],
  unread: 1,
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status });

function open(width: number, path: string) {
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
      if (url.endsWith('/notifications') || url.endsWith('/read')) {
        return json(z.encode(notificationListSchema, LIST));
      }
      if (url.endsWith('/notification-settings')) {
        return json({
          settings: [
            { type: 'jar_alert', inApp: true, email: true },
            { type: 'debt_due', inApp: true, email: false },
          ],
        });
      }
      if (url.endsWith('/debts')) {
        return json(z.encode(debtsViewSchema, sampleView()));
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
  vi.setSystemTime(new Date('2026-12-02T05:00:00Z'));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('the words of a notification in English', () => {
  it('asks a Pay later debt and a loan for their amounts', () => {
    const due = {
      type: 'debt_due',
      debtId: id(601),
      debtName: 'Shopee SPayLater',
      dueOn: '2027-01-10',
      amount: 941_700n,
    } as const;
    expect(rowWords({ ...due, kind: 'pay_later' }, 'en')).toEqual({
      title: 'Shopee SPayLater is due 10/01',
      text: 'Pay 941.700 ₫ before the due date.',
    });
    expect(rowWords({ ...due, kind: 'personal' }, 'en').text).toBe(
      'Pay at least 941.700 ₫.',
    );
  });
});

describe.each([1440, 390])('notifications in English at %ipx', (width) => {
  const user = () => userEvent.setup({ advanceTimers: vi.advanceTimersByTime });

  it('draws the bell and the rows from their payload', async () => {
    open(width, '/debts');
    await user().click(
      await screen.findByRole('button', { name: 'Notifications, 1 unread' }),
    );
    const dialog = within(
      await screen.findByRole('dialog', { name: 'Notifications' }),
    );

    expect(await dialog.findByText('Thẻ VIB is due 05/12')).toBeTruthy();
    expect(
      dialog.getByText('Pay 6.420.000 ₫ in full to avoid interest.'),
    ).toBeTruthy();
    expect(dialog.getByText('Thiết yếu jar is 90% used')).toBeTruthy();
    expect(
      dialog.getByText(
        'Spent 15.840.000 ₫ / 17.600.000 ₫ in the period 01/11–30/11.',
      ),
    ).toBeTruthy();
    expect(dialog.getByText('Today · 08:00')).toBeTruthy();
    expect(
      dialog.getByRole('link', { name: 'Notification settings' }),
    ).toBeTruthy();
  });

  it('draws the settings', async () => {
    open(width, NOTIFICATION_SETTINGS_PATH);

    expect(
      await screen.findByRole('switch', {
        name: 'Jar over 85% used: In the app',
      }),
    ).toBeTruthy();
    expect(
      screen.getByRole('switch', { name: 'Debt due reminders: Email' }),
    ).toBeTruthy();
    expect(screen.getByText('Email not verified')).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'Resend verification email' }),
    ).toBeTruthy();
    expect(
      screen.getByRole('heading', { level: 1, name: 'Notifications' }),
    ).toBeTruthy();
  });
});
