import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { Search, TriangleAlert } from 'lucide-react';
import { describe, expect, it, vi } from 'vitest';
import { EmptyState } from './empty-state.js';

describe('EmptyState', () => {
  it('shows the message without an action or a meta line', () => {
    render(
      <EmptyState
        icon={Search}
        title="Không tìm thấy giao dịch"
        description="Thử đổi từ khóa."
      />,
    );

    expect(screen.getByRole('heading').textContent).toBe(
      'Không tìm thấy giao dịch',
    );
    expect(screen.getByText('Thử đổi từ khóa.')).toBeDefined();
    expect(screen.queryByRole('button')).toBeNull();
    expect(document.querySelectorAll('p')).toHaveLength(1);
    expect(document.querySelector('svg')!.getAttribute('aria-hidden')).toBe(
      'true',
    );
  });

  it('runs the action and shows the meta line', async () => {
    const onClick = vi.fn();
    render(
      <EmptyState
        tone="danger"
        icon={TriangleAlert}
        title="Chưa tải được"
        description="Kiểm tra kết nối."
        meta="Mã lỗi: 504"
        action={{ label: 'Thử lại', onClick, variant: 'dark' }}
      />,
    );
    const button = screen.getByRole('button', { name: 'Thử lại' });

    await userEvent.click(button);

    expect(onClick).toHaveBeenCalledOnce();
    expect(button.className.split(' ')).toEqual(
      expect.arrayContaining(['bg-ink-900', 'h-11', 'px-5', 'font-bold']),
    );
    expect(screen.getByText('Mã lỗi: 504')).toBeDefined();
  });
});
