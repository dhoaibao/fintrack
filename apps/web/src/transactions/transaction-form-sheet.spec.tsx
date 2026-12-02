import { QueryClient } from '@tanstack/react-query';
import { createMemoryHistory } from '@tanstack/react-router';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../app.js';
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

const WS_ID = '11111111-1111-4111-8111-111111111111';
const CASH_ID = '22222222-2222-4222-8222-222222222222';
const BANK_ID = '22222222-2222-4222-8222-222222222223';
const CAT_COFFEE = '33333333-3333-4333-8333-333333333331';
const CAT_SALARY = '33333333-3333-4333-8333-333333333332';
const TX_1 = '44444444-4444-4444-8444-444444444441';

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

/** Opens the calendar of "Ngày" and walks to the month of a day, then picks it. */
async function pickDay(user: UserEvent, date: string) {
  await user.click(screen.getByRole('button', { name: /^Ngày/ }));
  const layer = await screen.findByRole('dialog', { name: 'Ngày' });
  const [year, month, day] = date.split('-');
  const name = `${day}/${month}/${year}`;
  for (let step = 0; step < 24; step += 1) {
    const target = within(layer).queryByRole('button', { name });
    if (target) {
      await user.click(target);
      return;
    }
    const grid = within(layer).getByRole('grid');
    const [back, forward] =
      grid.previousElementSibling!.querySelectorAll('button');
    const [shownDay, shownMonth, shownYear] = grid
      .querySelector('[data-cursor]')!
      .getAttribute('aria-label')!
      .split(', ')[0]!
      .split('/');
    await user.click(
      date < `${shownYear}-${shownMonth}-${shownDay}` ? back! : forward!,
    );
  }
  throw new Error(`No day ${date} in the calendar`);
}

describe('TransactionFormSheet add & edit flows', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date('2026-11-26T12:00:00Z'));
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

  it('creates an expense with canonical VND string, handles VALIDATION_FAILED details, and edits via PUT', async () => {
    let transactions = [
      {
        id: TX_1,
        kind: 'expense',
        amount: '35000',
        walletId: CASH_ID,
        toWalletId: null,
        categoryId: CAT_COFFEE,
        occurredAt: '2026-11-26T08:15:00+07:00',
        title: 'Cà phê sáng',
        note: null,
        split: null,
        source: 'manual',
      },
    ];
    let failTitleValidationOnce = true;

    const fetchMock = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = typeof input === 'string' ? input : input.toString();
        const method = init?.method ?? 'GET';

        if (url === '/api/workspaces') {
          return jsonResponse({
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
        if (url === `/api/workspaces/${WS_ID}/wallets`) {
          return jsonResponse({
            wallets: [
              {
                id: CASH_ID,
                type: 'cash',
                name: 'Tiền mặt',
                openingBalance: '0',
                creditLimit: null,
                balance: '-35000',
              },
              {
                id: BANK_ID,
                type: 'bank',
                name: 'Vietcombank',
                openingBalance: '0',
                creditLimit: null,
                balance: '0',
              },
            ],
          });
        }
        if (url === `/api/workspaces/${WS_ID}/categories`) {
          return jsonResponse({
            categories: [
              {
                id: CAT_COFFEE,
                parentId: null,
                name: 'Cà phê',
                kind: 'expense',
                icon: 'coffee',
                colorToken: 'blue',
              },
              {
                id: CAT_SALARY,
                parentId: null,
                name: 'Lương',
                kind: 'income',
                icon: 'briefcase',
                colorToken: 'green',
              },
            ],
          });
        }
        if (
          method === 'GET' &&
          url.startsWith(`/api/workspaces/${WS_ID}/transactions`)
        ) {
          return jsonResponse({
            days: [
              {
                date: '2026-11-26',
                income: '0',
                expense: transactions
                  .reduce((sum, t) => sum + BigInt(t.amount), 0n)
                  .toString(),
                transactions,
              },
            ],
          });
        }
        if (
          method === 'POST' &&
          url === `/api/workspaces/${WS_ID}/transactions`
        ) {
          if (failTitleValidationOnce) {
            failTitleValidationOnce = false;
            return jsonResponse(
              {
                code: 'VALIDATION_FAILED',
                message: 'Validation failed',
                details: [{ path: ['title'], message: 'Too long' }],
              },
              400,
            );
          }
          const body = JSON.parse(init!.body as string);
          const created = {
            id: '44444444-4444-4444-8444-444444444499',
            kind: body.kind,
            amount: body.amount,
            walletId: body.walletId,
            toWalletId: body.toWalletId ?? null,
            categoryId: body.categoryId ?? null,
            occurredAt: body.occurredAt,
            title: body.title ?? null,
            note: body.note ?? null,
            split: null,
            source: 'manual',
          };
          transactions = [created, ...transactions];
          return jsonResponse(created, 201);
        }
        if (
          method === 'PUT' &&
          url === `/api/workspaces/${WS_ID}/transactions/${TX_1}`
        ) {
          const body = JSON.parse(init!.body as string);
          const updated = {
            ...transactions.find((t) => t.id === TX_1)!,
            kind: body.kind,
            amount: body.amount,
            walletId: body.walletId,
            toWalletId: body.toWalletId ?? null,
            categoryId: body.categoryId ?? null,
            occurredAt: body.occurredAt,
            title: body.title ?? null,
            note: body.note ?? null,
          };
          transactions = transactions.map((t) => (t.id === TX_1 ? updated : t));
          return jsonResponse(updated, 200);
        }
        return jsonResponse({ code: 'NOT_FOUND', message: 'Not found' }, 404);
      },
    );
    vi.stubGlobal('fetch', fetchMock);

    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const router = createAppRouter(
      createMemoryHistory({ initialEntries: ['/transactions'] }),
    );
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(<App router={router} queryClient={queryClient} />);
    await screen.findByText('Cà phê sáng');

    // Open Add form from desktop button.
    const addButtons = screen.getAllByRole('button', {
      name: 'Thêm giao dịch',
    });
    await user.click(addButtons[0]!);
    await screen.findByRole('dialog', { name: 'Thêm giao dịch' });

    // Submit without amount -> client validation error, no POST sent.
    await user.click(screen.getByRole('button', { name: 'Lưu giao dịch' }));
    expect(await screen.findByText('Nhập số tiền lớn hơn 0.')).toBeTruthy();
    expect(
      fetchMock.mock.calls.some(([, init]) => init?.method === 'POST'),
    ).toBe(false);

    // Fill amount "52k" and title "Grab", submit -> first POST returns VALIDATION_FAILED on title.
    await user.type(screen.getByRole('textbox', { name: 'Số tiền' }), '52k');
    await user.type(
      screen.getByRole('textbox', { name: 'Tên giao dịch' }),
      'Grab',
    );
    await user.click(screen.getByRole('button', { name: 'Lưu giao dịch' }));
    expect(
      await screen.findByText('Tên giao dịch từ 1 đến 100 ký tự.'),
    ).toBeTruthy();

    // Submit again -> succeeds with canonical string "52000" and refreshes list.
    await user.click(screen.getByRole('button', { name: 'Lưu giao dịch' }));
    await waitFor(() => {
      expect(
        screen.queryByRole('dialog', { name: 'Thêm giao dịch' }),
      ).toBeNull();
    });
    expect(await screen.findByText('Grab')).toBeTruthy();

    const postCall = fetchMock.mock.calls.find(
      ([url, init]) =>
        url === `/api/workspaces/${WS_ID}/transactions` &&
        init?.method === 'POST',
    );
    expect(JSON.parse(postCall![1]!.body as string)).toMatchObject({
      kind: 'expense',
      amount: '52000',
      title: 'Grab',
      walletId: CASH_ID,
      categoryId: CAT_COFFEE,
    });

    // Open detail for TX_1 and edit via PUT.
    await user.click(screen.getByText('Cà phê sáng'));
    await user.click(await screen.findByRole('button', { name: 'Sửa' }));
    await screen.findByRole('dialog', { name: 'Sửa giao dịch' });

    const titleField = screen.getByRole<HTMLInputElement>('textbox', {
      name: 'Tên giao dịch',
    });
    expect(titleField.value).toBe('Cà phê sáng');
    await user.clear(titleField);
    await user.type(titleField, 'Highlands Coffee');
    await user.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));

    expect(
      (await screen.findAllByText('Highlands Coffee')).length,
    ).toBeGreaterThanOrEqual(2);
    const putCall = fetchMock.mock.calls.find(
      ([, init]) => init?.method === 'PUT',
    );
    expect(JSON.parse(putCall![1]!.body as string)).toMatchObject({
      title: 'Highlands Coffee',
      amount: '35000',
    });

    // Open Add form again and create a transfer.
    await user.click(
      screen.getAllByRole('button', { name: 'Thêm giao dịch' })[0]!,
    );
    await screen.findByRole('dialog', { name: 'Thêm giao dịch' });
    await user.click(screen.getByRole('radio', { name: 'Chuyển ví' }));
    await user.type(screen.getByRole('textbox', { name: 'Số tiền' }), '200k');
    await user.click(screen.getByRole('button', { name: 'Lưu giao dịch' }));

    await waitFor(() => {
      expect(
        screen.queryByRole('dialog', { name: 'Thêm giao dịch' }),
      ).toBeNull();
    });
    const transferPost = fetchMock.mock.calls.filter(
      ([url, init]) =>
        url === `/api/workspaces/${WS_ID}/transactions` &&
        init?.method === 'POST',
    );
    expect(
      JSON.parse(transferPost[transferPost.length - 1]![1]!.body as string),
    ).toMatchObject({
      kind: 'transfer',
      amount: '200000',
      walletId: CASH_ID,
      toWalletId: BANK_ID,
    });
  });

  it('preserves exact occurredAt (seconds and DST overlap) and split on title-only edit, blocks split overflow and DST gaps', async () => {
    const splitTx = {
      id: TX_1,
      kind: 'expense',
      amount: '105000',
      walletId: CASH_ID,
      toWalletId: null,
      categoryId: CAT_COFFEE,
      occurredAt: '2026-11-01T01:30:45-05:00',
      title: 'Lẩu',
      note: null,
      split: {
        totalAmount: '420000',
        peopleCount: 4,
        myShare: '105000',
      },
      source: 'manual',
    };
    const putBodies: Array<Record<string, unknown>> = [];

    const fetchMock = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = typeof input === 'string' ? input : input.toString();
        const method = init?.method ?? 'GET';
        if (url === '/api/workspaces') {
          return jsonResponse({
            workspaces: [
              {
                id: WS_ID,
                name: 'Cá nhân',
                currency: 'VND',
                timezone: 'America/New_York',
                monthStartDay: 1,
                role: 'owner',
              },
            ],
          });
        }
        if (url === `/api/workspaces/${WS_ID}/wallets`) {
          return jsonResponse({
            wallets: [
              {
                id: CASH_ID,
                type: 'cash',
                name: 'Tiền mặt',
                openingBalance: '0',
                creditLimit: null,
                balance: '-105000',
              },
            ],
          });
        }
        if (url === `/api/workspaces/${WS_ID}/categories`) {
          return jsonResponse({
            categories: [
              {
                id: CAT_COFFEE,
                parentId: null,
                name: 'Cà phê',
                kind: 'expense',
                icon: 'coffee',
                colorToken: 'blue',
              },
              {
                id: CAT_SALARY,
                parentId: null,
                name: 'Lương',
                kind: 'income',
                icon: 'briefcase',
                colorToken: 'green',
              },
            ],
          });
        }
        if (
          method === 'GET' &&
          url.startsWith(`/api/workspaces/${WS_ID}/transactions`)
        ) {
          return jsonResponse({
            days: [
              {
                date: '2026-11-01',
                income: '0',
                expense: '105000',
                transactions: [splitTx],
              },
            ],
          });
        }
        if (
          method === 'PUT' &&
          url === `/api/workspaces/${WS_ID}/transactions/${TX_1}`
        ) {
          const body = JSON.parse(init!.body as string) as Record<
            string,
            unknown
          >;
          putBodies.push(body);
          return jsonResponse({ ...splitTx, ...body }, 200);
        }
        return jsonResponse({ code: 'NOT_FOUND', message: 'Not found' }, 404);
      },
    );
    vi.stubGlobal('fetch', fetchMock);

    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const router = createAppRouter(
      createMemoryHistory({ initialEntries: ['/transactions'] }),
    );
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(<App router={router} queryClient={queryClient} />);
    await user.click(await screen.findByText('Lẩu'));
    await user.click(await screen.findByRole('button', { name: 'Sửa' }));
    await screen.findByRole('dialog', { name: 'Sửa giao dịch' });

    // 1. Raising amount above split totalAmount (420k) blocks submit without dropping split.
    const amountField = screen.getByRole('textbox', { name: 'Số tiền' });
    await user.clear(amountField);
    await user.type(amountField, '450k');
    await user.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
    const overflowAlert = await screen.findByText(
      'Số tiền phần bạn không được vượt quá tổng chia tiền.',
    );
    expect(overflowAlert.textContent).not.toContain('₫');
    expect(putBodies).toHaveLength(0);

    // Restore valid amount and edit only title -> preserves occurredAt & split.
    await user.clear(amountField);
    await user.type(amountField, '105k');
    const titleField = screen.getByRole('textbox', { name: 'Tên giao dịch' });
    await user.clear(titleField);
    await user.type(titleField, 'Lẩu Manwah');

    // Also test DST gap rejection if user changes wall time to 2026-03-08 02:30.
    const timeInput = screen.getByRole('textbox', { name: 'Giờ' });
    await pickDay(user, '2026-03-08');
    await user.clear(timeInput);
    await user.type(timeInput, '02:30');
    await user.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
    expect(
      await screen.findByText(/Giờ này không tồn tại do chuyển đổi múi giờ/),
    ).toBeTruthy();
    expect(putBodies).toHaveLength(0);

    // Restore untouched date/time -> preserves exact 2026-11-01T01:30:45-05:00 and split.
    await pickDay(user, '2026-11-01');
    await user.clear(timeInput);
    await user.type(timeInput, '01:30');
    await user.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));

    await waitFor(() => {
      expect(putBodies).toHaveLength(1);
    });
    expect(putBodies[0]).toMatchObject({
      title: 'Lẩu Manwah',
      occurredAt: '2026-11-01T01:30:45-05:00',
      split: { totalAmount: '420000', peopleCount: 4 },
    });
  });

  it('shows retry UI inside the Add sheet instead of no-op when workspace lookup fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        jsonResponse({ code: 'INTERNAL_ERROR', message: 'fail' }, 500),
      ),
    );

    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const router = createAppRouter(
      createMemoryHistory({ initialEntries: ['/transactions'] }),
    );
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(<App router={router} queryClient={queryClient} />);
    await screen.findByText('Hệ thống đang gặp sự cố. Vui lòng thử lại sau.');

    await user.click(
      screen.getAllByRole('button', { name: 'Thêm giao dịch' })[0]!,
    );
    const dialog = await screen.findByRole('dialog', {
      name: 'Thêm giao dịch',
    });
    expect(dialog.textContent).toContain(
      'Hệ thống đang gặp sự cố. Vui lòng thử lại sau.',
    );
    expect(
      within(dialog).getByRole('button', { name: 'Thử lại' }),
    ).toBeTruthy();
  });

  it('does not let a delayed POST or PUT completion close a newer form opening', async () => {
    let resolvePost!: (res: Response) => void;
    let resolvePut!: (res: Response) => void;
    const baseTx = {
      id: TX_1,
      kind: 'expense',
      amount: '35000',
      walletId: CASH_ID,
      toWalletId: null,
      categoryId: CAT_COFFEE,
      occurredAt: '2026-11-26T08:15:00+07:00',
      title: 'Cà phê sáng',
      note: null,
      split: null,
      source: 'manual',
    };

    const fetchMock = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = typeof input === 'string' ? input : input.toString();
        const method = init?.method ?? 'GET';
        if (url === '/api/workspaces') {
          return jsonResponse({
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
        if (url === `/api/workspaces/${WS_ID}/wallets`) {
          return jsonResponse({
            wallets: [
              {
                id: CASH_ID,
                type: 'cash',
                name: 'Tiền mặt',
                openingBalance: '0',
                creditLimit: null,
                balance: '-35000',
              },
            ],
          });
        }
        if (url === `/api/workspaces/${WS_ID}/categories`) {
          return jsonResponse({
            categories: [
              {
                id: CAT_COFFEE,
                parentId: null,
                name: 'Cà phê',
                kind: 'expense',
                icon: 'coffee',
                colorToken: 'blue',
              },
            ],
          });
        }
        if (
          method === 'GET' &&
          url.startsWith(`/api/workspaces/${WS_ID}/transactions`)
        ) {
          return jsonResponse({
            days: [
              {
                date: '2026-11-26',
                income: '0',
                expense: '35000',
                transactions: [baseTx],
              },
            ],
          });
        }
        if (
          method === 'POST' &&
          url === `/api/workspaces/${WS_ID}/transactions`
        ) {
          return new Promise<Response>((resolve) => {
            resolvePost = resolve;
          });
        }
        if (
          method === 'PUT' &&
          url === `/api/workspaces/${WS_ID}/transactions/${TX_1}`
        ) {
          return new Promise<Response>((resolve) => {
            resolvePut = resolve;
          });
        }
        return jsonResponse({ code: 'NOT_FOUND', message: 'Not found' }, 404);
      },
    );
    vi.stubGlobal('fetch', fetchMock);

    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const router = createAppRouter(
      createMemoryHistory({ initialEntries: ['/transactions'] }),
    );
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(<App router={router} queryClient={queryClient} />);
    await screen.findByText('Cà phê sáng');

    // 1. Delayed POST: submit -> fields locked while saving -> Hủy -> reopen Add and type draft -> release old POST.
    await user.click(
      screen.getAllByRole('button', { name: 'Thêm giao dịch' })[0]!,
    );
    await user.type(screen.getByRole('textbox', { name: 'Số tiền' }), '20k');
    await user.click(screen.getByRole('button', { name: 'Lưu giao dịch' }));
    await waitFor(() => expect(resolvePost).toBeDefined());
    expect(
      screen.getByRole<HTMLInputElement>('textbox', { name: 'Tên giao dịch' })
        .disabled,
    ).toBe(true);
    expect(
      screen.getByRole<HTMLInputElement>('textbox', { name: 'Số tiền' })
        .disabled,
    ).toBe(true);

    await user.click(screen.getByRole('button', { name: 'Hủy' }));
    await user.click(
      screen.getAllByRole('button', { name: 'Thêm giao dịch' })[0]!,
    );
    const newTitle = await screen.findByRole<HTMLInputElement>('textbox', {
      name: 'Tên giao dịch',
    });
    await user.type(newTitle, 'Bản nháp mới');

    resolvePost(
      jsonResponse(
        {
          ...baseTx,
          id: '44444444-4444-4444-8444-444444444488',
          amount: '20000',
          title: null,
        },
        201,
      ),
    );
    await screen.findByText('Đã thêm giao dịch');
    expect(screen.getByRole('dialog', { name: 'Thêm giao dịch' })).toBeTruthy();
    expect(newTitle.value).toBe('Bản nháp mới');
    await user.click(screen.getByRole('button', { name: 'Hủy' }));

    // 2. Delayed PUT: edit TX_1 -> fields locked -> Hủy -> Sửa is disabled on TX_1 -> reopen Add and type draft -> release old PUT.
    await user.click(screen.getByText('Cà phê sáng'));
    await user.click(await screen.findByRole('button', { name: 'Sửa' }));
    await user.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
    await waitFor(() => expect(resolvePut).toBeDefined());
    expect(
      screen.getByRole<HTMLInputElement>('textbox', { name: 'Tên giao dịch' })
        .disabled,
    ).toBe(true);

    await user.click(screen.getByRole('button', { name: 'Hủy' }));
    expect(
      screen.getByRole<HTMLButtonElement>('button', { name: 'Sửa' }).disabled,
    ).toBe(true);

    await user.click(
      screen.getAllByRole('button', { name: 'Thêm giao dịch' })[0]!,
    );
    const draft2 = await screen.findByRole<HTMLInputElement>('textbox', {
      name: 'Tên giao dịch',
    });
    await user.type(draft2, 'Bản nháp sau PUT');

    resolvePut(jsonResponse(baseTx, 200));
    await screen.findByText('Đã cập nhật giao dịch');
    expect(screen.getByRole('dialog', { name: 'Thêm giao dịch' })).toBeTruthy();
    expect(draft2.value).toBe('Bản nháp sau PUT');
  });

  it('prevents stale same-row PUT when editing amount 35k->50k then retitling after reconciliation', async () => {
    let txRow = {
      id: TX_1,
      kind: 'expense',
      amount: '35000',
      walletId: CASH_ID,
      toWalletId: null,
      categoryId: CAT_COFFEE,
      occurredAt: '2026-11-26T08:15:00+07:00',
      title: 'Cà phê sáng' as string | null,
      note: null,
      split: null,
      source: 'manual',
    };
    const putBodies: Array<Record<string, unknown>> = [];
    let resolveFirstPut!: (res: Response) => void;
    let putCount = 0;

    const fetchMock = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = typeof input === 'string' ? input : input.toString();
        const method = init?.method ?? 'GET';
        if (url === '/api/workspaces') {
          return jsonResponse({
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
        if (url === `/api/workspaces/${WS_ID}/wallets`) {
          return jsonResponse({
            wallets: [
              {
                id: CASH_ID,
                type: 'cash',
                name: 'Tiền mặt',
                openingBalance: '0',
                creditLimit: null,
                balance: `-${txRow.amount}`,
              },
            ],
          });
        }
        if (url === `/api/workspaces/${WS_ID}/categories`) {
          return jsonResponse({
            categories: [
              {
                id: CAT_COFFEE,
                parentId: null,
                name: 'Cà phê',
                kind: 'expense',
                icon: 'coffee',
                colorToken: 'blue',
              },
            ],
          });
        }
        if (
          method === 'GET' &&
          url.startsWith(`/api/workspaces/${WS_ID}/transactions`)
        ) {
          return jsonResponse({
            days: [
              {
                date: '2026-11-26',
                income: '0',
                expense: txRow.amount,
                transactions: [txRow],
              },
            ],
          });
        }
        if (
          method === 'PUT' &&
          url === `/api/workspaces/${WS_ID}/transactions/${TX_1}`
        ) {
          putCount += 1;
          const body = JSON.parse(init!.body as string) as Record<
            string,
            unknown
          >;
          putBodies.push(body);
          txRow = {
            ...txRow,
            amount: String(body.amount),
            title: (body.title as string | undefined) ?? null,
          };
          if (putCount === 1) {
            return new Promise<Response>((resolve) => {
              resolveFirstPut = resolve;
            });
          }
          return jsonResponse(txRow, 200);
        }
        return jsonResponse({ code: 'NOT_FOUND', message: 'Not found' }, 404);
      },
    );
    vi.stubGlobal('fetch', fetchMock);

    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const router = createAppRouter(
      createMemoryHistory({ initialEntries: ['/transactions'] }),
    );
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(<App router={router} queryClient={queryClient} />);
    await user.click(await screen.findByText('Cà phê sáng'));
    await user.click(await screen.findByRole('button', { name: 'Sửa' }));

    const amountField = screen.getByRole('textbox', { name: 'Số tiền' });
    await user.clear(amountField);
    await user.type(amountField, '50k');
    await user.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
    await waitFor(() => expect(resolveFirstPut).toBeDefined());

    // Dismiss while PUT #1 is in flight -> both Sửa and Xóa giao dịch stay disabled until PUT #1 settles.
    await user.click(screen.getByRole('button', { name: 'Hủy' }));
    const editBtn = screen.getByRole<HTMLButtonElement>('button', {
      name: 'Sửa',
    });
    const deleteBtn = screen.getByRole<HTMLButtonElement>('button', {
      name: 'Xóa giao dịch',
    });
    expect(editBtn.disabled).toBe(true);
    expect(deleteBtn.disabled).toBe(true);

    resolveFirstPut(jsonResponse(txRow, 200));
    await waitFor(() => {
      expect(editBtn.disabled).toBe(false);
    });

    // Reopen TX_1 now that row is reconciled -> amount is 50.000, retitling keeps 50000.
    await user.click(editBtn);
    const titleField = await screen.findByRole<HTMLInputElement>('textbox', {
      name: 'Tên giao dịch',
    });
    await user.clear(titleField);
    await user.type(titleField, 'Cà phê mới');
    await user.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));

    await waitFor(() => expect(putBodies).toHaveLength(2));
    expect(putBodies[1]).toMatchObject({
      amount: '50000',
      title: 'Cà phê mới',
    });
  });

  it('retains updated amount across route exit and re-entry with a held list GET after first PUT settles while inactive', async () => {
    let txRow = {
      id: TX_1,
      kind: 'expense',
      amount: '35000',
      walletId: CASH_ID,
      toWalletId: null,
      categoryId: CAT_COFFEE,
      occurredAt: '2026-11-26T08:15:00+07:00',
      title: 'Cà phê sáng' as string | null,
      note: null,
      split: null,
      source: 'manual',
    };
    const putBodies: Array<Record<string, unknown>> = [];
    let resolveFirstPut!: (res: Response) => void;
    let putCount = 0;
    let txGetCount = 0;

    const fetchMock = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = typeof input === 'string' ? input : input.toString();
        const method = init?.method ?? 'GET';
        if (url === '/api/workspaces') {
          return jsonResponse({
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
        if (url === `/api/workspaces/${WS_ID}/wallets`) {
          return jsonResponse({
            wallets: [
              {
                id: CASH_ID,
                type: 'cash',
                name: 'Tiền mặt',
                openingBalance: '0',
                creditLimit: null,
                balance: `-${txRow.amount}`,
              },
            ],
          });
        }
        if (url === `/api/workspaces/${WS_ID}/categories`) {
          return jsonResponse({
            categories: [
              {
                id: CAT_COFFEE,
                parentId: null,
                name: 'Cà phê',
                kind: 'expense',
                icon: 'coffee',
                colorToken: 'blue',
              },
            ],
          });
        }
        if (url === `/api/workspaces/${WS_ID}/overview`) {
          return jsonResponse({
            totalAssets: `-${txRow.amount}`,
            monthIncome: '0',
            monthExpense: txRow.amount,
            todayTransactions: [txRow],
          });
        }
        if (
          method === 'GET' &&
          url.startsWith(`/api/workspaces/${WS_ID}/transactions`)
        ) {
          txGetCount += 1;
          if (txGetCount >= 2) {
            // Hold subsequent list refresh open on route re-entry.
            return new Promise<Response>(() => {});
          }
          return jsonResponse({
            days: [
              {
                date: '2026-11-26',
                income: '0',
                expense: txRow.amount,
                transactions: [txRow],
              },
            ],
          });
        }
        if (
          method === 'PUT' &&
          url === `/api/workspaces/${WS_ID}/transactions/${TX_1}`
        ) {
          putCount += 1;
          const body = JSON.parse(init!.body as string) as Record<
            string,
            unknown
          >;
          putBodies.push(body);
          txRow = {
            ...txRow,
            amount: String(body.amount),
            title: (body.title as string | undefined) ?? null,
          };
          if (putCount === 1) {
            return new Promise<Response>((resolve) => {
              resolveFirstPut = resolve;
            });
          }
          return jsonResponse(txRow, 200);
        }
        return jsonResponse({ code: 'NOT_FOUND', message: 'Not found' }, 404);
      },
    );
    vi.stubGlobal('fetch', fetchMock);

    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const router = createAppRouter(
      createMemoryHistory({ initialEntries: ['/transactions'] }),
    );
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(<App router={router} queryClient={queryClient} />);
    await user.click(await screen.findByText('Cà phê sáng'));
    await user.click(await screen.findByRole('button', { name: 'Sửa' }));

    const amountField = screen.getByRole('textbox', { name: 'Số tiền' });
    await user.clear(amountField);
    await user.type(amountField, '50k');
    await user.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
    await waitFor(() => expect(resolveFirstPut).toBeDefined());

    // Dismiss sheet and leave S03 (making the month query inactive) before first PUT resolves.
    await user.click(screen.getByRole('button', { name: 'Hủy' }));
    await user.click(screen.getAllByRole('link', { name: 'Tổng quan' })[0]!);
    await waitFor(() => expect(router.state.location.pathname).toBe('/'));

    // First PUT resolves while S03 month query is inactive.
    resolveFirstPut(jsonResponse(txRow, 200));
    await screen.findByText('Đã cập nhật giao dịch');

    // Return to S03 while refreshed GET /transactions is held -> cached row must already reflect 50.000.
    await user.click(screen.getAllByRole('link', { name: 'Giao dịch' })[0]!);
    await waitFor(() =>
      expect(router.state.location.pathname).toBe('/transactions'),
    );
    await user.click(await screen.findByText('Cà phê sáng'));
    await user.click(await screen.findByRole('button', { name: 'Sửa' }));

    const retitled = await screen.findByRole<HTMLInputElement>('textbox', {
      name: 'Tên giao dịch',
    });
    expect(
      screen.getByRole<HTMLInputElement>('textbox', { name: 'Số tiền' }).value,
    ).toBe('50.000');
    await user.clear(retitled);
    await user.type(retitled, 'Cà phê sau điều hướng');
    await user.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));

    await waitFor(() => expect(putBodies).toHaveLength(2));
    expect(putBodies[1]).toMatchObject({
      amount: '50000',
      title: 'Cà phê sau điều hướng',
    });
  });

  it('ignores a stale pre-PUT GET that resolves after PUT succeeds while S03 is inactive', async () => {
    const initialRow = {
      id: TX_1,
      kind: 'expense',
      amount: '35000',
      walletId: CASH_ID,
      toWalletId: null,
      categoryId: CAT_COFFEE,
      occurredAt: '2026-11-26T08:15:00+07:00',
      title: 'Cà phê sáng' as string | null,
      note: null,
      split: null,
      source: 'manual',
    };
    let savedRow = { ...initialRow };
    const putBodies: Array<Record<string, unknown>> = [];
    let resolvePrePutRefetch!: (res: Response) => void;
    let resolveFirstPut!: (res: Response) => void;
    let txGetCount = 0;

    const fetchMock = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = typeof input === 'string' ? input : input.toString();
        const method = init?.method ?? 'GET';
        if (url === '/api/workspaces') {
          return jsonResponse({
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
        if (url === `/api/workspaces/${WS_ID}/wallets`) {
          return jsonResponse({
            wallets: [
              {
                id: CASH_ID,
                type: 'cash',
                name: 'Tiền mặt',
                openingBalance: '0',
                creditLimit: null,
                balance: `-${savedRow.amount}`,
              },
            ],
          });
        }
        if (url === `/api/workspaces/${WS_ID}/categories`) {
          return jsonResponse({
            categories: [
              {
                id: CAT_COFFEE,
                parentId: null,
                name: 'Cà phê',
                kind: 'expense',
                icon: 'coffee',
                colorToken: 'blue',
              },
            ],
          });
        }
        if (url === `/api/workspaces/${WS_ID}/overview`) {
          return jsonResponse({
            totalAssets: `-${savedRow.amount}`,
            monthIncome: '0',
            monthExpense: savedRow.amount,
            todayTransactions: [savedRow],
          });
        }
        if (
          method === 'GET' &&
          url.startsWith(`/api/workspaces/${WS_ID}/transactions`)
        ) {
          txGetCount += 1;
          if (url.includes('from=2026-10-01')) {
            return jsonResponse({ days: [] });
          }
          if (txGetCount === 1) {
            return jsonResponse({
              days: [
                {
                  date: '2026-11-26',
                  income: '0',
                  expense: '35000',
                  transactions: [initialRow],
                },
              ],
            });
          }
          if (txGetCount === 3) {
            // Stale pre-PUT refetch when user switches back to Nov before PUT settles.
            return new Promise<Response>((resolve) => {
              resolvePrePutRefetch = resolve;
            });
          }
          // Hold remount GET open after returning to S03.
          return new Promise<Response>(() => {});
        }
        if (
          method === 'PUT' &&
          url === `/api/workspaces/${WS_ID}/transactions/${TX_1}`
        ) {
          const body = JSON.parse(init!.body as string) as Record<
            string,
            unknown
          >;
          putBodies.push(body);
          savedRow = {
            ...savedRow,
            amount: String(body.amount),
            title: (body.title as string | undefined) ?? null,
          };
          if (putBodies.length === 1) {
            return new Promise<Response>((resolve) => {
              resolveFirstPut = resolve;
            });
          }
          return jsonResponse(savedRow, 200);
        }
        return jsonResponse({ code: 'NOT_FOUND', message: 'Not found' }, 404);
      },
    );
    vi.stubGlobal('fetch', fetchMock);

    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const router = createAppRouter(
      createMemoryHistory({ initialEntries: ['/transactions'] }),
    );
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(<App router={router} queryClient={queryClient} />);
    await screen.findByText('Cà phê sáng');

    // Switch Oct -> back to Nov so a background pre-PUT GET for Nov is in flight.
    await user.click(screen.getByRole('button', { name: 'Tháng trước' }));
    await screen.findByText('Chưa có giao dịch nào');
    await user.click(screen.getByRole('button', { name: 'Tháng sau' }));
    await waitFor(() => expect(resolvePrePutRefetch).toBeDefined());

    await user.click(await screen.findByText('Cà phê sáng'));
    await user.click(await screen.findByRole('button', { name: 'Sửa' }));
    const amountField = screen.getByRole('textbox', { name: 'Số tiền' });
    await user.clear(amountField);
    await user.type(amountField, '50k');
    await user.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
    await waitFor(() => expect(resolveFirstPut).toBeDefined());

    // Leave S03 before PUT settles, then resolve PUT (50000), then resolve stale pre-PUT GET (35000).
    await user.click(screen.getByRole('button', { name: 'Hủy' }));
    await user.click(screen.getAllByRole('link', { name: 'Tổng quan' })[0]!);
    await waitFor(() => expect(router.state.location.pathname).toBe('/'));

    resolveFirstPut(jsonResponse(savedRow, 200));
    await screen.findByText('Đã cập nhật giao dịch');

    resolvePrePutRefetch(
      jsonResponse({
        days: [
          {
            date: '2026-11-26',
            income: '0',
            expense: '35000',
            transactions: [initialRow],
          },
        ],
      }),
    );
    await Promise.resolve();

    // Return to S03 while remount GET is held -> edit still uses 50.000, not 35.000.
    await user.click(screen.getAllByRole('link', { name: 'Giao dịch' })[0]!);
    await waitFor(() =>
      expect(router.state.location.pathname).toBe('/transactions'),
    );
    await user.click(await screen.findByText('Cà phê sáng'));
    await user.click(await screen.findByRole('button', { name: 'Sửa' }));

    const retitled = await screen.findByRole<HTMLInputElement>('textbox', {
      name: 'Tên giao dịch',
    });
    expect(
      screen.getByRole<HTMLInputElement>('textbox', { name: 'Số tiền' }).value,
    ).toBe('50.000');
    await user.clear(retitled);
    await user.type(retitled, 'Cà phê giữ giá mới');
    await user.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));

    await waitFor(() => expect(putBodies).toHaveLength(2));
    expect(putBodies[1]).toMatchObject({
      amount: '50000',
      title: 'Cà phê giữ giá mới',
    });
  });

  it('rejects an already-open draft before PUT when a background GET observes newer data for that transaction (R7-1)', async () => {
    const oct50k = {
      id: TX_1,
      kind: 'expense',
      amount: '50000',
      walletId: CASH_ID,
      toWalletId: null,
      categoryId: CAT_COFFEE,
      occurredAt: '2026-10-15T08:15:00+07:00',
      title: 'Cà phê tháng 10',
      note: null,
      split: null,
      source: 'manual',
    };
    const oct60kSplit = {
      ...oct50k,
      amount: '60000',
      split: { totalAmount: '120000', peopleCount: 2, myShare: '60000' },
    };
    let octGetCount = 0;
    let resolveOctSecondGet!: (res: Response) => void;
    let putCount = 0;

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = typeof input === 'string' ? input : input.toString();
        const method = init?.method ?? 'GET';
        if (url === '/api/workspaces') {
          return jsonResponse({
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
        if (url === `/api/workspaces/${WS_ID}/wallets`) {
          return jsonResponse({
            wallets: [
              {
                id: CASH_ID,
                type: 'cash',
                name: 'Tiền mặt',
                openingBalance: '0',
                creditLimit: null,
                balance: '0',
              },
            ],
          });
        }
        if (url === `/api/workspaces/${WS_ID}/categories`) {
          return jsonResponse({
            categories: [
              {
                id: CAT_COFFEE,
                parentId: null,
                name: 'Cà phê',
                kind: 'expense',
                icon: 'coffee',
                colorToken: 'blue',
              },
            ],
          });
        }
        if (method === 'GET' && url.includes('from=2026-10')) {
          octGetCount += 1;
          if (octGetCount === 1) {
            return jsonResponse({
              days: [
                {
                  date: '2026-10-15',
                  income: '0',
                  expense: '50000',
                  transactions: [oct50k],
                },
              ],
            });
          }
          return new Promise<Response>((resolve) => {
            resolveOctSecondGet = resolve;
          });
        }
        if (method === 'GET' && url.includes('from=2026-11')) {
          return jsonResponse({ days: [] });
        }
        if (method === 'PUT') {
          putCount += 1;
          return jsonResponse(oct50k, 200);
        }
        return jsonResponse({ days: [] });
      }),
    );

    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const router = createAppRouter(
      createMemoryHistory({ initialEntries: ['/transactions'] }),
    );
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(<App router={router} queryClient={queryClient} />);
    await screen.findByRole('heading', { name: 'Giao dịch' });

    // Load Oct (50k cached) -> switch Nov -> return Oct (starts held Oct refetch #2) -> open Edit draft BEFORE refetch #2 resolves.
    await user.click(
      await screen.findByRole('button', { name: 'Tháng trước' }),
    );
    await screen.findByText('Cà phê tháng 10');
    await user.click(screen.getByRole('button', { name: 'Tháng sau' }));
    await screen.findByText('Chưa có giao dịch nào');
    await user.click(screen.getByRole('button', { name: 'Tháng trước' }));
    await waitFor(() => expect(resolveOctSecondGet).toBeDefined());

    await user.click(await screen.findByText('Cà phê tháng 10'));
    await user.click(await screen.findByRole('button', { name: 'Sửa' }));
    const titleField = await screen.findByRole('textbox', {
      name: 'Tên giao dịch',
    });
    await user.clear(titleField);
    await user.type(titleField, 'Đổi tên cũ');

    // Now resolve the held October GET with newer 60k + split data while the draft is still open.
    resolveOctSecondGet(
      jsonResponse({
        days: [
          {
            date: '2026-10-15',
            income: '0',
            expense: '60000',
            transactions: [oct60kSplit],
          },
        ],
      }),
    );
    expect(
      await screen.findByText(
        'Giao dịch đã thay đổi từ một phiên khác. Vui lòng đóng biểu mẫu và mở lại để sửa.',
      ),
    ).toBeTruthy();

    // Submitting the already-open stale draft must be rejected before PUT.
    await user.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
    expect(putCount).toBe(0);
  });

  it('reconciles S03 cached row from fresh S01 overview so S01->S03 title-only edit preserves 50.000₫ with month refetch held (R8-1)', async () => {
    const row35k = {
      id: TX_1,
      kind: 'expense',
      amount: '35000',
      walletId: CASH_ID,
      toWalletId: null,
      categoryId: CAT_COFFEE,
      occurredAt: '2026-11-26T08:15:00+07:00',
      title: 'Cà phê sáng',
      note: null,
      split: null,
      source: 'manual',
    };
    const row50k = {
      ...row35k,
      amount: '50000',
    };
    let monthGetCount = 0;
    const putBodies: Array<Record<string, unknown>> = [];

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = typeof input === 'string' ? input : input.toString();
        const method = init?.method ?? 'GET';
        if (url === '/api/workspaces') {
          return jsonResponse({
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
        if (url === `/api/workspaces/${WS_ID}/wallets`) {
          return jsonResponse({
            wallets: [
              {
                id: CASH_ID,
                type: 'cash',
                name: 'Tiền mặt',
                openingBalance: '0',
                creditLimit: null,
                balance: '0',
              },
            ],
          });
        }
        if (url === `/api/workspaces/${WS_ID}/categories`) {
          return jsonResponse({
            categories: [
              {
                id: CAT_COFFEE,
                parentId: null,
                name: 'Cà phê',
                kind: 'expense',
                icon: 'coffee',
                colorToken: 'blue',
              },
            ],
          });
        }
        if (url === `/api/workspaces/${WS_ID}/overview`) {
          return jsonResponse({
            totalAssets: '500000',
            monthIncome: '0',
            monthExpense: '50000',
            todayTransactions: [row50k],
          });
        }
        if (
          method === 'GET' &&
          url.startsWith(`/api/workspaces/${WS_ID}/transactions`)
        ) {
          monthGetCount += 1;
          if (monthGetCount === 1) {
            return jsonResponse({
              days: [
                {
                  date: '2026-11-26',
                  income: '0',
                  expense: '35000',
                  transactions: [row35k],
                },
              ],
            });
          }
          // Hold S03 refetch when returning from S01 overview!
          return new Promise<Response>(() => {});
        }
        if (
          method === 'PUT' &&
          url === `/api/workspaces/${WS_ID}/transactions/${TX_1}`
        ) {
          const body = JSON.parse(String(init?.body)) as Record<
            string,
            unknown
          >;
          putBodies.push(body);
          return jsonResponse(
            {
              ...row50k,
              title: (body.title as string | undefined) ?? null,
            },
            200,
          );
        }
        return jsonResponse({ code: 'NOT_FOUND', message: 'Not found' }, 404);
      }),
    );

    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const router = createAppRouter(
      createMemoryHistory({ initialEntries: ['/transactions'] }),
    );
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(<App router={router} queryClient={queryClient} />);
    await screen.findByText('Cà phê sáng');

    // Navigate to Overview (S01), which observes row50k from another session.
    await user.click(screen.getAllByRole('link', { name: 'Tổng quan' })[0]!);
    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
    const overviewRowLink = await screen.findByRole('link', {
      name: /Cà phê sáng/,
    });

    // Follow TX_1 from S01 -> S03 while S03's month refetch is held.
    await user.click(overviewRowLink);
    await waitFor(() =>
      expect(router.state.location.pathname).toBe('/transactions'),
    );

    await user.click(await screen.findByRole('button', { name: 'Sửa' }));
    expect(
      screen.getByRole<HTMLInputElement>('textbox', { name: 'Số tiền' }).value,
    ).toBe('50.000');

    const titleField = screen.getByRole('textbox', { name: 'Tên giao dịch' });
    await user.clear(titleField);
    await user.type(titleField, 'Cà phê sau S01');
    await user.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));

    await waitFor(() => expect(putBodies).toHaveLength(1));
    expect(putBodies[0]).toMatchObject({
      amount: '50000',
      title: 'Cà phê sau S01',
    });
  });

  it('blocks stale full-replacement PUT when S01 observes row absent (moved to yesterday or deleted) while S03 refetch is held (R9-1)', async () => {
    const row35kToday = {
      id: TX_1,
      kind: 'expense',
      amount: '35000',
      walletId: CASH_ID,
      toWalletId: null,
      categoryId: CAT_COFFEE,
      occurredAt: '2026-11-26T08:15:00+07:00',
      title: 'Cà phê hôm nay',
      note: null,
      split: null,
      source: 'manual',
    };
    const row50kYesterday = {
      ...row35kToday,
      amount: '50000',
      occurredAt: '2026-11-25T08:15:00+07:00',
    };
    let monthGetCount = 0;
    let resolveHeldRefetch!: (res: Response) => void;
    let overviewEmpty = false;
    const putBodies: Array<Record<string, unknown>> = [];

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = typeof input === 'string' ? input : input.toString();
        const method = init?.method ?? 'GET';
        if (url === '/api/workspaces') {
          return jsonResponse({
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
        if (url === `/api/workspaces/${WS_ID}/wallets`) {
          return jsonResponse({
            wallets: [
              {
                id: CASH_ID,
                type: 'cash',
                name: 'Tiền mặt',
                openingBalance: '0',
                creditLimit: null,
                balance: '0',
              },
            ],
          });
        }
        if (url === `/api/workspaces/${WS_ID}/categories`) {
          return jsonResponse({
            categories: [
              {
                id: CAT_COFFEE,
                parentId: null,
                name: 'Cà phê',
                kind: 'expense',
                icon: 'coffee',
                colorToken: 'blue',
              },
            ],
          });
        }
        if (url === `/api/workspaces/${WS_ID}/overview`) {
          return jsonResponse({
            totalAssets: '500000',
            monthIncome: '0',
            monthExpense: overviewEmpty ? '50000' : '35000',
            todayTransactions: overviewEmpty ? [] : [row35kToday],
          });
        }
        if (
          method === 'GET' &&
          url.startsWith(`/api/workspaces/${WS_ID}/transactions`)
        ) {
          monthGetCount += 1;
          if (monthGetCount === 1) {
            return jsonResponse({
              days: [
                {
                  date: '2026-11-26',
                  income: '0',
                  expense: '35000',
                  transactions: [row35kToday],
                },
              ],
            });
          }
          return new Promise<Response>((resolve) => {
            resolveHeldRefetch = resolve;
          });
        }
        if (
          method === 'PUT' &&
          url === `/api/workspaces/${WS_ID}/transactions/${TX_1}`
        ) {
          const body = JSON.parse(String(init?.body)) as Record<
            string,
            unknown
          >;
          putBodies.push(body);
          return jsonResponse(
            {
              ...row50kYesterday,
              title: (body.title as string | undefined) ?? null,
            },
            200,
          );
        }
        return jsonResponse({ code: 'NOT_FOUND', message: 'Not found' }, 404);
      }),
    );

    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const router = createAppRouter(
      createMemoryHistory({ initialEntries: ['/transactions'] }),
    );
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(<App router={router} queryClient={queryClient} />);
    await screen.findByText('Cà phê hôm nay');

    // Other tab moves TX_1 to yesterday at 50k (or deletes it), so S01 overview returns empty todayTransactions.
    overviewEmpty = true;
    await user.click(screen.getAllByRole('link', { name: 'Tổng quan' })[0]!);
    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
    await screen.findByText('Hôm nay chưa có giao dịch nào.');

    // Return to S03 while S03's month refetch is held -> cached row cannot be edited into a stale PUT.
    await user.click(screen.getAllByRole('link', { name: 'Giao dịch' })[0]!);
    await waitFor(() =>
      expect(router.state.location.pathname).toBe('/transactions'),
    );
    await waitFor(() => expect(resolveHeldRefetch).toBeDefined());

    await user.click(await screen.findByText('Cà phê hôm nay'));
    await user.click(await screen.findByRole('button', { name: 'Sửa' }));
    expect(
      await screen.findByText(
        'Giao dịch đã thay đổi từ một phiên khác. Vui lòng đóng biểu mẫu và mở lại để sửa.',
      ),
    ).toBeTruthy();

    const titleField = screen.getByRole('textbox', { name: 'Tên giao dịch' });
    await user.clear(titleField);
    await user.type(titleField, 'Đổi tên cũ');
    await user.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
    expect(putBodies).toHaveLength(0);
    await user.click(screen.getByRole('button', { name: 'Hủy' }));

    // Once S03 refetch settles with yesterday's 50k row, reopening Edit preserves 50k and yesterday's date!
    resolveHeldRefetch(
      jsonResponse({
        days: [
          {
            date: '2026-11-25',
            income: '0',
            expense: '50000',
            transactions: [row50kYesterday],
          },
        ],
      }),
    );
    await waitFor(() =>
      expect(
        screen.getByRole('heading', { name: /^Hôm qua · 25\/11/ }),
      ).toBeTruthy(),
    );
    await user.click(screen.getByRole('button', { name: 'Sửa' }));
    expect(
      screen.getByRole<HTMLInputElement>('textbox', { name: 'Số tiền' }).value,
    ).toBe('50.000');
    const refreshedTitle = screen.getByRole('textbox', {
      name: 'Tên giao dịch',
    });
    await user.clear(refreshedTitle);
    await user.type(refreshedTitle, 'Cà phê hôm qua');
    await user.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));

    await waitFor(() => expect(putBodies).toHaveLength(1));
    expect(putBodies[0]).toMatchObject({
      amount: '50000',
      occurredAt: '2026-11-25T08:15:00+07:00',
      title: 'Cà phê hôm qua',
    });
  });

  it('prevents a held PUT acknowledgment from overwriting a newer conflicting GET read after route change (R10-2)', async () => {
    const row35k = {
      id: TX_1,
      kind: 'expense',
      amount: '35000',
      walletId: CASH_ID,
      toWalletId: null,
      categoryId: CAT_COFFEE,
      occurredAt: '2026-11-26T08:15:00+07:00',
      title: 'Cà phê sáng',
      note: null,
      split: null,
      source: 'manual',
    };
    const row50k = { ...row35k, amount: '50000' };
    const row60k = { ...row35k, amount: '60000' };

    let resolveHeldPut!: (res: Response) => void;
    let monthGetCount = 0;
    let holdPostConflictOverview = false;
    const putBodies: Array<Record<string, unknown>> = [];

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = typeof input === 'string' ? input : input.toString();
        const method = init?.method ?? 'GET';
        if (url === '/api/workspaces') {
          return jsonResponse({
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
        if (url === `/api/workspaces/${WS_ID}/wallets`) {
          return jsonResponse({
            wallets: [
              {
                id: CASH_ID,
                type: 'cash',
                name: 'Tiền mặt',
                openingBalance: '0',
                creditLimit: null,
                balance: '0',
              },
            ],
          });
        }
        if (url === `/api/workspaces/${WS_ID}/categories`) {
          return jsonResponse({
            categories: [
              {
                id: CAT_COFFEE,
                parentId: null,
                name: 'Cà phê',
                kind: 'expense',
                icon: 'coffee',
                colorToken: 'blue',
              },
            ],
          });
        }
        if (url === `/api/workspaces/${WS_ID}/overview`) {
          if (holdPostConflictOverview) {
            return new Promise<Response>(() => {});
          }
          return jsonResponse({
            totalAssets: '500000',
            monthIncome: '0',
            monthExpense: '60000',
            todayTransactions: [row60k],
          });
        }
        if (
          method === 'GET' &&
          url.startsWith(`/api/workspaces/${WS_ID}/transactions`)
        ) {
          if (url.includes('from=2026-10')) {
            return jsonResponse({ days: [] });
          }
          monthGetCount += 1;
          if (monthGetCount === 1) {
            return jsonResponse({
              days: [
                {
                  date: '2026-11-26',
                  income: '0',
                  expense: '35000',
                  transactions: [row35k],
                },
              ],
            });
          }
          if (monthGetCount === 2) {
            // S03 observes 60k from another session while PUT 50k is held!
            return jsonResponse({
              days: [
                {
                  date: '2026-11-26',
                  income: '0',
                  expense: '60000',
                  transactions: [row60k],
                },
              ],
            });
          }
          // Hold subsequent refetch upon returning to S03!
          return new Promise<Response>(() => {});
        }
        if (
          method === 'PUT' &&
          url === `/api/workspaces/${WS_ID}/transactions/${TX_1}`
        ) {
          const body = JSON.parse(String(init?.body)) as Record<
            string,
            unknown
          >;
          putBodies.push(body);
          return new Promise<Response>((resolve) => {
            resolveHeldPut = resolve;
          });
        }
        return jsonResponse({ code: 'NOT_FOUND', message: 'Not found' }, 404);
      }),
    );

    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const router = createAppRouter(
      createMemoryHistory({ initialEntries: ['/transactions'] }),
    );
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(<App router={router} queryClient={queryClient} />);
    await user.click(await screen.findByText('Cà phê sáng'));
    await user.click(await screen.findByRole('button', { name: 'Sửa' }));

    const amountField = screen.getByRole('textbox', { name: 'Số tiền' });
    await user.clear(amountField);
    await user.type(amountField, '50k');
    await user.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
    await waitFor(() => expect(resolveHeldPut).toBeDefined());

    // Dismiss sheet, trigger S03 read of 60k via month switch -> back, then leave S03 before releasing PUT 50k.
    await user.click(screen.getByRole('button', { name: 'Hủy' }));
    await user.click(screen.getByRole('button', { name: 'Tháng trước' }));
    await user.click(screen.getByRole('button', { name: 'Tháng sau' }));
    await screen.findAllByText(/60\.000/);

    await user.click(screen.getAllByRole('link', { name: 'Tổng quan' })[0]!);
    await waitFor(() => expect(router.state.location.pathname).toBe('/'));

    holdPostConflictOverview = true;
    resolveHeldPut(jsonResponse(row50k, 200));
    await screen.findByText(
      'Giao dịch đã thay đổi từ nguồn khác, đang cập nhật lại',
    );

    // Return to S03 while refetch is held: cache must NOT revert to 50k and stale PUT is blocked!
    await user.click(screen.getAllByRole('link', { name: 'Giao dịch' })[0]!);
    await waitFor(() =>
      expect(router.state.location.pathname).toBe('/transactions'),
    );
    expect(screen.getAllByText(/60\.000/).length).toBeGreaterThan(0);
    expect(screen.queryByText(/50\.000/)).toBeNull();

    await user.click(screen.getByText('Cà phê sáng'));
    await user.click(await screen.findByRole('button', { name: 'Sửa' }));
    expect(
      await screen.findByText(
        'Giao dịch đã thay đổi từ một phiên khác. Vui lòng đóng biểu mẫu và mở lại để sửa.',
      ),
    ).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
    expect(putBodies).toHaveLength(1);
  });
});
