import {
  formatRecurrenceRule,
  MAX_RECURRENCE_INTERVAL,
  parseRecurrenceRule,
  recurrenceStartProblem,
  type Language,
  type RecurrenceFrequency,
  type RecurrenceRule,
} from '@fintrack/shared';
import { defineCopy } from '@fintrack/ui';
import { addDaysToIsoDate } from '../lib/date.js';
import {
  FIELD_ERRORS,
  FORM_COPY,
  FREQUENCY_LABELS,
  FREQUENCY_UNITS,
} from './copy.js';

/** A schedule as the form holds it: text, so a half-typed value stays. */
export interface ScheduleValues {
  frequency: RecurrenceFrequency;
  interval: string;
  /** '' while unchosen, '1' to '28', or '-1' for the last day. */
  monthDay: string;
  startsOn: string;
  endMode: 'never' | 'onDate';
  until: string;
}

export type ScheduleErrors = Partial<
  Record<'interval' | 'monthDay' | 'startsOn' | 'until', string>
>;

export type BuiltSchedule =
  | { ok: true; rrule: string; startsOn: string }
  | { ok: false; errors: ScheduleErrors };

const SCHEDULE_COPY = defineCopy(
  {
    // Sunday first, as getUTCDay counts.
    weekdays: [
      'Chủ nhật',
      'Thứ Hai',
      'Thứ Ba',
      'Thứ Tư',
      'Thứ Năm',
      'Thứ Sáu',
      'Thứ Bảy',
    ],
    every: (interval: number, unit: string) => `Mỗi ${interval} ${unit}`,
    monthDay: (day: number) => `ngày ${day}`,
    until: (date: string) => `đến ${date}`,
  },
  {
    weekdays: [
      'Sunday',
      'Monday',
      'Tuesday',
      'Wednesday',
      'Thursday',
      'Friday',
      'Saturday',
    ],
    every: (interval: number, unit: string) => `Every ${interval} ${unit}`,
    monthDay: (day: number) => `day ${day}`,
    until: (date: string) => `until ${date}`,
  },
);

/** The weekday of a calendar date, read in UTC so no timezone moves it. */
function utcWeekday(isoDate: string): number {
  return new Date(`${isoDate}T00:00:00Z`).getUTCDay();
}

export function weekdayName(
  isoDate: string,
  language: Language = 'vi',
): string {
  return SCHEDULE_COPY[language].weekdays[utcWeekday(isoDate)] ?? '';
}

export function dayAndMonth(isoDate: string): string {
  const [, month, day] = isoDate.split('-');
  return `${day}/${month}`;
}

export function fullDate(isoDate: string): string {
  const [year, month, day] = isoDate.split('-');
  return `${day}/${month}/${year}`;
}

/** The monthly day a start date suggests; '' when not every month has it. */
export function defaultMonthDay(startsOn: string): string {
  const day = Number(startsOn.slice(8, 10));
  return day >= 1 && day <= 28 ? String(day) : '';
}

export function newSchedule(today: string): ScheduleValues {
  return {
    frequency: 'MONTHLY',
    interval: '1',
    monthDay: defaultMonthDay(today),
    startsOn: today,
    endMode: 'never',
    until: '',
  };
}

/**
 * The schedule of a rule made from a transaction: monthly on its day, from
 * tomorrow. A start today would record a transaction of today a second time.
 */
export function draftSchedule(today: string, monthDay: string): ScheduleValues {
  return { ...newSchedule(addDaysToIsoDate(today, 1)), monthDay };
}

export function scheduleFromRule(rule: {
  rrule: string;
  startsOn: string;
}): ScheduleValues {
  const parsed = parseRecurrenceRule(rule.rrule);
  // The server stores only rules it can read, so this only guards the type.
  if (!parsed.ok) return newSchedule(rule.startsOn);
  const { frequency, interval, monthDay, until } = parsed.rule;
  return {
    frequency,
    interval: String(interval),
    monthDay:
      monthDay === null ? defaultMonthDay(rule.startsOn) : String(monthDay),
    startsOn: rule.startsOn,
    endMode: until === null ? 'never' : 'onDate',
    until: until ?? '',
  };
}

/** Whether anything but the start date differs between two schedules. */
function patternChanged(from: ScheduleValues, to: ScheduleValues): boolean {
  return (
    from.frequency !== to.frequency ||
    from.interval.trim() !== to.interval.trim() ||
    (to.frequency === 'MONTHLY' && from.monthDay !== to.monthDay) ||
    from.endMode !== to.endMode ||
    (to.endMode === 'onDate' && from.until !== to.until)
  );
}

export function scheduleChanged(
  from: ScheduleValues,
  to: ScheduleValues,
): boolean {
  return from.startsOn !== to.startsOn || patternChanged(from, to);
}

/**
 * Where a passed start moves to. A weekly rule takes its weekday from the start
 * date, and a yearly one its day and month, so a rule that stays weekly or yearly
 * moves to the next date that keeps them. Anything else moves to today.
 */
function movedStart(
  from: ScheduleValues,
  to: ScheduleValues,
  today: string,
): string {
  if (from.frequency !== to.frequency) return today;
  if (to.frequency === 'WEEKLY') {
    const ahead = (utcWeekday(from.startsOn) - utcWeekday(today) + 7) % 7;
    return addDaysToIsoDate(today, ahead);
  }
  if (to.frequency === 'YEARLY') {
    // A yearly rule never starts on 29 February, so the day exists every year.
    const dayAfterYear = from.startsOn.slice(4);
    const year = Number(today.slice(0, 4));
    const thisYear = `${year}${dayAfterYear}`;
    return thisYear >= today ? thisYear : `${year + 1}${dayAfterYear}`;
  }
  return today;
}

/**
 * The start date a changed schedule is sent with. The API refuses a past one,
 * so a stored start that has passed moves forward unless the user typed another.
 */
export function effectiveStartsOn(
  initial: ScheduleValues | null,
  current: ScheduleValues,
  today: string,
): string {
  if (
    initial &&
    current.startsOn === initial.startsOn &&
    initial.startsOn < today &&
    patternChanged(initial, current)
  ) {
    return movedStart(initial, current, today);
  }
  return current.startsOn;
}

export function buildSchedule(
  values: ScheduleValues,
  today: string,
  language: Language = 'vi',
): BuiltSchedule {
  const fieldErrors = FIELD_ERRORS[language];
  const errors: ScheduleErrors = {};
  const intervalText = values.interval.trim();
  const interval = Number(intervalText);
  if (
    !/^[1-9]\d{0,2}$/.test(intervalText) ||
    interval > MAX_RECURRENCE_INTERVAL
  ) {
    errors.interval = fieldErrors.interval;
  }
  if (values.frequency === 'MONTHLY' && values.monthDay === '') {
    errors.monthDay = fieldErrors.monthDay;
  }
  if (values.startsOn === '' || values.startsOn < today) {
    errors.startsOn = fieldErrors.startsOn;
  }
  const until = values.endMode === 'onDate' ? values.until : null;
  if (until === '') errors.until = fieldErrors.untilMissing;

  const rule: RecurrenceRule = {
    frequency: values.frequency,
    interval,
    monthDay: values.frequency === 'MONTHLY' ? Number(values.monthDay) : null,
    until: until === '' ? null : until,
  };
  if (!errors.startsOn) {
    const problem = recurrenceStartProblem(rule, values.startsOn);
    if (problem?.path === 'startsOn') errors.startsOn = fieldErrors.leapDay;
    if (problem?.path === 'rrule') errors.until = fieldErrors.untilEarly;
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return {
    ok: true,
    rrule: formatRecurrenceRule(rule),
    startsOn: values.startsOn,
  };
}

/** A stored schedule in words, as ADR-035 writes them. */
export function describeSchedule(
  rrule: string,
  startsOn: string,
  language: Language = 'vi',
): string {
  const parsed = parseRecurrenceRule(rrule);
  if (!parsed.ok) return rrule;
  const { frequency, interval, monthDay, until } = parsed.rule;
  const words = SCHEDULE_COPY[language];
  const parts = [
    interval === 1
      ? FREQUENCY_LABELS[language][frequency]
      : words.every(interval, FREQUENCY_UNITS[language][frequency](interval)),
  ];
  if (frequency === 'WEEKLY') parts.push(weekdayName(startsOn, language));
  if (frequency === 'MONTHLY' && monthDay !== null) {
    parts.push(
      monthDay === -1
        ? FORM_COPY[language].monthDayLast.toLowerCase()
        : words.monthDay(monthDay),
    );
  }
  if (frequency === 'YEARLY') parts.push(dayAndMonth(startsOn));
  if (until !== null) parts.push(words.until(fullDate(until)));
  return parts.join(' · ');
}
