import type { BudgetMethod, BudgetView } from '@fintrack/shared';
import { QueryClient } from '@tanstack/react-query';
import { createMemoryHistory } from '@tanstack/react-router';
import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../app.js';
import {
  BUDGET,
  CATEGORIES,
  WALLETS,
  WS_ID,
  json,
} from '../overview/test-data.js';
import { createAppRouter } from '../routes.js';

vi.mock('../lib/auth-client.js', () => ({
  authClient: {
    useSession: () => ({
      data: { user: { id: 'u1', name: 'Minh Anh', email: 'a@example.com' } },
      isPending: false,
      isRefetching: false,
      error: null,
    }),
    signUp: { email: vi.fn() },
    signIn: { email: vi.fn() },
    signOut: vi.fn(),
    sendVerificationEmail: vi.fn(),
  },
}));

const base = `/api/workspaces/${WS_ID}`;

function open(method: BudgetMethod, setAside: bigint) {
  const view: BudgetView = {
    ...BUDGET,
    plan: { ...BUDGET.plan!, method, income: 20_000_000n },
    spentTotal: 5_000_000n,
    setAside,
  };
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString();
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
      if (url === `${base}/budget/automation`) {
        return json({
          splitOnPayday: false,
          suggestLeftover: false,
          splitPeriodStart: null,
          leftover: null,
        });
      }
      if (url.startsWith(`${base}/budget`)) return json(view);
      return json({ code: 'NOT_FOUND', message: 'Not found' }, 404);
    }),
  );
  const router = createAppRouter(
    createMemoryHistory({ initialEntries: ['/budget'] }),
  );
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(<App router={router} queryClient={queryClient} />);
}

/** The label of a summary figure, and the figure beside it. */
const figure = (label: string) =>
  screen.queryByText(label)?.parentElement?.textContent ?? null;

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('the set-aside figure of S04 (ADR-095)', () => {
  it.each<BudgetMethod>(['fifty_thirty_twenty', 'jars'])(
    'is shown for %s and comes off what is left',
    async (method) => {
      open(method, 1_000_000n);
      await screen.findByText('Còn lại kỳ này');

      expect(figure('Đã để dành')).toContain('1.000.000');
      expect(figure('Đã chi')).toContain('5.000.000');
      expect(figure('Còn lại kỳ này')).toContain('14.000.000');
    },
  );

  it('is shown at 0 too', async () => {
    open('jars', 0n);
    await screen.findByText('Còn lại kỳ này');

    expect(figure('Đã để dành')).toContain('0');
  });

  it.each<BudgetMethod>(['envelopes', 'zero_based'])(
    'is not shown for %s',
    async (method) => {
      open(method, 0n);
      await screen.findByText('Còn lại kỳ này');

      expect(figure('Đã để dành')).toBeNull();
    },
  );
});
