import { describe, expect, it } from 'vitest';
import {
  formatDateTimeInZone,
  formatDayGroupLabel,
  formatFullDateInZone,
  formatMonthChipLabel,
  formatMonthTitle,
  formatShortMonth,
  formatTimeInZone,
  getCurrentYearMonth,
  getMonthBounds,
  getTodayIsoDate,
  localDateTimeToIsoOffset,
  shiftYearMonth,
  toFormDateTimeParts,
} from './date.js';

describe('workspace timezone date helpers', () => {
  const TZ = 'Asia/Ho_Chi_Minh';

  it('computes month bounds and shifts across year boundaries', () => {
    expect(getMonthBounds('2026-11')).toEqual({
      from: '2026-11-01',
      to: '2026-11-30',
    });
    expect(getMonthBounds('2024-02')).toEqual({
      from: '2024-02-01',
      to: '2024-02-29',
    });
    expect(shiftYearMonth('2026-01', -1)).toBe('2025-12');
    expect(shiftYearMonth('2026-12', 1)).toBe('2027-01');
  });

  it('formats Hôm nay, Hôm qua, and dd/mm day labels', () => {
    expect(formatDayGroupLabel('2026-11-26', '2026-11-26')).toBe(
      'Hôm nay · 26/11',
    );
    expect(formatDayGroupLabel('2026-11-25', '2026-11-26')).toBe(
      'Hôm qua · 25/11',
    );
    expect(formatDayGroupLabel('2026-11-20', '2026-11-26')).toBe('20/11');
  });

  it('converts UTC instants to Asia/Ho_Chi_Minh labels and form parts', () => {
    // 2026-10-31T17:30:00Z is 2026-11-01 00:30 in Asia/Ho_Chi_Minh (+07:00).
    const instant = new Date('2026-10-31T17:30:00Z');
    expect(getTodayIsoDate(TZ, instant)).toBe('2026-11-01');
    expect(getCurrentYearMonth(TZ, instant)).toBe('2026-11');
    expect(formatTimeInZone(instant.toISOString(), TZ)).toBe('00:30');
    expect(formatDateTimeInZone(instant.toISOString(), TZ)).toBe(
      '01/11/2026, 00:30',
    );
    expect(toFormDateTimeParts(instant.toISOString(), TZ)).toEqual({
      date: '2026-11-01',
      time: '00:30',
    });
    expect(formatMonthTitle('2026-11')).toBe('Tháng 11, 2026');
    expect(formatShortMonth('2026-11')).toBe('T11');
    expect(formatFullDateInZone(TZ, new Date('2026-11-26T02:00:00Z'))).toBe(
      'Thứ Năm, 26/11/2026',
    );
  });

  it('converts local date and time in workspace timezone to ISO string with offset', () => {
    expect(localDateTimeToIsoOffset('2026-11-26', '19:05', TZ)).toBe(
      '2026-11-26T19:05:00+07:00',
    );
    // Verify DST timezone handling (America/New_York winter vs summer).
    expect(
      localDateTimeToIsoOffset('2026-01-15', '09:30', 'America/New_York'),
    ).toBe('2026-01-15T09:30:00-05:00');
    expect(
      localDateTimeToIsoOffset('2026-07-15', '09:30', 'America/New_York'),
    ).toBe('2026-07-15T09:30:00-04:00');
    // Nonexistent wall time during spring-forward DST gap returns null.
    expect(
      localDateTimeToIsoOffset('2026-03-08', '02:30', 'America/New_York'),
    ).toBeNull();
  });
});

describe('the date labels in English (ADR-090)', () => {
  it('names months and days in words and keeps numeric dates', () => {
    expect(formatMonthTitle('2026-12', 'en')).toBe('December 2026');
    expect(formatMonthChipLabel('2026-12', 'en')).toBe('December');
    expect(formatShortMonth('2026-08', 'en')).toBe('Aug');
    expect(formatDayGroupLabel('2026-12-11', '2026-12-11', 'en')).toBe(
      'Today · 11/12',
    );
    expect(formatDayGroupLabel('2026-12-10', '2026-12-11', 'en')).toBe(
      'Yesterday · 10/12',
    );
    expect(
      formatFullDateInZone(
        'Asia/Ho_Chi_Minh',
        new Date('2026-12-11T05:00:00Z'),
        'en',
      ),
    ).toBe('Friday, 11/12/2026');
  });

  it('stays Vietnamese without a language', () => {
    expect(formatMonthTitle('2026-12')).toBe('Tháng 12, 2026');
    expect(formatMonthChipLabel('2026-12')).toBe('Tháng 12');
    expect(formatShortMonth('2026-08')).toBe('T8');
  });
});
