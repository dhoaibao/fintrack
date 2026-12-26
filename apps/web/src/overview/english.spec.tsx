import { QueryClient } from '@tanstack/react-query';
import { createMemoryHistory } from '@tanstack/react-router';
import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../app.js';
import { createAppRouter } from '../routes.js';
import { axisMonth, tooltipMonth } from './chart.js';
import {
  compactMoney,
  monthComparison,
  periodText,
  suggestionWords,
  upcomingLine,
  walletChange,
} from './copy.js';
import { totalLabel } from './figures.js';
import {
  BUDGET,
  FOOD,
  INSIGHTS,
  NOW,
  OTHER,
  overviewFetch,
  phoneMedia,
  type Answers,
} from './test-data.js';
import { categoryColors, categorySegments } from './visuals.js';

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

function open(width: number, answers: Answers = {}) {
  Object.defineProperty(window, 'innerWidth', {
    value: width,
    writable: true,
    configurable: true,
  });
  if (width < 768) vi.stubGlobal('matchMedia', phoneMedia());
  vi.stubGlobal('fetch', overviewFetch(answers));
  const router = createAppRouter(
    createMemoryHistory({ initialEntries: ['/'] }),
  );
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(<App router={router} queryClient={queryClient} />);
}

beforeEach(() => {
  flags.languageChoice = true;
  window.localStorage.clear();
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(NOW);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('the words of S01 in English', () => {
  it('writes months, short amounts, and sentences', () => {
    expect(compactMoney(5_200_000n, 'en')).toBe('5,2m');
    expect(walletChange(-782_000n, 'en')).toBe('−782k this month');
    expect(axisMonth('2026-08', 'en')).toBe('Aug');
    expect(tooltipMonth('2026-08', 'en')).toBe('Aug 2026');
    expect(totalLabel(1, 'en')).toBe('Total assets · 1 wallet');
    expect(periodText({ start: '2026-11-01', end: '2026-11-30' }, 'en')).toBe(
      'November',
    );
    expect(monthComparison(100n, 100n, '2026-11', 'up', 'en')?.words).toBe(
      'About the same as Oct',
    );
    expect(
      upcomingLine(INSIGHTS.upcoming.payments[1]!, '2026-11-26', 'en'),
    ).toBe('Due 05/12 · in 9 days');
    expect(suggestionWords(INSIGHTS.suggestions[0]!, 'en').text).toBe(
      'Pay the full 6.420.000 ₫ before the due date to avoid interest.',
    );
    expect(suggestionWords(INSIGHTS.suggestions[1]!, 'en')).toMatchObject({
      title: 'Cà phê is up 37% this month',
      text: 'Spent 1.240.000 ₫. Earlier months averaged 900.000 ₫.',
    });
  });
});

describe('S01 in English', () => {
  it('draws the wide screen', async () => {
    open(1440);
    await screen.findByRole('region', { name: 'Budget for November' });
    await screen.findByText('Lương tháng 11');

    expect(
      screen.getByRole('heading', {
        level: 1,
        name: 'Good morning, Minh Anh',
      }),
    ).toBeTruthy();
    expect(screen.getByText('Thursday, 26/11/2026')).toBeTruthy();
    expect(screen.getByText('November 2026')).toBeTruthy();
    for (const name of [
      'Cash flow',
      'Recent transactions',
      'November income',
      'November expenses',
      'Spending by category',
      'Coming up',
    ]) {
      expect(await screen.findByRole('region', { name })).toBeTruthy();
    }
    expect(screen.getByRole('button', { name: 'Quick add' })).toBeTruthy();
    expect(screen.getByText('Total assets · 2 wallets')).toBeTruthy();
    expect(screen.getByText('Income and spending, last 6 months')).toBeTruthy();
  });

  it('draws the jars and the goals in English', async () => {
    open(1440);
    const jars = await screen.findByRole('region', {
      name: 'Budget for November',
    });
    expect(jars.textContent).toContain('6 jars');
    expect(jars.textContent).toContain('under pace');

    const goals = await screen.findByRole('region', { name: 'Goals & funds' });
    await screen.findByText('6 months covered by 06/2027');
    expect(goals.textContent).toContain('Needs more');
  });

  it('says month, and marks an income that is an estimate', async () => {
    open(1440, {
      budget: {
        ...BUDGET,
        plan: { method: 'jars', revision: 1 },
        income: {
          total: '32000000',
          provisionalFrom: '2026-10',
          transactions: [],
        },
      },
    });
    const jars = await screen.findByRole('region', {
      name: 'Budget for November',
    });
    expect(jars.textContent).toContain('Spent this month');
    expect(jars.textContent).toContain('Income estimated from October');
  });

  it('draws the phone', async () => {
    open(390);
    await screen.findByRole('region', { name: 'Budget for November' });

    expect(
      await screen.findByRole('region', { name: "Today's transactions" }),
    ).toBeTruthy();
    expect(screen.getByRole('region', { name: 'See more' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Account' })).toBeTruthy();
    expect(screen.getByText('Total assets · 2 wallets')).toBeTruthy();
    expect(screen.getByText('Choose what shows on Overview')).toBeTruthy();

    // Both wrap instead of ending in an ellipsis.
    for (const line of [
      await screen.findByText(/· 08:15$/),
      await screen.findByText(/is the largest ·/),
    ]) {
      expect(line.classList.contains('line-clamp-2')).toBe(true);
      expect(line.classList.contains('truncate')).toBe(false);
    }
  });

  it('stays Vietnamese while the choice is closed', async () => {
    flags.languageChoice = false;
    open(1440);

    expect(
      await screen.findByRole('region', { name: 'Ngân sách tháng 11' }),
    ).toBeTruthy();
    expect(screen.getByText('Thứ Năm, 26/11/2026')).toBeTruthy();
  });
});

describe('the bar of English default names', () => {
  it('counts the stored "Other" in the part for the rest', () => {
    const other = { ...OTHER, name: 'Other' };
    const food = { ...FOOD, name: 'Food and drink' };
    const segments = categorySegments(
      [
        { categoryId: food.id, name: food.name, amount: 2n },
        { categoryId: other.id, name: other.name, amount: 1n },
      ],
      categoryColors([food, other]),
      'en',
    );

    expect(segments.map((each) => [each.name, each.color])).toEqual([
      ['Food and drink', 'bg-chart-1'],
      ['Other', 'bg-chart-other'],
    ]);
  });
});
