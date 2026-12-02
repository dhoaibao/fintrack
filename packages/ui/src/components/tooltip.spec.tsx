import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Button } from './button.js';
import { Tooltip, type TooltipProps } from './tooltip.js';

// jsdom has no ResizeObserver, which Radix reads to place the arrow.
beforeAll(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
});
afterAll(() => vi.unstubAllGlobals());

const trigger = () => screen.getByRole('button', { name: 'Gợi ý' });
const classes = (element: Element) => element.className.split(' ');
const box = () => screen.getByRole('tooltip');

const text = <Tooltip trigger={<Button>Gợi ý</Button>} text="Trả lãi trước" />;

const chart: TooltipProps = {
  trigger: <Button>Gợi ý</Button>,
  title: 'Tháng 11/2026',
  rows: [
    { label: 'Thu', value: '16.000.000 ₫', swatchClassName: 'bg-primary' },
    { label: 'Chi', value: '13.600.000 ₫' },
  ],
  note: <span className="text-success">Để dành 15%</span>,
};

function described() {
  const id = trigger().getAttribute('aria-describedby');
  return id
    ? document.getElementById(id)?.textContent?.replace(/\s+/g, ' ').trim()
    : undefined;
}

describe('Tooltip', () => {
  it('shows on focus and describes its trigger', async () => {
    render(text);
    expect(screen.queryByRole('tooltip')).toBeNull();
    expect(described()).toBeUndefined();

    await userEvent.tab();

    expect(document.activeElement).toBe(trigger());
    expect(trigger().getAttribute('aria-describedby')).toBe(
      screen.getByRole('tooltip').id,
    );
    expect(described()).toBe('Trả lãi trước');
  });

  it('closes on Escape, and when the focus leaves', async () => {
    render(text);
    await userEvent.tab();

    await userEvent.keyboard('{Escape}');

    expect(screen.queryByRole('tooltip')).toBeNull();
    expect(described()).toBeUndefined();
    expect(document.activeElement).toBe(trigger());

    await userEvent.tab();
    await userEvent.tab({ shift: true });
    expect(screen.getByRole('tooltip')).toBeTruthy();
    await userEvent.tab();
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it('shows on hover', async () => {
    render(text);

    await userEvent.hover(trigger());

    await screen.findByRole('tooltip', undefined, { timeout: 2000 });
    expect(described()).toBe('Trả lãi trước');
  });

  it('draws a line of text as a dark box with an arrow', async () => {
    render(text);
    await userEvent.tab();

    expect(classes(box())).toEqual(
      expect.arrayContaining([
        'bg-text',
        'text-bg',
        'text-caption',
        'font-semibold',
        'rounded-icon-sm',
      ]),
    );
    expect(box().querySelector('svg.fill-text')).not.toBeNull();
  });

  it('draws the values of a chart on the floating surface', async () => {
    render(<Tooltip {...chart} />);

    await userEvent.tab();

    expect(classes(box())).toEqual(
      expect.arrayContaining([
        'bg-surface',
        'dark:bg-surface-2',
        'rounded-notice',
        'shadow-popover',
        'text-text-2',
      ]),
    );
    expect(box().querySelector('svg')).toBeNull();
    expect(box().querySelectorAll('.size-2')).toHaveLength(1);
    expect(described()).toBe(
      'Tháng 11/2026 Thu 16.000.000 ₫ Chi 13.600.000 ₫ Để dành 15%',
    );
  });
});
