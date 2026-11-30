import { parseRecurrenceRule } from '@fintrack/shared';
import { describe, expect, it } from 'vitest';
import { dayAfter, nextOccurrence } from './recurrence-dates.js';

/** The first `count` dates of a rule on or after `from`. */
function datesOf(
  text: string,
  startsOn: string,
  count: number,
  from = startsOn,
): string[] {
  const parsed = parseRecurrenceRule(text);
  if (!parsed.ok) throw new Error(parsed.message);
  const dates: string[] = [];
  let next = nextOccurrence(parsed.rule, startsOn, from);
  while (next !== null && dates.length < count) {
    dates.push(next);
    next = nextOccurrence(parsed.rule, startsOn, dayAfter(next));
  }
  return dates;
}

describe('nextOccurrence', () => {
  it('takes the last day of every month, February included', () => {
    expect(datesOf('FREQ=MONTHLY;BYMONTHDAY=-1', '2027-01-31', 5)).toEqual([
      '2027-01-31',
      '2027-02-28',
      '2027-03-31',
      '2027-04-30',
      '2027-05-31',
    ]);
    // A leap February.
    expect(datesOf('FREQ=MONTHLY;BYMONTHDAY=-1', '2028-01-10', 2)).toEqual([
      '2028-01-31',
      '2028-02-29',
    ]);
  });

  it('starts a monthly rule on its day, whatever day it starts on', () => {
    expect(datesOf('FREQ=MONTHLY;BYMONTHDAY=15', '2026-12-20', 2)).toEqual([
      '2027-01-15',
      '2027-02-15',
    ]);
    expect(
      datesOf('FREQ=MONTHLY;INTERVAL=2;BYMONTHDAY=28', '2027-01-31', 3),
    ).toEqual(['2027-03-28', '2027-05-28', '2027-07-28']);
  });

  it('keeps the weekday or the day of the year of the start date', () => {
    expect(datesOf('FREQ=WEEKLY;INTERVAL=2', '2026-12-02', 3)).toEqual([
      '2026-12-02',
      '2026-12-16',
      '2026-12-30',
    ]);
    expect(datesOf('FREQ=YEARLY', '2026-12-31', 3)).toEqual([
      '2026-12-31',
      '2027-12-31',
      '2028-12-31',
    ]);
  });

  it('looks from a later day without moving the schedule', () => {
    expect(
      datesOf('FREQ=WEEKLY;INTERVAL=2', '2026-12-02', 1, '2026-12-17'),
    ).toEqual(['2026-12-30']);
    // The day that is asked for counts.
    expect(datesOf('FREQ=DAILY', '2026-12-01', 1, '2026-12-09')).toEqual([
      '2026-12-09',
    ]);
    // Years after the start.
    expect(datesOf('FREQ=DAILY', '2026-12-01', 1, '2041-06-15')).toEqual([
      '2041-06-15',
    ]);
  });

  it('counts the UNTIL day and nothing after it', () => {
    expect(
      datesOf('FREQ=DAILY;INTERVAL=3;UNTIL=20261207', '2026-12-01', 10),
    ).toEqual(['2026-12-01', '2026-12-04', '2026-12-07']);
    expect(
      datesOf('FREQ=MONTHLY;BYMONTHDAY=15;UNTIL=20261225', '2026-12-20', 10),
    ).toEqual([]);
  });
});
