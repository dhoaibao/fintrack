import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { Search, TriangleAlert } from 'lucide-react';
import { describe, expect, it, vi } from 'vitest';
import { EmptyState, type EmptyStateProps } from './empty-state.js';
import { RedesignScope } from './redesign-scope.js';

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

describe('EmptyState looks', () => {
  const state = (props: Partial<EmptyStateProps> = {}) => (
    <EmptyState
      icon={Search}
      title="Chưa có giao dịch nào"
      description="Gõ như nhắn tin."
      action={{ label: 'Thêm giao dịch', onClick: vi.fn() }}
      {...props}
    />
  );
  const classes = (element: Element) => element.className.split(' ');
  const root = () => screen.getByRole('heading').parentElement!;

  it('keeps the old classes outside the redesign', () => {
    render(state());

    expect(root().className).toBe(
      'flex min-h-[340px] flex-col items-center justify-center gap-3.5 rounded-xl bg-card px-6 py-8 text-center',
    );
  });

  it.each([
    ['region', ['size-12', 'rounded-notice'], 'h-8.5'],
    ['screen', ['size-13', 'rounded-card'], 'h-9.5'],
  ] as const)('draws the %s size in the redesign', (size, box, height) => {
    render(<RedesignScope>{state({ size })}</RedesignScope>);

    expect(classes(root())).toEqual(
      expect.arrayContaining(['bg-surface', 'border-border', 'shadow-card']),
    );
    expect(classes(root().firstElementChild!)).toEqual(
      expect.arrayContaining([...box, 'bg-primary-soft', 'text-primary']),
    );
    expect(classes(screen.getByRole('button'))).toContain(height);
  });
});
