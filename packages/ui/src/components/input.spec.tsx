import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { Input } from './input.js';
import { RedesignScope } from './redesign-scope.js';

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

  it('keeps its older classes outside the redesign scope', () => {
    render(<Input label="Tên ví" error="Sai" />);
    const alert = screen.getByRole('alert');

    expect(field('Tên ví').className).toBe(
      'h-12 w-full rounded-md border-2 bg-card px-4 text-legacy-body font-medium text-ink-900 caret-brand-600 outline-hidden placeholder:text-ink-500 focus:shadow-focus-ring disabled:border-0 disabled:bg-ink-100 disabled:text-ink-500 border-danger-solid focus:border-danger-solid',
    );
    expect(field('Tên ví').parentElement!.className).toBe(
      'flex flex-col gap-2',
    );
    expect(field('Tên ví').labels![0]!.className).toBe(
      'text-small font-semibold',
    );
    expect(alert.className).toBe(
      'flex items-center gap-1.5 text-small font-semibold text-danger-fg',
    );
    expect(alert.querySelector('svg')!.getAttribute('class')).toContain(
      'size-[15px] flex-none',
    );
  });
});

describe('Input in the redesign scope', () => {
  const draw = (props: { error?: string; disabled?: boolean }) =>
    render(
      <RedesignScope>
        <Input label="Tên ví" {...props} />
      </RedesignScope>,
    );

  it('is a 40px field with the halo of keyboard focus', () => {
    draw({});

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

  it('keeps the error halo and a smaller message', () => {
    draw({ error: 'Sai' });
    const drawn = field('Tên ví').className.split(' ');

    expect(drawn).toEqual(
      expect.arrayContaining([
        'border-danger',
        'shadow-halo-error',
        'focus:shadow-halo-error',
      ]),
    );
    expect(drawn).not.toContain('focus:shadow-halo-field');
    expect(screen.getByRole('alert').className.split(' ')).toEqual(
      expect.arrayContaining(['text-caption', 'text-danger']),
    );
  });

  it('dims a disabled field and its label', () => {
    draw({ disabled: true });

    expect(field('Tên ví').className.split(' ')).toContain(
      'disabled:opacity-60',
    );
    expect(field('Tên ví').labels![0]!.className.split(' ')).toContain(
      'text-text-muted',
    );
  });
});
