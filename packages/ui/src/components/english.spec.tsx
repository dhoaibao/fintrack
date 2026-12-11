import { cleanup, render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import {
  formatCalendarTitle,
  formatMonth,
  rangePresets,
} from '../lib/calendar.js';
import { UNREADABLE_AMOUNT } from '../lib/copy.js';
import { LanguageProvider } from '../lib/language.js';
import { DatePicker } from './date-picker.js';
import { Dialog, DialogCloseButton } from './dialog.js';
import { FilterPopover } from './filter-popover.js';
import { MonthPicker } from './month-picker.js';
import { Select } from './select.js';
import { TimePicker } from './time-picker.js';

const english = (node: ReactNode) =>
  render(<LanguageProvider language="en">{node}</LanguageProvider>);

afterEach(cleanup);

describe('the components in English (ADR-090)', () => {
  it('names months in words and keeps Vietnamese without a language', () => {
    expect(formatCalendarTitle('2026-12', 'en')).toBe('December 2026');
    expect(formatCalendarTitle('2026-12')).toBe('Tháng 12, 2026');
    expect(formatMonth('2026-12', 'en')).toBe('Dec 2026');
    expect(formatMonth('2026-12')).toBe('Tháng 12/2026');
    expect(rangePresets('2026-12-11', 'en').map((each) => each.label)).toEqual([
      'This month',
      'Last month',
      '7 days',
      '30 days',
    ]);
    expect(UNREADABLE_AMOUNT.en).toBe('Could not read the amount. Try “35k”.');
  });

  it('writes a calendar from Monday, with days as dd/mm/yyyy', async () => {
    const user = userEvent.setup();
    english(<DatePicker label="Date" today="2026-12-11" value="2026-12-25" />);

    await user.click(screen.getByRole('button', { name: /Date/ }));

    expect(screen.getByRole('grid', { name: 'December 2026' })).toBeTruthy();
    expect(
      screen.getAllByRole('columnheader').map((head) => head.textContent),
    ).toEqual(['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su']);
    expect(screen.getByRole('button', { name: '25/12/2026' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Today' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Yesterday' })).toBeTruthy();
  });

  it('writes the month stepper and its grid', async () => {
    const user = userEvent.setup();
    english(<MonthPicker label="Month" today="2026-12-11" value="2026-12" />);

    expect(screen.getByRole('button', { name: 'Previous month' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Next month' })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: /Dec 2026/ }));

    expect(screen.getByRole('button', { name: 'Jan 2026' }).textContent).toBe(
      'Jan',
    );
    expect(screen.getByRole('button', { name: 'This month' })).toBeTruthy();
  });

  it('names the close button, the empty select, and the filter', () => {
    english(
      <>
        <Dialog open>
          <DialogCloseButton />
        </Dialog>
        <Select label="Wallet" options={[]} />
        <FilterPopover
          count={2}
          applyLabel="Apply"
          onApply={() => {}}
          onClear={() => {}}
        >
          {null}
        </FilterPopover>
      </>,
    );

    expect(screen.getByRole('button', { name: 'Close' })).toBeTruthy();
    expect(screen.getByText('Choose…')).toBeTruthy();
    expect(screen.getByText('Filter · 2')).toBeTruthy();
  });

  it('names the way out of the time picker, in either language', async () => {
    const user = userEvent.setup();
    english(<TimePicker label="Time" now="08:15" />);
    await user.click(screen.getByRole('button', { name: /time/i }));

    expect(screen.getByRole('button', { name: 'Done' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Now' })).toBeTruthy();

    cleanup();
    render(<TimePicker label="Giờ" now="08:15" />);
    await user.click(screen.getByRole('button', { name: /giờ/i }));
    expect(screen.getByRole('button', { name: 'Xong' })).toBeTruthy();
  });
});
