import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import {
  SegmentedControl,
  type SegmentedControlProps,
} from './segmented-control.js';

const classes = (element: Element) => element.className.split(' ');

const KINDS = [
  { value: 'expense', label: 'Chi' },
  { value: 'income', label: 'Thu' },
  { value: 'old', label: 'Khóa', disabled: true },
  { value: 'transfer', label: 'Chuyển ví' },
];

function show(props: Partial<SegmentedControlProps> = {}) {
  const onValueChange = vi.fn();
  render(
    <SegmentedControl
      label="Loại"
      options={KINDS}
      defaultValue="expense"
      onValueChange={onValueChange}
      {...props}
    />,
  );
  return onValueChange;
}

const radio = (name: string) => screen.getByRole('radio', { name });
const checked = () => screen.getByRole('radio', { checked: true }).textContent;

describe('SegmentedControl', () => {
  it('is a named radio group with one stop for the Tab key', async () => {
    show();

    expect(screen.getByRole('radiogroup', { name: 'Loại' })).toBeDefined();
    await userEvent.tab();

    expect(document.activeElement).toBe(radio('Chi'));
    expect(radio('Thu').tabIndex).toBe(-1);
  });

  it.each([
    ['{ArrowRight}', 'Thu'],
    ['{ArrowDown}{ArrowDown}', 'Chuyển ví'],
    ['{ArrowLeft}', 'Chuyển ví'],
    ['{End}', 'Chuyển ví'],
    ['{End}{Home}{ArrowRight}', 'Thu'],
    ['{End}{ArrowRight}', 'Chi'],
  ])('moves and checks with %s to %s', async (keys, name) => {
    show();

    await userEvent.tab();
    await userEvent.keyboard(keys);

    expect(document.activeElement).toBe(radio(name));
    expect(checked()).toBe(name);
  });

  it('reports a press once, and nothing for the chosen or a disabled one', async () => {
    const onValueChange = show();

    await userEvent.click(radio('Thu'));
    await userEvent.click(radio('Thu'));
    await userEvent.click(radio('Khóa'));

    expect(onValueChange.mock.calls).toEqual([['income']]);
  });

  it('keeps the segment that it showed when its caller lets go', () => {
    const control = (value?: string) => (
      <SegmentedControl
        label="Loại"
        options={KINDS}
        defaultValue="expense"
        value={value}
      />
    );
    const { rerender } = render(control('income'));

    rerender(control('transfer'));
    rerender(control(undefined));

    expect(checked()).toBe('Chuyển ví');
  });

  it('raises the chosen segment on the track', () => {
    show({ stretch: true, size: 'md' });

    expect(classes(screen.getByRole('radiogroup'))).toEqual(
      expect.arrayContaining(['bg-surface-2', 'rounded-control', 'w-full']),
    );
    expect(classes(radio('Chi'))).toEqual(
      expect.arrayContaining([
        'h-8',
        'flex-1',
        'rounded-segment',
        'bg-surface',
        'shadow-segment',
      ]),
    );
    expect(classes(radio('Thu'))).toContain('text-text-muted');
  });
});
