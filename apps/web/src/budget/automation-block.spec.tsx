import type { BudgetAutomation, BudgetView } from '@fintrack/shared';
import { QueryClient } from '@tanstack/react-query';
import { createMemoryHistory } from '@tanstack/react-router';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../app.js';
import { id } from '../goals/test-data.js';
import {
  BANK_ID,
  BUDGET,
  CASH_ID,
  CATEGORIES,
  WS_ID,
  json,
  phoneMedia,
} from '../overview/test-data.js';
import { createAppRouter } from '../routes.js';

const useSessionMock = vi.fn();

vi.mock('../lib/auth-client.js', () => ({
  authClient: {
    useSession: () => useSessionMock(),
    signUp: { email: vi.fn() },
    signIn: { email: vi.fn() },
    signOut: vi.fn(),
    sendVerificationEmail: vi.fn(),
  },
}));

const CARD_ID = id(800);
const OFF: BudgetAutomation = {
  splitOnPayday: false,
  suggestLeftover: false,
  splitPeriodStart: null,
  leftover: null,
};
const OFFER = {
  periodStart: '2026-10-01',
  periodEnd: '2026-10-31',
  amount: 2_500_000n,
};

interface Setup {
  role?: 'owner' | 'member';
  view?: BudgetView;
  automation?: BudgetAutomation;
  /** What a PATCH or a POST answers; by default the state it would make. */
  reply?: (request: {
    method: string;
    body: Record<string, unknown>;
  }) => Response | undefined;
  failRead?: boolean;
  /** The wallets fail to read until the test heals them. */
  failWallets?: boolean;
}

function open({
  role = 'owner',
  view = BUDGET,
  automation = OFF,
  reply,
  failRead = false,
  failWallets = false,
}: Setup = {}) {
  let walletsDown = failWallets;
  let state = automation;
  const base = `/api/workspaces/${WS_ID}`;
  const writes: {
    method: string;
    url: string;
    body: Record<string, unknown>;
  }[] = [];
  const reads = { automation: 0, view: 0, wallets: 0 };

  const fetchMock = vi.fn(
    async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();
      const method = init?.method ?? 'GET';
      const body = init?.body
        ? (JSON.parse(String(init.body)) as Record<string, unknown>)
        : {};
      if (url === '/api/workspaces') {
        return json({
          workspaces: [
            {
              id: WS_ID,
              name: 'Cá nhân',
              currency: 'VND',
              timezone: 'Asia/Ho_Chi_Minh',
              monthStartDay: 1,
              role,
            },
          ],
        });
      }
      if (url === `${base}/wallets`) {
        reads.wallets += 1;
        if (walletsDown) {
          return json({ code: 'INTERNAL', message: 'x' }, 500);
        }
        const wallet = (walletId: string, type: string, name: string) => ({
          id: walletId,
          type,
          name,
          openingBalance: 0n,
          creditLimit: type === 'credit' ? 10_000_000n : null,
          balance: 1_000_000n,
        });
        return json({
          wallets: [
            wallet(CASH_ID, 'cash', 'Tiền mặt'),
            wallet(BANK_ID, 'bank', 'Tiết kiệm'),
            wallet(CARD_ID, 'credit', 'Thẻ VIB'),
          ],
        });
      }
      if (url === `${base}/categories`) return json({ categories: CATEGORIES });
      if (url === `${base}/budget/automation`) {
        if (method === 'GET') {
          reads.automation += 1;
          return failRead
            ? json({ code: 'INTERNAL', message: 'x' }, 500)
            : json(state);
        }
        writes.push({ method, url, body });
        const answered = reply?.({ method, body });
        if (answered) return answered;
        state = { ...state, ...(body as Partial<BudgetAutomation>) };
        return json(state);
      }
      if (url === `${base}/budget/leftover`) {
        writes.push({ method, url, body });
        const answered = reply?.({ method, body });
        if (answered) {
          // A 409 says that the server moved on: the offer is not there any more.
          if (answered.status === 409) state = { ...state, leftover: null };
          return answered;
        }
        state = { ...state, leftover: null };
        return json(state);
      }
      if (url.startsWith(`${base}/budget`)) {
        reads.view += 1;
        return json(view);
      }
      return json({ code: 'NOT_FOUND', message: 'Not found' }, 404);
    },
  );
  vi.stubGlobal('fetch', fetchMock);

  const router = createAppRouter(
    createMemoryHistory({ initialEntries: ['/budget'] }),
  );
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(<App router={router} queryClient={queryClient} />);
  return {
    writes,
    reads,
    healWallets: () => {
      walletsDown = false;
    },
  };
}

const block = () => screen.findByRole('region', { name: 'Quy tắc tự động' });
const user = () => userEvent.setup({ advanceTimers: vi.advanceTimersByTime });

/** Opens a wallet field of the leftover form and picks one of its wallets. */
async function pick(
  actions: ReturnType<typeof user>,
  form: HTMLElement,
  field: string,
  option: string,
) {
  await actions.click(
    await within(form).findByRole('button', {
      name: new RegExp(`^${field}`),
    }),
  );
  // An option also shows the wallet's balance after its name.
  await actions.click(
    await screen.findByRole('option', { name: new RegExp(`^${option}`) }),
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(new Date('2026-11-26T02:00:00Z'));
  useSessionMock.mockReturnValue({
    data: { user: { id: 'u1', name: 'Minh Anh', email: 'anh@example.com' } },
    isPending: false,
    isRefetching: false,
    error: null,
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('the automation block of S04', () => {
  it('sends only the switch that the owner moves (AC-6)', async () => {
    const { writes } = open();
    const actions = user();
    const panel = await block();

    const split = within(panel).getByRole('switch', {
      name: 'Ngày lương tự chia vào 6 lọ',
    });
    const leftover = within(panel).getByRole('switch', {
      name: 'Tiền thừa cuối kỳ sang Tiết kiệm',
    });
    expect(split.getAttribute('aria-checked')).toBe('false');

    await actions.click(split);
    await waitFor(() =>
      expect(split.getAttribute('aria-checked')).toBe('true'),
    );
    expect(writes).toHaveLength(1);
    expect(writes[0]).toMatchObject({
      method: 'PATCH',
      body: { splitOnPayday: true },
    });
    expect(Object.keys(writes[0]!.body)).toEqual(['splitOnPayday']);

    await actions.click(leftover);
    await waitFor(() =>
      expect(leftover.getAttribute('aria-checked')).toBe('true'),
    );
    expect(writes[1]!.body).toEqual({ suggestLeftover: true });
    // The first switch kept its state: the answer was the whole of it.
    expect(split.getAttribute('aria-checked')).toBe('true');
  });

  it('names the rows by the method, and links the 85% alert (AC-6)', async () => {
    open({
      view: {
        ...BUDGET,
        plan: { ...BUDGET.plan!, method: 'fifty_thirty_twenty' },
      },
    });
    const panel = await block();
    expect(
      within(panel).getByRole('switch', {
        name: 'Ngày lương tự chia vào 3 nhóm',
      }),
    ).toBeTruthy();
    expect(
      within(panel)
        .getByRole('link', { name: /Báo khi lọ dùng quá 85%/ })
        .getAttribute('href'),
    ).toBe('/settings/notifications');
    expect(
      within(panel).getByText('Gợi ý khi kỳ đóng, chỉ chuyển khi bạn xác nhận'),
    ).toBeTruthy();
  });

  it('hides the split row where the income does not set the limits (AC-6)', async () => {
    open({
      view: { ...BUDGET, plan: { ...BUDGET.plan!, method: 'envelopes' } },
    });
    const panel = await block();
    expect(within(panel).queryByText(/Ngày lương tự chia/)).toBeNull();
    expect(within(panel).getAllByRole('switch')).toHaveLength(1);
  });

  it('says when the split has run for this period', async () => {
    open({
      automation: {
        ...OFF,
        splitOnPayday: true,
        splitPeriodStart: '2026-11-01',
      },
    });
    expect(
      await within(await block()).findByText('Kỳ này đã chia theo lương'),
    ).toBeTruthy();
  });

  it('lets a member read, and nothing else (AC-6)', async () => {
    const { writes } = open({
      role: 'member',
      automation: { ...OFF, suggestLeftover: true, leftover: OFFER },
    });
    const panel = await block();
    await within(panel).findByText('Chỉ chủ sở hữu đổi được các quy tắc này.');

    for (const each of within(panel).getAllByRole('switch')) {
      expect((each as HTMLButtonElement).disabled).toBe(true);
    }
    expect(within(panel).queryByText(/còn dư/)).toBeNull();
    await user().click(within(panel).getAllByRole('switch')[0]!);
    expect(writes).toHaveLength(0);
  });

  it('keeps a failed write off the switch and says so', async () => {
    open({
      reply: () => json({ code: 'INTERNAL', message: 'Lỗi.' }, 500),
    });
    const panel = await block();
    const split = within(panel).getByRole('switch', {
      name: 'Ngày lương tự chia vào 6 lọ',
    });
    await user().click(split);
    expect(await within(panel).findByRole('alert')).toBeTruthy();
    expect(split.getAttribute('aria-checked')).toBe('false');
  });

  it('shows its own loading and failed states (AC-6)', async () => {
    const { reads } = open({ failRead: true });
    const retry = await screen.findByRole('button', {
      name: 'Thử lại: Không tải được quy tắc tự động.',
    });
    // The plan is on screen: only this block failed.
    expect(screen.getByText('Còn lại kỳ này')).toBeTruthy();
    const before = { automation: reads.automation, view: reads.view };
    await user().click(retry);
    await waitFor(() => expect(reads.automation).toBe(before.automation + 1));
    expect(reads.view).toBe(before.view);
  });
});

describe('the leftover sheet', () => {
  const offered = { ...OFF, suggestLeftover: true, leftover: OFFER };

  async function openSheet() {
    const actions = user();
    const panel = await block();
    expect(
      await within(panel).findByText(/Kỳ 1\/10–31\/10 còn dư 2,50 tr/),
    ).toBeTruthy();
    await actions.click(
      within(panel).getByRole('button', { name: 'Chuyển tiền dư' }),
    );
    const sheet = await screen.findByRole('dialog', { name: 'Chuyển tiền dư' });
    return { actions, sheet, panel };
  }

  it('refuses an amount above the offer and two equal wallets (AC-6)', async () => {
    const { writes } = open({ automation: offered });
    const { actions, sheet } = await openSheet();

    // The credit card is no place to put savings.
    await actions.click(
      await within(sheet).findByRole('button', { name: /^Từ ví/ }),
    );
    expect(await screen.findAllByRole('option')).toHaveLength(2);
    expect(screen.queryByRole('option', { name: /^Thẻ VIB/ })).toBeNull();
    await actions.click(screen.getByRole('option', { name: /^Tiền mặt/ }));

    const amount = within(sheet).getByRole('textbox', { name: 'Số tiền' });
    expect((amount as HTMLInputElement).value).toBe('2.500.000');
    expect(within(sheet).getByText('Tối đa 2.500.000 ₫')).toBeTruthy();
    await actions.clear(amount);
    await actions.type(amount, '2600000');
    await pick(actions, sheet, 'Về ví', 'Tiền mặt');
    await actions.click(within(sheet).getByRole('button', { name: 'Chuyển' }));

    expect(
      within(sheet).getByText('Chỉ chuyển được tối đa 2.500.000 ₫.'),
    ).toBeTruthy();
    expect(within(sheet).getByText('Chọn hai ví khác nhau.')).toBeTruthy();
    expect(writes).toHaveLength(0);
  });

  it('sends one move and closes when it is made (AC-6)', async () => {
    const { writes } = open({ automation: offered });
    const { actions, sheet, panel } = await openSheet();

    const amount = within(sheet).getByRole('textbox', { name: 'Số tiền' });
    await actions.clear(amount);
    await actions.type(amount, '2000000');
    await pick(actions, sheet, 'Từ ví', 'Tiền mặt');
    await pick(actions, sheet, 'Về ví', 'Tiết kiệm');
    await actions.click(within(sheet).getByRole('button', { name: 'Chuyển' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(writes).toEqual([
      {
        method: 'POST',
        url: `/api/workspaces/${WS_ID}/budget/leftover`,
        body: {
          periodStart: '2026-10-01',
          amount: '2000000',
          walletId: CASH_ID,
          toWalletId: BANK_ID,
        },
      },
    ]);
    // The offer is gone, and a second confirmation cannot be made.
    expect(within(panel).queryByText(/còn dư/)).toBeNull();
  });

  it('says that an old offer cannot be moved (AC-6)', async () => {
    open({
      automation: offered,
      reply: ({ method }) =>
        method === 'POST'
          ? json({ code: 'CONFLICT', message: 'old' }, 409)
          : undefined,
    });
    const { actions, sheet } = await openSheet();
    await pick(actions, sheet, 'Từ ví', 'Tiền mặt');
    await pick(actions, sheet, 'Về ví', 'Tiết kiệm');
    await actions.click(within(sheet).getByRole('button', { name: 'Chuyển' }));

    // The offer is gone, so the sheet closes and the block says why.
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    const panel = await block();
    expect(
      await within(panel).findByText('Gợi ý này đã cũ hoặc đã được chuyển.'),
    ).toBeTruthy();
    expect(within(panel).queryByText(/còn dư/)).toBeNull();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('reads the wallets again from the form when they fail', async () => {
    const { reads, healWallets } = open({
      automation: offered,
      failWallets: true,
    });
    const { actions, sheet } = await openSheet();
    expect((await within(sheet).findByRole('alert')).textContent).toContain(
      'Không tải được ví.',
    );
    const submit = within(sheet).getByRole('button', { name: 'Chuyển' });
    expect((submit as HTMLButtonElement).disabled).toBe(true);

    healWallets();
    const before = reads.wallets;
    await actions.click(within(sheet).getByRole('button', { name: 'Thử lại' }));
    await within(sheet).findByRole('button', { name: /^Từ ví/ });
    expect(reads.wallets).toBe(before + 1);
    expect((submit as HTMLButtonElement).disabled).toBe(false);
  });

  it('says what it does once, in a dialog and in a phone sheet (AC-6)', async () => {
    const text =
      'Chỉ ghi một giao dịch chuyển ví khi bạn xác nhận. Hạn mức và kỳ đã đóng không đổi.';
    open({ automation: offered });
    const { sheet } = await openSheet();
    expect(within(sheet).getAllByText(text)).toHaveLength(1);
  });

  it('opens as a sheet on a phone (AC-6)', async () => {
    vi.stubGlobal('matchMedia', phoneMedia());
    open({ automation: offered });
    const { sheet } = await openSheet();
    expect(
      within(sheet).getByRole('textbox', { name: 'Số tiền' }),
    ).toBeTruthy();
    expect(
      within(sheet).getByText(/Chỉ ghi một giao dịch chuyển ví/),
    ).toBeTruthy();
  });
});
