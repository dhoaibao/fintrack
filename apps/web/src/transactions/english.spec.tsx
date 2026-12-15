import {
  providerParsedTxSchema,
  quickAddParseSchema,
  type Transaction,
} from '@fintrack/shared';
import { QueryClient } from '@tanstack/react-query';
import { createMemoryHistory } from '@tanstack/react-router';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { App } from '../app.js';
import { keepLanguageInEffect } from '../lib/language-in-effect.js';
import { readSentence } from '../quick-add/test-reader.js';
import { createAppRouter } from '../routes.js';
import {
  getTransactionCategoryLabel,
  getTransactionDisplayTitle,
  getTransactionWalletLabel,
} from './category-visuals.js';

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

const id = (n: number) =>
  `abcdef00-0000-4000-8000-${String(n).padStart(12, '0')}`;
const WS_ID = id(100);
const PARSE_ID = id(200);

const wallets = [
  { id: id(1), type: 'cash', name: 'Tiền mặt', balance: '0' },
  { id: id(2), type: 'bank', name: 'Vietcombank', balance: '8500000' },
].map((wallet) => ({ ...wallet, openingBalance: '0', creditLimit: null }));

const categories = [
  { id: id(11), name: 'Cà phê', kind: 'expense', icon: 'coffee' },
  { id: id(13), name: 'Lương', kind: 'income', icon: 'briefcase' },
].map((category) => ({ ...category, parentId: null, colorToken: 'amber' }));

const row = (n: number, kind: string, amount: string) => ({
  id: id(300 + n),
  kind,
  amount,
  walletId: id(1),
  toWalletId: null,
  categoryId: id(kind === 'income' ? 13 : 11),
  occurredAt: '2026-12-11T08:15:00+07:00',
  title: null,
  note: null,
  split: null,
  source: 'recurring',
});

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status });

/** What a provider makes of a sentence that the simple reader cannot. */
const lunch = providerParsedTxSchema.parse({
  kind: 'expense',
  amount: '2500000',
  merchant: 'lunch',
  categoryId: null,
  walletId: id(1),
  occurredAt: '2026-12-10',
  split: null,
  confidence: 0.8,
  question: null,
});

function stubApi({ parseFails = false, noResult = false, empty = false } = {}) {
  const base = `/api/workspaces/${WS_ID}`;
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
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
      if (url === `${base}/wallets`) return json({ wallets });
      if (url === `${base}/categories`) return json({ categories });
      if (url === `${base}/ai-providers`) return json({ providers: [] });
      if (url === `${base}/quick-add/parses/pending`) {
        return json({ items: [] });
      }
      if (url === `${base}/quick-add/parses`) {
        if (parseFails) throw new TypeError('offline');
        if (noResult) {
          return json({ code: 'AI_NO_RESULT', message: 'No result' }, 409);
        }
        const { text } = JSON.parse(init!.body as string) as { text: string };
        return json(
          z.encode(quickAddParseSchema, {
            id: PARSE_ID,
            items: text.startsWith('lunch')
              ? [{ text, parsed: lunch }]
              : readSentence(text, {
                  today: '2026-12-11',
                  wallets,
                  categories: { cf: id(11) },
                }),
            provider: { id: id(900), name: 'Claude' },
            attempts: [],
          }),
          201,
        );
      }
      if (url.startsWith(`${base}/transactions?`)) {
        return json({
          days: empty
            ? []
            : [
                {
                  date: '2026-12-11',
                  income: '8500000',
                  expense: '35000',
                  transactions: [
                    row(1, 'income', '8500000'),
                    row(2, 'expense', '35000'),
                  ],
                },
              ],
        });
      }
      return json({ code: 'NOT_FOUND', message: 'Not found' }, 404);
    }),
  );
}

const setWidth = (width: number) =>
  Object.defineProperty(window, 'innerWidth', {
    value: width,
    writable: true,
    configurable: true,
  });

function renderPage(width: number) {
  setWidth(width);
  const router = createAppRouter(
    createMemoryHistory({ initialEntries: ['/transactions'] }),
  );
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(<App router={router} queryClient={queryClient} />);
  return userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
}

beforeEach(() => {
  window.localStorage.clear();
  flags.languageChoice = true;
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(new Date('2026-12-11T05:00:00Z'));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  setWidth(1024);
  keepLanguageInEffect('vi');
});

describe('the transactions screens in English', () => {
  it('writes the list, the detail, and the form in English', async () => {
    stubApi();
    const user = renderPage(1440);

    expect(
      await screen.findByRole('heading', {
        name: 'Today · 11/12 · 2 transactions',
      }),
    ).toBeTruthy();
    expect(
      screen.getByRole('heading', { level: 1, name: 'Transactions' }),
    ).toBeTruthy();
    expect(
      screen.getByText('Dec 2026 · 2 transactions across 2 wallets'),
    ).toBeTruthy();
    expect(screen.getByText('December income')).toBeTruthy();
    expect(screen.getByText('December expense')).toBeTruthy();
    expect(screen.getByText('Difference')).toBeTruthy();
    expect(screen.getByRole('button', { name: /^All/ })).toBeTruthy();
    expect(screen.getByRole('list', { name: 'Transaction list' })).toBeTruthy();
    expect(screen.getAllByText('Recurring').length).toBeGreaterThan(1);
    expect(document.body.textContent).toContain('8.500.000');

    await user.click(screen.getByRole('button', { name: /Cà phê/ }));
    const detail = await screen.findByRole('region', {
      name: 'Transaction details',
    });
    expect(within(detail).getByText('Category')).toBeTruthy();
    expect(within(detail).getByText('11/12/2026, 08:15')).toBeTruthy();
    expect(
      within(detail).getByRole('button', { name: 'Delete transaction' }),
    ).toBeTruthy();

    await user.click(within(detail).getByRole('button', { name: 'Edit' }));
    const form = await screen.findByRole('dialog', {
      name: 'Edit transaction',
    });
    expect(within(form).getByLabelText('Transaction name')).toBeTruthy();
    expect(
      within(form).getByRole('button', { name: 'Save changes' }),
    ).toBeTruthy();
  });

  it('writes the phone page in English', async () => {
    stubApi();
    renderPage(390);

    expect(
      await screen.findByRole('heading', { name: 'Today · 11/12' }),
    ).toBeTruthy();
    // The line over the title, and the month stepper.
    expect(screen.getAllByText('Dec 2026')).toHaveLength(2);
    expect(screen.getByRole('group', { name: 'Filter by type' })).toBeTruthy();
    expect(screen.getByText('December income')).toBeTruthy();
    expect(screen.queryByText('Difference')).toBeNull();
  });

  it.each([1440, 390])(
    'reads a sentence in quick add in English at %ipx',
    async (width) => {
      stubApi({ empty: true });
      const user = renderPage(width);

      expect(await screen.findByText('No transactions yet')).toBeTruthy();
      await user.click(
        screen.getByRole('button', { name: 'Try: cf 35k momo' }),
      );
      const dialog = await screen.findByRole('dialog', {
        name: 'Quick add with AI',
      });
      await user.type(
        within(dialog).getByLabelText('Sentence to add'),
        'cf 35k',
      );
      await user.click(within(dialog).getByRole('button', { name: 'Read' }));

      expect(await within(dialog).findByText('1 item recognized')).toBeTruthy();
      expect(within(dialog).getByText('from “cf 35k”')).toBeTruthy();
      expect(
        within(dialog).getByRole('button', { name: /^Save 1 transaction/ }),
      ).toBeTruthy();
    },
  );

  it.each([1440, 390])(
    'offers English sentences and reads English amounts at %ipx',
    async (width) => {
      stubApi({ empty: true });
      const user = renderPage(width);

      const samples = await screen.findByRole('group', { name: /sentences/i });
      expect(
        within(samples)
          .getAllByRole('button')
          .map((chip) => chip.textContent),
      ).toEqual(['salary 28m vcb', 'fuel 80k', 'electricity 1.25m yesterday']);

      await user.click(
        screen.getByRole('button', { name: 'Try: cf 35k momo' }),
      );
      const dialog = await screen.findByRole('dialog');
      await user.type(
        within(dialog).getByLabelText('Sentence to add'),
        'lunch 2.5m yesterday',
      );
      await user.click(within(dialog).getByRole('button', { name: 'Read' }));

      const amount = await within(dialog).findByRole('button', {
        name: 'Edit amount',
      });
      expect(amount.textContent).toContain('2.500.000');
      expect(dialog.textContent).toContain('Yesterday');
      await user.click(amount);
      const field = within(dialog).getByLabelText('Amount');
      await user.clear(field);
      await user.type(field, '3.5m');
      expect(field.getAttribute('aria-invalid')).toBeNull();
      await user.keyboard('{Enter}');
      expect(
        within(dialog).getByRole('button', { name: 'Edit amount' }).textContent,
      ).toContain('3.500.000');
    },
  );

  it('says in English that quick add got no answer', async () => {
    stubApi({ empty: true, parseFails: true });
    const user = renderPage(1440);

    await user.click(
      await screen.findByRole('button', { name: 'Try: cf 35k momo' }),
    );
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText('Sentence to add'), 'cf 35k');
    await user.click(within(dialog).getByRole('button', { name: 'Read' }));

    await waitFor(() => {
      expect(within(dialog).getByRole('alert').textContent).toContain(
        'Could not connect. Check your network and try again.',
      );
    });
  });

  it('keeps the sentence and offers to retry when AI gave no result', async () => {
    stubApi({ empty: true, noResult: true });
    const user = renderPage(1440);
    const parses = () =>
      vi
        .mocked(fetch)
        .mock.calls.filter(([url]) =>
          url.toString().endsWith('/quick-add/parses'),
        ).length;

    await user.click(
      await screen.findByRole('button', { name: 'Try: cf 35k momo' }),
    );
    const dialog = await screen.findByRole('dialog');
    const field =
      within(dialog).getByLabelText<HTMLTextAreaElement>('Sentence to add');
    await user.type(field, 'cf 35k');
    await user.click(within(dialog).getByRole('button', { name: 'Read' }));

    const alert = await within(dialog).findByRole('alert');
    expect(alert.textContent).toContain('AI could not read this.');
    expect(alert.textContent).toContain('add the transaction by hand');
    expect(field.value).toBe('cf 35k');
    expect(within(dialog).queryByRole('list')).toBeNull();
    expect(dialog.textContent).not.toMatch(/\brules\b/i);

    await user.click(within(alert).getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(parses()).toBe(2));
  });

  it('stays Vietnamese while the choice is closed', async () => {
    flags.languageChoice = false;
    stubApi();
    renderPage(1440);

    expect(
      await screen.findByRole('heading', {
        name: 'Hôm nay · 11/12 · 2 giao dịch',
      }),
    ).toBeTruthy();
    expect(screen.getByText('Thu tháng 12')).toBeTruthy();
  });
});

describe('the labels of a transaction in English', () => {
  const transfer = {
    kind: 'transfer',
    walletId: 'a',
    toWalletId: null,
    title: null,
  } as Transaction;

  it('names what holds no name of its own', () => {
    expect(getTransactionDisplayTitle(transfer, new Map(), 'en')).toBe(
      'Transfer',
    );
    expect(getTransactionWalletLabel(transfer, new Map(), 'en')).toBe(
      'Wallet → Target wallet',
    );
    expect(
      getTransactionCategoryLabel(
        { ...transfer, kind: 'adjustment_in' },
        new Map(),
        {},
        'en',
      ),
    ).toBe('Balance adjustment (increase)');
    expect(getTransactionDisplayTitle(transfer, new Map())).toBe('Chuyển ví');
  });
});

describe('the title of an untitled adjustment', () => {
  const adjustment = { kind: 'adjustment_out', title: null } as Transaction;

  it('follows the language', () => {
    expect(getTransactionDisplayTitle(adjustment, new Map(), 'en')).toBe(
      'Balance adjustment',
    );
    expect(getTransactionDisplayTitle(adjustment, new Map())).toBe(
      'Điều chỉnh số dư',
    );
  });
});
