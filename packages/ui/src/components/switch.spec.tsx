import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Switch } from './switch.js';

const control = () => screen.getByRole('switch');
const track = () => control().firstElementChild!;
const knob = () => track().firstElementChild!;

const show = (checked: boolean) =>
  render(
    <Switch checked={checked} onChange={vi.fn()}>
      Tự động ghi
    </Switch>,
  );

describe('Switch', () => {
  it('is a named switch that Space and Enter ask to flip', async () => {
    const onChange = vi.fn();
    render(<Switch checked={false} onChange={onChange} label="Bật" />);

    await userEvent.tab();
    expect(document.activeElement).toBe(
      screen.getByRole('switch', { name: 'Bật', checked: false }),
    );
    await userEvent.keyboard(' {Enter}');

    expect(onChange.mock.calls).toEqual([[true], [true]]);
  });

  it('cannot be flipped when disabled', async () => {
    const onChange = vi.fn();
    render(<Switch checked={false} onChange={onChange} disabled label="Bật" />);

    await userEvent.click(control());

    expect(onChange).not.toHaveBeenCalled();
  });

  it('is a 36 by 20px track in primary with a white knob when on', () => {
    show(true);

    expect(track().className.split(' ')).toEqual(
      expect.arrayContaining(['h-5', 'w-9', 'bg-primary']),
    );
    expect(knob().className.split(' ')).toEqual(
      expect.arrayContaining([
        'size-4',
        'bg-knob',
        'shadow-knob',
        'translate-x-4',
      ]),
    );
    expect(control().className.split(' ')).toEqual(
      expect.arrayContaining(['text-text-2', 'max-md:after:-inset-y-3']),
    );
  });

  it('is on the strong border color when off', () => {
    show(false);

    expect(track().className.split(' ')).toContain('bg-border-strong');
    expect(knob().className.split(' ')).not.toContain('translate-x-4');
  });
});
