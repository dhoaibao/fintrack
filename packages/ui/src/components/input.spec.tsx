import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { Input } from './input.js';

const field = (name: string) =>
  screen.getByRole<HTMLInputElement>('textbox', { name });

describe('Input', () => {
  it('ties the label to a field with a primary caret', async () => {
    render(<Input label="Tên ví" />);

    await userEvent.type(field('Tên ví'), 'Tiền mặt');

    expect(field('Tên ví').value).toBe('Tiền mặt');
    expect(field('Tên ví').className).toContain('caret-primary');
    expect(field('Tên ví').getAttribute('aria-invalid')).toBeNull();
    expect(field('Tên ví').getAttribute('aria-describedby')).toBeNull();
  });

  it('shows a suffix at its end, which describes the field', () => {
    const { rerender } = render(<Input label="Sau mỗi" suffix="tháng" />);
    const input = field('Sau mỗi');
    const described = () =>
      input
        .getAttribute('aria-describedby')!
        .split(' ')
        .map((id) => document.getElementById(id)!.textContent);

    expect(described()).toEqual(['tháng']);
    expect(input.className.split(' ')).toContain('pr-16');

    rerender(<Input label="Sau mỗi" suffix="tuần" error="Nhập số." />);
    // The same field, so that what is typed and the focus stay.
    expect(field('Sau mỗi')).toBe(input);
    expect(described()).toEqual(['tuần', 'Nhập số.']);
  });

  it('marks and describes an invalid field', () => {
    render(<Input label="Tên ví" error="Tên ví không được để trống." />);
    const alert = screen.getByRole('alert');

    expect(alert.textContent).toBe('Tên ví không được để trống.');
    expect(field('Tên ví').getAttribute('aria-invalid')).toBe('true');
    expect(field('Tên ví').getAttribute('aria-describedby')).toBe(alert.id);
    expect(field('Tên ví').className.split(' ')).toEqual(
      expect.arrayContaining([
        'border-danger',
        'shadow-halo-error',
        'focus:shadow-halo-error',
      ]),
    );
    expect(field('Tên ví').className).not.toContain('focus:shadow-halo-field');
    expect(alert.className.split(' ')).toEqual(
      expect.arrayContaining(['text-caption', 'text-danger']),
    );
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

  it('is a 40px field with the halo of keyboard focus', () => {
    render(<Input label="Tên ví" />);

    expect(field('Tên ví').className.split(' ')).toEqual(
      expect.arrayContaining([
        'h-10',
        'rounded-control',
        'border-border',
        'bg-surface',
        'text-body',
        'focus:border-primary',
        'focus:shadow-halo-field',
      ]),
    );
  });

  it('dims a disabled field and its label', () => {
    render(<Input label="Tên ví" disabled />);

    expect(field('Tên ví').className.split(' ')).toContain(
      'disabled:opacity-60',
    );
    expect(field('Tên ví').labels![0]!.className.split(' ')).toContain(
      'text-text-muted',
    );
  });
});
