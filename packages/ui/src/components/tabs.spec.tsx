import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Tabs, TabsContent, TabsList, TabsTrigger } from './tabs.js';

const classes = (element: Element) => element.className.split(' ');

function Example({
  tone,
  onValueChange,
}: {
  tone?: 'default' | 'card';
  onValueChange?: (value: string) => void;
}) {
  return (
    <Tabs defaultValue="overview" onValueChange={onValueChange}>
      <TabsList tone={tone} aria-label="Điều hướng">
        <TabsTrigger value="overview">Tổng quan</TabsTrigger>
        <TabsTrigger value="transactions">Giao dịch</TabsTrigger>
        <TabsTrigger value="budget">Ngân sách</TabsTrigger>
      </TabsList>
      <TabsContent value="overview">Nội dung tổng quan</TabsContent>
      <TabsContent value="transactions">Nội dung giao dịch</TabsContent>
      <TabsContent value="budget">Nội dung ngân sách</TabsContent>
    </Tabs>
  );
}

const tab = (name: string) => screen.getByRole('tab', { name });
const selected = (name: string) => tab(name).getAttribute('aria-selected');

describe('Tabs', () => {
  it('wires the tab list, the tabs and the open panel', () => {
    render(<Example />);
    const panel = screen.getByRole('tabpanel');

    expect(screen.getByRole('tablist', { name: 'Điều hướng' })).toBeDefined();
    expect(screen.getAllByRole('tab')).toHaveLength(3);
    expect(selected('Tổng quan')).toBe('true');
    expect(selected('Giao dịch')).toBe('false');
    expect(panel.textContent).toBe('Nội dung tổng quan');
    expect(tab('Tổng quan').getAttribute('aria-controls')).toBe(panel.id);
    expect(panel.getAttribute('aria-labelledby')).toBe(tab('Tổng quan').id);
  });

  it('opens the panel of a clicked tab', async () => {
    const onValueChange = vi.fn();
    render(<Example onValueChange={onValueChange} />);

    await userEvent.click(tab('Giao dịch'));

    expect(onValueChange).toHaveBeenCalledExactlyOnceWith('transactions');
    expect(selected('Giao dịch')).toBe('true');
    expect(selected('Tổng quan')).toBe('false');
    expect(screen.getByRole('tabpanel').textContent).toBe('Nội dung giao dịch');
  });

  it('moves and selects with the arrow keys, wrapping at the ends', async () => {
    render(<Example />);

    await userEvent.tab();
    expect(document.activeElement).toBe(tab('Tổng quan'));

    await userEvent.keyboard('{ArrowRight}');
    expect(document.activeElement).toBe(tab('Giao dịch'));
    expect(screen.getByRole('tabpanel').textContent).toBe('Nội dung giao dịch');

    await userEvent.keyboard('{ArrowLeft}{ArrowLeft}');
    expect(selected('Ngân sách')).toBe('true');
    expect(screen.getByRole('tabpanel').textContent).toBe('Nội dung ngân sách');
  });

  it('styles the selected tab as a dark pill', () => {
    render(<Example />);

    expect(tab('Tổng quan').getAttribute('data-state')).toBe('active');
    expect(classes(tab('Tổng quan'))).toEqual(
      expect.arrayContaining([
        'h-10',
        'px-4.5',
        'rounded-full',
        'text-ink-600',
        'data-[state=active]:bg-ink-900',
        'data-[state=active]:text-card',
      ]),
    );
  });

  it.each([
    [undefined, 'bg-ink-bg'],
    ['card', 'bg-card'],
  ] as const)('fills the %s track with %s', (tone, fill) => {
    render(<Example tone={tone} />);

    expect(classes(screen.getByRole('tablist'))).toContain(fill);
  });
});
