import { createMemoryHistory } from '@tanstack/react-router';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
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

describe('S08-01 empty transactions state', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useSessionMock.mockReturnValue({
      data: { user: { id: 'u1', name: 'Minh Anh', email: 'anh@example.com' } },
      isPending: false,
      isRefetching: false,
      error: null,
    });
  });

  it('renders S08-01 copy, disabled Phase 2 controls, and triggers notice toast from + and Thêm giao dịch', async () => {
    const user = userEvent.setup();
    const router = createAppRouter(
      createMemoryHistory({ initialEntries: ['/transactions'] }),
    );
    render(<App router={router} />);

    expect(await screen.findByText('Chưa có giao dịch nào')).toBeTruthy();

    const aiPill = screen
      .getByText('Gõ thử: cf 35k momo')
      .closest('button') as HTMLButtonElement;
    expect(aiPill.disabled).toBe(true);
    expect(aiPill.textContent).toContain('Giai đoạn 2');

    const importBtn = screen
      .getByText('Nhập sao kê ngân hàng')
      .closest('button') as HTMLButtonElement;
    expect(importBtn.disabled).toBe(true);
    expect(importBtn.textContent).toContain('Giai đoạn 2');

    for (const chip of ['lương 28tr vcb', 'xăng 80k', 'điện 1tr25 hôm qua']) {
      const btn = screen.getByRole('button', {
        name: chip,
      }) as HTMLButtonElement;
      expect(btn.disabled).toBe(true);
    }

    const addButtons = screen.getAllByRole('button', {
      name: 'Thêm giao dịch',
    });
    expect(addButtons.length).toBeGreaterThanOrEqual(2);

    // Click the primary button inside EmptyTransactions and the mobile + FAB.
    await user.click(addButtons[1]!);
    expect(
      await screen.findByText('Thêm giao dịch thủ công đang được chuẩn bị'),
    ).toBeTruthy();

    await user.click(addButtons[addButtons.length - 1]!);
    expect(
      await screen.findAllByText('Thêm giao dịch thủ công đang được chuẩn bị'),
    ).toHaveLength(2);
  });
});
