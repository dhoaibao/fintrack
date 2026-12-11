import {
  debtsViewSchema,
  type Category,
  type DebtsView,
} from '@fintrack/shared';
import { LanguageProvider } from '@fintrack/ui';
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
  chartMonths,
  dueText,
  namedDueHeading,
  phoneSaving,
  rowLine,
  sourceLine,
  totalHeading,
} from './copy.js';
import { FORM_COPY, kindLine } from './form-copy.js';
import { PurchaseForm } from './purchase-form.js';
import { card, debt, id, sampleView } from './test-data.js';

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

const VIEW: DebtsView = sampleView();

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status });

function open(width: number, path = '/debts') {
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
      if (url.endsWith('/debts')) {
        return json(z.encode(debtsViewSchema, VIEW));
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

describe('the words of S06 in English', () => {
  it('writes short amounts, months, counts, and sentences', () => {
    expect(sourceLine(card(), 'en')).toBe('Credit card · limit 30m');
    expect(totalHeading(1, 'en')).toBe('Total balance owed · 1 debt');
    expect(rowLine(debt(2), undefined, 'en')).toBe('12%/year · due day 15');
    expect(namedDueHeading(card(), '2026-12-04', 'en')).toBe(
      'Thẻ tín dụng VIB due 05/12 · 1 day left',
    );
    expect(dueText(card(), 'en')).toBe(
      'Pay 6.420.000 ₫ in full to avoid 28%/year interest.',
    );
    expect(kindLine(card(), 'avalanche', 'en')).toBe(
      'Credit card · priority #1 by Avalanche',
    );
    expect(phoneSaving(sampleView(), 'en').compare).toEqual({
      before: 'Compared with Snowball, you save',
      amount: '231.024 ₫',
      after: 'in interest.',
    });
    expect(
      chartMonths(sampleView().projection, 'en').map((month) => month.label),
    ).toEqual(['Nov', 'Jan', 'Mar', 'May', 'Jul']);
  });
});

describe.each([1440, 390])('S06 in English at %ipx', (width) => {
  const user = () => userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
  const phone = width < 768;

  it('draws the list and the form of a debt', async () => {
    open(width);
    await screen.findByRole('list', { name: 'Debt list' });
    const main = within(screen.getByRole('main'));

    expect(main.getByRole('heading', { level: 1, name: 'Debts' })).toBeTruthy();
    expect(main.getByText('Total balance owed · 4 debts')).toBeTruthy();
    expect(main.getByRole('button', { name: 'Record payment' })).toBeTruthy();
    expect(main.getByRole('link', { name: 'Remind me' })).toBeTruthy();
    expect(main.getByText(phone ? 'Strategy' : 'Payoff strategy')).toBeTruthy();

    await user().click(main.getByRole('button', { name: 'Add debt' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add debt' });
    expect(within(dialog).getByLabelText('Debt name')).toBeTruthy();
    expect(
      within(dialog).getByRole('radio', { name: 'Pay later' }),
    ).toBeTruthy();
    expect(
      within(dialog).getByLabelText('Interest rate (%/year)'),
    ).toBeTruthy();
    expect(within(dialog).getByRole('button', { name: 'Save' })).toBeTruthy();
  });

  it('gives an amount example that the form reads', async () => {
    open(width);
    await screen.findByRole('list', { name: 'Debt list' });
    const main = within(screen.getByRole('main'));
    await user().click(main.getByRole('button', { name: 'Add debt' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add debt' });

    expect(
      within(dialog).getAllByPlaceholderText('For example: 1500k').length,
    ).toBeGreaterThan(0);
    expect(FORM_COPY.vi.amountPlaceholder).toBe('Ví dụ: 1tr5');
  });

  it('draws one debt, its schedule editor, and its payment', async () => {
    open(width, `/debts/${card().id}`);

    expect(await screen.findByText('Payment schedule')).toBeTruthy();
    expect(screen.getByText('No payment schedule yet')).toBeTruthy();
    expect(screen.getByText('day 5 of each month')).toBeTruthy();
    expect(screen.getByText('21% of the 30.000.000 ₫ limit used')).toBeTruthy();
    expect(screen.getByText('Priority 1 by Avalanche')).toBeTruthy();

    await user().click(screen.getByRole('button', { name: 'Edit schedule' }));
    const schedule = await screen.findByRole('dialog', {
      name: 'Edit payment schedule · Thẻ tín dụng VIB',
    });
    await user().click(
      within(schedule).getByRole('button', { name: 'Add period' }),
    );
    expect(
      within(schedule).getByRole('group', { name: 'Period 1' }),
    ).toBeTruthy();
    await user().click(
      within(schedule).getByRole('button', { name: 'Cancel' }),
    );

    // The header and the note of the payment that is due both offer it.
    const [pay] = screen.getAllByRole('button', { name: 'Record payment' });
    await user().click(pay!);
    const payment = await screen.findByRole('dialog', {
      name: 'Record payment · Thẻ tín dụng VIB',
    });
    expect(await within(payment).findByText('Amount paid')).toBeTruthy();
    expect(
      within(payment).getByText(
        'You need a wallet that is not a credit card to pay a debt.',
      ),
    ).toBeTruthy();
  });
});

describe('the fee of a purchase in English', () => {
  const category = (n: number, name: string): Category => ({
    id: id(800 + n),
    parentId: null,
    name,
    kind: 'expense',
    icon: 'utensils',
    colorToken: 'blue',
  });

  it('preselects the category stored as Installment fee', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    render(
      <LanguageProvider language="en">
        <PurchaseForm
          workspaceId={WS_ID}
          debt={card({ kind: 'pay_later' })}
          categories={[category(1, 'Bills'), category(2, 'Installment fee')]}
          today="2026-11-20"
          pending={false}
          save={vi.fn()}
          onClose={vi.fn()}
        />
      </LanguageProvider>,
    );
    await user.type(screen.getByLabelText('Item price'), '300000');
    const amount = within(
      screen.getByRole('group', { name: 'Period 1' }),
    ).getByLabelText('Amount');
    await user.clear(amount);
    await user.type(amount, '310000');

    expect(
      screen.getByRole('button', { name: /^Fee category/ }).textContent,
    ).toContain('Installment fee');
  });
});
