import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { Input } from './input.js';

const field = (name: string) =>
  screen.getByRole<HTMLInputElement>('textbox', { name });

describe('Input', () => {
  it('ties the label to a field with a brand caret', async () => {
    render(<Input label="Tên ví" />);

    await userEvent.type(field('Tên ví'), 'Tiền mặt');

    expect(field('Tên ví').value).toBe('Tiền mặt');
    expect(field('Tên ví').className).toContain('caret-brand-600');
    expect(field('Tên ví').getAttribute('aria-invalid')).toBeNull();
    expect(field('Tên ví').getAttribute('aria-describedby')).toBeNull();
  });

  it('marks and describes an invalid field', () => {
    render(<Input label="Tên ví" error="Tên ví không được để trống." />);
    const alert = screen.getByRole('alert');

    expect(alert.textContent).toBe('Tên ví không được để trống.');
    expect(field('Tên ví').getAttribute('aria-invalid')).toBe('true');
    expect(field('Tên ví').getAttribute('aria-describedby')).toBe(alert.id);
    expect(field('Tên ví').className.split(' ')).toEqual(
      expect.arrayContaining([
        'border-danger-solid',
        'focus:border-danger-solid',
      ]),
    );
    expect(field('Tên ví').className).not.toContain('focus:border-brand-600');
  });

  it('keeps a description passed by the caller', () => {
    render(<Input label="Tên ví" error="Sai" aria-describedby="hint" />);

    expect(field('Tên ví').getAttribute('aria-describedby')).toBe(
      `hint ${screen.getByRole('alert').id}`,
    );
  });

  it('uses the given id and can be disabled', async () => {
    render(<Input label="Tên ví" id="wallet-name" disabled />);

    await userEvent.type(field('Tên ví'), 'a');

    expect(field('Tên ví').id).toBe('wallet-name');
    expect(field('Tên ví').disabled).toBe(true);
    expect(field('Tên ví').value).toBe('');
  });
});
