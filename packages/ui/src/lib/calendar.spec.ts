import { describe, expect, it } from 'vitest';
import {
  addDays,
  addMonths,
  formatCalendarTitle,
  formatDate,
  formatMonth,
  formatRange,
  monthWeeks,
  parseTime,
  rangePresets,
  shiftByMonths,
  weekdayOf,
} from './calendar.js';

describe('calendar dates', () => {
  it('moves by days across month, year, and leap day', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2028-03-01', -1)).toBe('2028-02-29');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('moves by months, keeping the day where the month has it', () => {
    expect(addMonths('2026-12', 1)).toBe('2027-01');
    expect(addMonths('2027-01', -1)).toBe('2026-12');
    expect(addMonths('2026-05', -17)).toBe('2024-12');
    expect(shiftByMonths('2027-01-31', 1)).toBe('2027-02-28');
    expect(shiftByMonths('2026-12-16', -12)).toBe('2025-12-16');
  });

  it('starts every week on Monday and holds the whole month', () => {
    const december = monthWeeks('2026-12');

    expect(december).toHaveLength(5);
    expect(december[0]![0]).toBe('2026-11-30');
    expect(december[4]![6]).toBe('2027-01-03');
    expect(december.every((week) => weekdayOf(week[0]!) === 0)).toBe(true);
    // A February that fits four weeks, and a month that needs six.
    expect(monthWeeks('2027-02')).toHaveLength(4);
    expect(monthWeeks('2026-08')).toHaveLength(6);
  });

  it('writes dates, ranges, and months', () => {
    expect(formatDate('2026-12-06')).toBe('06/12/2026');
    expect(formatRange({ from: '2026-12-01', to: '2026-12-16' })).toBe(
      '01/12 – 16/12/2026',
    );
    expect(formatRange({ from: '2026-12-20', to: '2027-01-05' })).toBe(
      '20/12/2026 – 05/01/2027',
    );
    expect(formatCalendarTitle('2026-12')).toBe('Tháng 12, 2026');
    expect(formatMonth('2027-01')).toBe('Tháng 1/2027');
  });

  it('names the ranges that end today and the month before', () => {
    expect(
      rangePresets('2027-01-16').map(({ label, range }) => [
        label,
        range.from,
        range.to,
      ]),
    ).toEqual([
      ['Tháng này', '2027-01-01', '2027-01-16'],
      ['Tháng trước', '2026-12-01', '2026-12-31'],
      ['7 ngày', '2027-01-10', '2027-01-16'],
      ['30 ngày', '2026-12-18', '2027-01-16'],
    ]);
  });
});

describe('parseTime', () => {
  it.each([
    ['1230', '12:30'],
    ['12h30', '12:30'],
    ['12:30', '12:30'],
    [' 12H 30 ', '12:30'],
    ['930', '09:30'],
    ['9h', '09:00'],
    ['9h5', '09:05'],
    ['0000', '00:00'],
    ['2359', '23:59'],
  ])('reads %j as %s', (text, time) => {
    expect(parseTime(text)).toBe(time);
  });

  it.each([
    '',
    '9',
    '12',
    '25h',
    '2400',
    '1260',
    '12:3',
    '12:',
    'trưa',
    '12345',
  ])('cannot read %j', (text) => {
    expect(parseTime(text)).toBeNull();
  });
});
