import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Checkbox } from './checkbox.js';

const box = () => screen.getByRole<HTMLInputElement>('checkbox');

describe('Checkbox', () => {
  it('is named by the label around it and toggles with Space', async () => {
    const onChange = vi.fn();
    render(
      <label>
        <Checkbox onChange={onChange} /> Ăn uống
      </label>,
    );

    await userEvent.tab();
    expect(document.activeElement).toBe(
      screen.getByRole('checkbox', { name: 'Ăn uống' }),
    );
    await userEvent.keyboard(' ');

    expect(box().checked).toBe(true);
    expect(onChange).toHaveBeenCalledOnce();
  });

  it('fills with the primary when on and rings when focused', () => {
    render(<Checkbox aria-label="Ăn uống" defaultChecked />);

    expect(box().className.split(' ')).toEqual(
      expect.arrayContaining([
        'size-4.5',
        'rounded-kbd',
        'border-border-strong',
        'checked:bg-primary',
        'focus-visible:shadow-halo-button',
      ]),
    );
  });

  it('cannot be toggled when disabled', async () => {
    render(<Checkbox aria-label="Ăn uống" disabled />);

    await userEvent.click(box());

    expect(box().checked).toBe(false);
  });
});
