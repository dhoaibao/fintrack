import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { Search, TriangleAlert } from 'lucide-react';
import { describe, expect, it, vi } from 'vitest';
import { EmptyState } from './empty-state.js';

const classes = (element: Element) => element.className.split(' ');
const root = () => screen.getByRole('heading').parentElement!;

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
    expect(classes(button)).toEqual(
      expect.arrayContaining(['bg-primary', 'h-8.5']),
    );
    expect(screen.getByText('Mã lỗi: 504')).toBeDefined();
  });

  it.each([
    ['region', ['size-12', 'rounded-notice'], 'h-8.5'],
    ['screen', ['size-13', 'rounded-card'], 'h-9.5'],
  ] as const)('draws the %s size', (size, box, height) => {
    render(
      <EmptyState
        size={size}
        icon={Search}
        title="Chưa có giao dịch nào"
        description="Gõ như nhắn tin."
        action={{ label: 'Thêm giao dịch', onClick: vi.fn() }}
      />,
    );

    expect(classes(root())).toEqual(
      expect.arrayContaining(['bg-surface', 'border-border', 'shadow-card']),
    );
    expect(classes(root().firstElementChild!)).toEqual(
      expect.arrayContaining([...box, 'bg-primary-soft', 'text-primary']),
    );
    expect(classes(screen.getByRole('button'))).toContain(height);
  });
});
