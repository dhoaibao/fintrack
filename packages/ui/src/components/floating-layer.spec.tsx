import { act, render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Button } from './button.js';
import { FloatingLayer, type FloatingLayerProps } from './floating-layer.js';

// jsdom lays nothing out, so what the popover asks of its position is read from
// the props that Radix is given.
const popoverProps = vi.hoisted(() => vi.fn());

vi.mock('@radix-ui/react-popover', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@radix-ui/react-popover')>();
  const { createElement } = await import('react');
  return {
    ...actual,
    Content: (props: Parameters<typeof actual.Content>[0]) => {
      popoverProps(props);
      return createElement(actual.Content, props);
    },
  };
});

const classes = (element: Element) => element.className.split(' ');

function Example(props: Partial<FloatingLayerProps>) {
  return (
    <FloatingLayer
      trigger={<button type="button">Mở</button>}
      title="Chọn ví"
      popoverClassName="w-70"
      {...props}
    >
      <Button>MoMo</Button>
    </FloatingLayer>
  );
}

const button = (name: string) => screen.getByRole('button', { name });
const open = () => userEvent.click(button('Mở'));
const layer = () => screen.getByRole('dialog', { name: 'Chọn ví' });

function resize(width: number) {
  act(() => {
    vi.stubGlobal('innerWidth', width);
    window.dispatchEvent(new Event('resize'));
  });
}

afterEach(() => vi.unstubAllGlobals());

describe('FloatingLayer from 768px', () => {
  it('opens a popover named by the title, on its first control', async () => {
    vi.stubGlobal('innerWidth', 768);
    render(<Example />);

    await open();

    expect(classes(layer())).toEqual(
      expect.arrayContaining([
        'rounded-notice',
        'border-border',
        'bg-surface',
        'shadow-popover',
        'dark:bg-surface-2',
        'dark:border-border-strong',
        'w-70',
      ]),
    );
    expect(document.querySelector('.bg-backdrop')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Đóng' })).toBeNull();
    expect(document.activeElement).toBe(button('MoMo'));
    expect(classes(button('MoMo'))).toContain('rounded-control');
  });

  it('keeps 8px from the edge of the window', async () => {
    vi.stubGlobal('innerWidth', 768);
    render(<Example />);

    await open();

    expect(popoverProps).toHaveBeenLastCalledWith(
      expect.objectContaining({ collisionPadding: 8, align: 'start' }),
    );
  });

  it('keeps the focus inside and shows a footer at the bottom', async () => {
    render(<Example footer={<Button>Xong</Button>} />);
    await open();

    await userEvent.tab();
    expect(document.activeElement).toBe(button('Xong'));
    await userEvent.tab();
    expect(document.activeElement).toBe(button('MoMo'));
    expect(layer().lastElementChild?.textContent).toBe('Xong');
  });

  it('closes with Escape and returns the focus', async () => {
    const onOpenChange = vi.fn();
    render(<Example onOpenChange={onOpenChange} />);
    await open();

    await userEvent.keyboard('{Escape}');

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(button('Mở'));
    expect(onOpenChange.mock.calls).toEqual([[true], [false]]);
  });

  it('leaves the open state to a caller that holds it', async () => {
    const onOpenChange = vi.fn();
    render(<Example open onOpenChange={onOpenChange} />);

    await userEvent.keyboard('{Escape}');

    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(screen.queryByRole('dialog')).not.toBeNull();
  });

  it('lets the caller place the first focus', async () => {
    render(
      <Example
        footer={<Button>Xong</Button>}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          button('Xong').focus();
        }}
      />,
    );

    await open();

    expect(document.activeElement).toBe(button('Xong'));
  });
});

describe('FloatingLayer below 768px', () => {
  it('opens a bottom sheet that closes with Escape and returns the focus', async () => {
    vi.stubGlobal('innerWidth', 767);
    render(<Example />);

    await open();

    expect(classes(layer())).toContain('rounded-t-sheet');
    expect(classes(layer())).not.toContain('w-70');
    expect(classes(button('Đóng'))).toContain('size-9');
    expect(layer().contains(document.activeElement)).toBe(true);

    await userEvent.keyboard('{Escape}');

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(button('Mở'));
  });

  it('stays open when the width crosses over', async () => {
    render(<Example />);
    await open();

    resize(390);
    expect(classes(layer())).toContain('rounded-t-sheet');

    resize(1024);
    expect(classes(layer())).toContain('rounded-notice');
  });
});
