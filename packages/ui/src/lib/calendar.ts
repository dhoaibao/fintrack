// Calendar dates as the product passes them around: "YYYY-MM-DD" days,
// "YYYY-MM" months, and "HH:mm" times. The arithmetic runs on UTC dates, so
// that the zone of the device never moves a day.

import type { Language } from '@fintrack/shared';
import { UI_COPY } from './copy.js';

export type DateRange = { from: string; to: string };

const pad = (value: number) => String(value).padStart(2, '0');

function utcDay(date: string): Date {
  const [year = 0, month = 1, day = 1] = date.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

const isoDay = (date: Date) => date.toISOString().slice(0, 10);

export const monthOf = (date: string) => date.slice(0, 7);
export const yearOf = (month: string) => Number(month.slice(0, 4));
export const monthNumber = (month: string) => Number(month.slice(5, 7));
export const monthKey = (year: number, month: number) =>
  `${year}-${pad(month)}`;

export function addDays(date: string, days: number): string {
  const next = utcDay(date);
  next.setUTCDate(next.getUTCDate() + days);
  return isoDay(next);
}

export function addMonths(month: string, months: number): string {
  const total = yearOf(month) * 12 + monthNumber(month) - 1 + months;
  return monthKey(Math.floor(total / 12), (total % 12) + 1);
}

const daysIn = (month: string) =>
  new Date(Date.UTC(yearOf(month), monthNumber(month), 0)).getUTCDate();

/** The same day of another month, or its last day when it is shorter. */
export function shiftByMonths(date: string, months: number): string {
  const month = addMonths(monthOf(date), months);
  return `${month}-${pad(Math.min(Number(date.slice(8)), daysIn(month)))}`;
}

/** 0 for Monday, the first day of a week, up to 6 for Sunday. */
export const weekdayOf = (date: string) => (utcDay(date).getUTCDay() + 6) % 7;

/** The whole weeks, from Monday, that hold the days of a month. */
export function monthWeeks(month: string): string[][] {
  const first = `${month}-01`;
  const lead = weekdayOf(first);
  const weeks = Math.ceil((lead + daysIn(month)) / 7);
  const start = addDays(first, -lead);

  return Array.from({ length: weeks }, (_, week) =>
    Array.from({ length: 7 }, (_, day) => addDays(start, week * 7 + day)),
  );
}

/** dd/mm/yyyy */
export const formatDate = (date: string) =>
  `${date.slice(8)}/${date.slice(5, 7)}/${date.slice(0, 4)}`;

/** dd/mm */
export const formatDayMonth = (date: string) => formatDate(date).slice(0, 5);

/** "01/12 – 16/12/2026", with both years across a year end. */
export function formatRange({ from, to }: DateRange): string {
  const sameYear = from.slice(0, 4) === to.slice(0, 4);
  return `${sameYear ? formatDayMonth(from) : formatDate(from)} – ${formatDate(to)}`;
}

/** The title above a calendar. */
export const formatCalendarTitle = (month: string, language: Language = 'vi') =>
  UI_COPY[language].calendarTitle(monthNumber(month), yearOf(month));

/** The month as a period picker shows it. */
export const formatMonth = (month: string, language: Language = 'vi') =>
  UI_COPY[language].month(monthNumber(month), yearOf(month));

export function rangePresets(
  today: string,
  language: Language = 'vi',
): { label: string; range: DateRange }[] {
  const { presets } = UI_COPY[language];
  const thisMonth = monthOf(today);
  const lastMonth = addMonths(thisMonth, -1);

  return [
    { label: presets.thisMonth, range: { from: `${thisMonth}-01`, to: today } },
    {
      label: presets.lastMonth,
      range: {
        from: `${lastMonth}-01`,
        to: `${lastMonth}-${pad(daysIn(lastMonth))}`,
      },
    },
    {
      label: presets.sevenDays,
      range: { from: addDays(today, -6), to: today },
    },
    {
      label: presets.thirtyDays,
      range: { from: addDays(today, -29), to: today },
    },
  ];
}

export const formatTime = (hour: number, minute: number) =>
  `${pad(hour)}:${pad(minute)}`;

/** Reads "1230", "930", "12h30", "9h", or "12:30"; null when it cannot. */
export function parseTime(text: string): string | null {
  const typed = text.replace(/\s/g, '').toLowerCase();
  const match =
    /^(\d{1,2})h(\d{1,2})?$/.exec(typed) ??
    /^(\d{1,2}):(\d{2})$/.exec(typed) ??
    /^(\d{1,2})(\d{2})$/.exec(typed);
  if (!match) return null;

  const hour = Number(match[1]);
  const minute = Number(match[2] ?? 0);
  return hour < 24 && minute < 60 ? formatTime(hour, minute) : null;
}
