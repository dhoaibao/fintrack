import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { RedesignScope } from './redesign-scope.js';
import { Switch } from './switch.js';

const control = () => screen.getByRole('switch');
const track = () => control().firstElementChild!;
const knob = () => track().firstElementChild!;

describe('Switch', () => {
  it('keeps the classes of the old screens outside the redesign', () => {
    render(<Switch checked onChange={vi.fn()} label="Bật" />);

    expect(control().className).toBe(
      'inline-flex shrink-0 cursor-pointer items-center gap-2.5 rounded-full text-body-sm font-semibold outline-hidden focus-visible:shadow-button-ring disabled:cursor-not-allowed disabled:opacity-40',
    );
    expect(track().className).toBe(
      'relative inline-block h-[26px] w-11 rounded-full bg-brand-600',
    );
    expect(knob().className).toBe(
      'absolute top-[3px] left-[3px] size-5 rounded-full bg-card shadow-legacy-knob transition-transform motion-reduce:transition-none translate-x-[18px]',
    );
  });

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
});

describe('Switch in the redesign', () => {
  const show = (checked: boolean) =>
    render(
      <RedesignScope>
        <Switch checked={checked} onChange={vi.fn()}>
          Tự động ghi
        </Switch>
      </RedesignScope>,
    );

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
