import { fireEvent, render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Combobox, type ComboboxProps } from './combobox.js';

const items = [
  { value: '1', label: 'Highlands Coffee', description: 'Cà phê · hôm nay' },
  { value: '2', label: 'Highlands', description: 'Cà phê · 03/12' },
  { value: '3', label: 'Phở bò Thìn' },
];

function Example(props: Partial<ComboboxProps>) {
  const [value, setValue] = useState('');
  return (
    <Combobox
      label="Tên giao dịch"
      heading="Gợi ý từ giao dịch cũ"
      items={items}
      {...props}
      value={value}
      onValueChange={(next) => {
        setValue(next);
        props.onValueChange?.(next);
      }}
    />
  );
}

const field = () =>
  screen.getByRole<HTMLInputElement>('combobox', { name: 'Tên giao dịch' });
const options = () => screen.queryAllByRole('option');
const names = () => options().map((row) => row.textContent);
const classes = (element: Element) => element.className.split(' ');

function active() {
  const id = field().getAttribute('aria-activedescendant');
  return id ? document.getElementById(id)?.textContent : undefined;
}

afterEach(() => vi.unstubAllGlobals());

describe('Combobox', () => {
  it('is a closed field of the redesign until text is typed', async () => {
    render(<Example />);

    await userEvent.click(field());

    expect(field().getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(classes(field())).toEqual(
      expect.arrayContaining(['h-10', 'rounded-control']),
    );
  });

  it('filters the items of the caller and offers to keep the text', async () => {
    render(<Example />);

    await userEvent.type(field(), 'High');

    const list = screen.getByRole('listbox', { name: 'Tên giao dịch' });
    expect(field().getAttribute('aria-expanded')).toBe('true');
    expect(field().getAttribute('aria-controls')).toBe(list.id);
    expect(document.activeElement).toBe(field());
    expect(names()).toEqual([
      'Highlands CoffeeCà phê · hôm nay',
      'HighlandsCà phê · 03/12',
      'Dùng “High”Tên mới',
    ]);
    expect(
      screen.getByRole('group', { name: 'Gợi ý từ giao dịch cũ' }),
    ).not.toBeNull();
    expect(options()[0]!.querySelector('b')?.textContent).toBe('High');
    expect(active()).toMatch(/^Highlands Coffee/);
    expect(options()[0]!.getAttribute('aria-selected')).toBe('true');
  });

  it('matches without Vietnamese marks and marks what matched', async () => {
    render(<Example />);

    await userEvent.type(field(), 'pho bo');

    expect(options()).toHaveLength(2);
    expect(options()[0]!.querySelector('b')?.textContent).toBe('Phở bò');
  });

  it('picks the first suggestion with Enter', async () => {
    const onSelect = vi.fn();
    render(<Example onSelect={onSelect} />);

    await userEvent.type(field(), 'High{Enter}');

    expect(field().value).toBe('Highlands Coffee');
    expect(onSelect.mock.calls).toEqual([[items[0]]]);
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(document.activeElement).toBe(field());
  });

  it('moves with the arrows and keeps the text through the last row', async () => {
    const onSelect = vi.fn();
    render(<Example onSelect={onSelect} />);
    await userEvent.type(field(), 'High');

    await userEvent.keyboard('{ArrowDown}');
    expect(active()).toMatch(/^HighlandsCà/);
    await userEvent.keyboard('{ArrowDown}{ArrowDown}');
    expect(active()).toBe('Dùng “High”Tên mới');
    await userEvent.keyboard('{ArrowUp}{ArrowDown}{Enter}');

    expect(field().value).toBe('High');
    expect(onSelect).not.toHaveBeenCalled();
    expect(screen.queryByRole('listbox')).toBeNull();
  });

  it('closes with Escape and keeps the text; ArrowDown opens it again', async () => {
    render(<Example />);
    await userEvent.type(field(), 'High');

    await userEvent.keyboard('{Escape}');

    expect(screen.queryByRole('listbox')).toBeNull();
    expect(field().getAttribute('aria-expanded')).toBe('false');
    expect(field().hasAttribute('aria-activedescendant')).toBe(false);
    expect(field().value).toBe('High');
    expect(document.activeElement).toBe(field());

    await userEvent.keyboard('{ArrowDown}');
    expect(active()).toMatch(/^Highlands Coffee/);
  });

  it('takes Escape before a dialog around it', async () => {
    const onOpenChange = vi.fn();
    render(
      <DialogPrimitive.Root defaultOpen onOpenChange={onOpenChange}>
        <DialogPrimitive.Content aria-describedby={undefined}>
          <DialogPrimitive.Title>Thêm</DialogPrimitive.Title>
          <Example />
        </DialogPrimitive.Content>
      </DialogPrimitive.Root>,
    );
    await userEvent.type(field(), 'High');

    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(onOpenChange).not.toHaveBeenCalled();

    await userEvent.keyboard('{Escape}');
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('offers no new name for a text that an item already has', async () => {
    render(<Example />);

    await userEvent.type(field(), 'highlands');

    expect(names()).toEqual([
      'Highlands CoffeeCà phê · hôm nay',
      'HighlandsCà phê · 03/12',
    ]);
  });

  it('offers only to keep a text that nothing matches', async () => {
    render(<Example />);

    await userEvent.type(field(), 'xăng');

    expect(names()).toEqual(['Dùng “xăng”Tên mới']);
    expect(screen.queryByRole('group')).toBeNull();
    await userEvent.keyboard('{Enter}');
    expect(field().value).toBe('xăng');
  });

  it('leaves Enter to an input method that is composing', async () => {
    const onSelect = vi.fn();
    render(<Example onSelect={onSelect} />);
    await userEvent.type(field(), 'High');

    fireEvent.keyDown(field(), { key: 'Enter', isComposing: true });
    fireEvent.keyDown(field(), { key: 'Enter', keyCode: 229 });

    expect(onSelect).not.toHaveBeenCalled();
    expect(field().value).toBe('High');
    expect(options()).toHaveLength(3);
  });

  it('picks with a click and keeps the focus in the field', async () => {
    render(<Example />);
    await userEvent.type(field(), 'High');

    await userEvent.click(options()[1]!);

    expect(field().value).toBe('Highlands');
    expect(document.activeElement).toBe(field());
    expect(screen.queryByRole('listbox')).toBeNull();
  });

  it('stays open on a click in the field and closes when the focus leaves', async () => {
    render(
      <>
        <Example />
        <button type="button">Khác</button>
      </>,
    );
    await userEvent.type(field(), 'High');

    await userEvent.click(field());
    expect(options()).toHaveLength(3);

    await userEvent.tab();
    expect(document.activeElement?.textContent).toBe('Khác');
    expect(screen.queryByRole('listbox')).toBeNull();
  });

  it('keeps its suggestions under the field on a phone', async () => {
    vi.stubGlobal('innerWidth', 390);
    render(<Example />);

    await userEvent.type(field(), 'High');

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(options()).toHaveLength(3);
    expect(classes(options()[0]!)).toContain('min-h-13');
  });

  it('shows an error in the look of the redesign', () => {
    render(<Example error="Nhập tên giao dịch." />);

    const error = screen.getByRole('alert');
    expect(field().getAttribute('aria-describedby')).toBe(error.id);
    expect(classes(error)).toContain('text-danger');
  });
});
