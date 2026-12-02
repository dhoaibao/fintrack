import { QueryClient } from '@tanstack/react-query';
import { createMemoryHistory } from '@tanstack/react-router';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../app.js';
import { createAppRouter } from '../routes.js';

const WS_ID = '11111111-1111-4111-8111-111111111111';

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

describe('S08-01 empty transactions state', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useSessionMock.mockReturnValue({
      data: { user: { id: 'u1', name: 'Minh Anh', email: 'anh@example.com' } },
      isPending: false,
      isRefetching: false,
      error: null,
    });
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = typeof input === 'string' ? input : input.toString();
        if (url === '/api/workspaces') {
          return new Response(
            JSON.stringify({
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
            }),
            { status: 200 },
          );
        }
        if (url === `/api/workspaces/${WS_ID}/wallets`) {
          return new Response(JSON.stringify({ wallets: [] }), { status: 200 });
        }
        if (url === `/api/workspaces/${WS_ID}/categories`) {
          return new Response(JSON.stringify({ categories: [] }), {
            status: 200,
          });
        }
        return new Response(JSON.stringify({ days: [] }), { status: 200 });
      }),
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('renders S08-01 copy, keeps statement import off, and opens the add form from + and Thêm giao dịch', async () => {
    const user = userEvent.setup();
    const router = createAppRouter(
      createMemoryHistory({ initialEntries: ['/transactions'] }),
    );
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    render(<App router={router} queryClient={queryClient} />);

    expect(await screen.findByText('Chưa có giao dịch nào')).toBeTruthy();

    // Statement import comes later: a line that says so, and no control.
    const importLine = screen.getByText('Nhập sao kê ngân hàng');
    expect(importLine.closest('button')).toBeNull();
    expect(importLine.textContent).toContain('Sắp có');

    const addButtons = screen.getAllByRole('button', {
      name: 'Thêm giao dịch',
    });
    expect(addButtons.length).toBeGreaterThanOrEqual(2);

    // Click the primary button inside EmptyTransactions -> opens form sheet.
    await user.click(addButtons[1]!);
    expect(
      await screen.findByRole('dialog', { name: 'Thêm giao dịch' }),
    ).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Hủy' }));

    // Click the mobile + FAB -> opens form sheet.
    await user.click(addButtons[addButtons.length - 1]!);
    expect(
      await screen.findByRole('dialog', { name: 'Thêm giao dịch' }),
    ).toBeTruthy();
  });

  it.each([
    ['Gõ thử: cf 35k momo', ''],
    ['xăng 80k', 'xăng 80k'],
  ])('opens quick add from %j', async (name, text) => {
    const user = userEvent.setup();
    const router = createAppRouter(
      createMemoryHistory({ initialEntries: ['/transactions'] }),
    );
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    render(<App router={router} queryClient={queryClient} />);

    await user.click(await screen.findByRole('button', { name }));

    const dialog = await screen.findByRole('dialog', {
      name: 'Nhập nhanh bằng AI',
    });
    const field = within(dialog).getByRole<HTMLTextAreaElement>('textbox', {
      name: 'Câu cần nhập',
    });
    expect(field.value).toBe(text);
    expect(document.activeElement).toBe(field);
  });
});
