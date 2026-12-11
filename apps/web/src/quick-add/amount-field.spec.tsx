import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { AmountField } from './amount-field.js';

describe('the amount field of a quick add card', () => {
  it.each<[string, bigint]>([
    ['20', 20n],
    ['999', 999n],
  ])('reads %s, an amount below 1000 (ADR-094)', async (typed, amount) => {
    const change = vi.fn();
    render(
      <AmountField
        kind="expense"
        amount={null}
        error={null}
        onChange={change}
      />,
    );

    await userEvent.click(screen.getByRole('button', { name: 'Nhập số tiền' }));
    await userEvent.type(
      screen.getByRole('textbox', { name: 'Số tiền' }),
      typed,
    );

    expect(change).toHaveBeenLastCalledWith(amount, false);
  });
});
