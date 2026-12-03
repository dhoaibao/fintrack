import { describe, expect, it } from 'vitest';
import {
  buildSchedule,
  defaultMonthDay,
  describeSchedule,
  draftSchedule,
  effectiveStartsOn,
  newSchedule,
  scheduleChanged,
  scheduleFromRule,
  type ScheduleValues,
} from './schedule.js';

const TODAY = '2026-11-30';

function values(patch: Partial<ScheduleValues> = {}): ScheduleValues {
  return { ...newSchedule('2026-12-05'), ...patch };
}

describe('recurring schedule helpers', () => {
  it.each([
    [{}, 'FREQ=MONTHLY;BYMONTHDAY=5'],
    [{ monthDay: '-1' }, 'FREQ=MONTHLY;BYMONTHDAY=-1'],
    [{ frequency: 'DAILY' as const, interval: '3' }, 'FREQ=DAILY;INTERVAL=3'],
    [{ frequency: 'WEEKLY' as const }, 'FREQ=WEEKLY'],
    [{ frequency: 'YEARLY' as const }, 'FREQ=YEARLY'],
    [
      { endMode: 'onDate' as const, until: '2027-12-31', interval: '2' },
      'FREQ=MONTHLY;INTERVAL=2;BYMONTHDAY=5;UNTIL=20271231',
    ],
  ])('builds the stored spelling of %o', (patch, rrule) => {
    expect(buildSchedule(values(patch), TODAY)).toEqual({
      ok: true,
      rrule,
      startsOn: '2026-12-05',
    });
  });

  it.each([
    [{ interval: '0' }, { interval: 'Nhập số từ 1 đến 365.' }],
    [{ interval: '366' }, { interval: 'Nhập số từ 1 đến 365.' }],
    [{ interval: '1.5' }, { interval: 'Nhập số từ 1 đến 365.' }],
    [{ monthDay: '' }, { monthDay: 'Chọn ngày trong tháng.' }],
    [
      { startsOn: '2026-11-29' },
      { startsOn: 'Ngày bắt đầu phải từ hôm nay trở đi.' },
    ],
    [{ startsOn: '' }, { startsOn: 'Ngày bắt đầu phải từ hôm nay trở đi.' }],
    [
      { frequency: 'YEARLY' as const, startsOn: '2028-02-29' },
      { startsOn: 'Lịch hằng năm không bắt đầu được vào ngày 29/02.' },
    ],
    [{ endMode: 'onDate' as const }, { until: 'Chọn ngày kết thúc.' }],
    [
      { endMode: 'onDate' as const, until: '2026-12-04' },
      { until: 'Ngày kết thúc phải từ ngày bắt đầu trở đi.' },
    ],
  ])('names what is wrong with %o', (patch, errors) => {
    expect(buildSchedule(values(patch), TODAY)).toEqual({ ok: false, errors });
  });

  it.each([
    ['FREQ=DAILY', '2026-12-05', 'Hằng ngày'],
    ['FREQ=DAILY;INTERVAL=3', '2026-12-05', 'Mỗi 3 ngày'],
    ['FREQ=WEEKLY', '2026-11-30', 'Hằng tuần · Thứ Hai'],
    ['FREQ=WEEKLY;INTERVAL=2', '2026-12-06', 'Mỗi 2 tuần · Chủ nhật'],
    ['FREQ=MONTHLY;BYMONTHDAY=5', '2026-12-05', 'Hằng tháng · ngày 5'],
    [
      'FREQ=MONTHLY;BYMONTHDAY=-1',
      '2026-12-05',
      'Hằng tháng · ngày cuối tháng',
    ],
    [
      'FREQ=MONTHLY;INTERVAL=3;BYMONTHDAY=5',
      '2026-12-05',
      'Mỗi 3 tháng · ngày 5',
    ],
    ['FREQ=YEARLY', '2027-03-15', 'Hằng năm · 15/03'],
    [
      'FREQ=YEARLY;INTERVAL=2;UNTIL=20311231',
      '2027-03-15',
      'Mỗi 2 năm · 15/03 · đến 31/12/2031',
    ],
  ])('says %s in words', (rrule, startsOn, words) => {
    expect(describeSchedule(rrule, startsOn)).toBe(words);
  });

  it('reads a stored rule back into the same form values and rule text', () => {
    const rrule = 'FREQ=MONTHLY;INTERVAL=2;BYMONTHDAY=-1;UNTIL=20271231';
    const read = scheduleFromRule({ rrule, startsOn: '2026-12-31' });

    expect(read).toEqual({
      frequency: 'MONTHLY',
      interval: '2',
      monthDay: '-1',
      startsOn: '2026-12-31',
      endMode: 'onDate',
      until: '2027-12-31',
    });
    expect(buildSchedule(read, TODAY)).toMatchObject({ ok: true, rrule });
  });

  it('offers the start day as the monthly day only when every month has it', () => {
    expect(defaultMonthDay('2026-12-28')).toBe('28');
    expect(defaultMonthDay('2026-12-29')).toBe('');
    expect(newSchedule('2026-11-30').monthDay).toBe('');
  });

  it('counts a change of any part the schedule uses', () => {
    const stored = values();
    expect(scheduleChanged(stored, { ...stored })).toBe(false);
    expect(scheduleChanged(stored, { ...stored, until: '2027-01-01' })).toBe(
      false,
    );
    for (const patch of [
      { frequency: 'WEEKLY' as const },
      { interval: '2' },
      { monthDay: '6' },
      { startsOn: '2026-12-06' },
      { endMode: 'onDate' as const },
    ]) {
      expect(scheduleChanged(stored, { ...stored, ...patch })).toBe(true);
    }
  });

  it('moves a passed start date to today only when the pattern changes', () => {
    const stored = values({ startsOn: '2026-11-01' });

    expect(effectiveStartsOn(stored, { ...stored }, TODAY)).toBe('2026-11-01');
    expect(effectiveStartsOn(stored, { ...stored, interval: '2' }, TODAY)).toBe(
      TODAY,
    );
    expect(
      effectiveStartsOn(
        stored,
        { ...stored, interval: '2', startsOn: '2026-12-01' },
        TODAY,
      ),
    ).toBe('2026-12-01');
    expect(effectiveStartsOn(null, stored, TODAY)).toBe('2026-11-01');
  });

  it.each([
    // 2026-11-01 is a Sunday, and 2026-11-30 a Monday.
    ['a weekly rule keeps its weekday', 'WEEKLY', '2026-11-01', '2026-12-06'],
    ['a weekly rule due today stays', 'WEEKLY', '2026-11-02', '2026-11-30'],
    ['a yearly rule keeps its day', 'YEARLY', '2026-03-15', '2027-03-15'],
    ['a yearly day later this year', 'YEARLY', '2025-12-31', '2026-12-31'],
    ['a yearly day that is today', 'YEARLY', '2025-11-30', '2026-11-30'],
    ['a daily rule moves to today', 'DAILY', '2026-11-01', '2026-11-30'],
  ] as const)(
    'moves a passed start forward: %s',
    (_case, frequency, startsOn, moved) => {
      const stored = values({ frequency, startsOn });

      expect(
        effectiveStartsOn(stored, { ...stored, interval: '2' }, TODAY),
      ).toBe(moved);
    },
  );

  it('moves to today when the frequency itself changes', () => {
    const stored = values({ frequency: 'YEARLY', startsOn: '2026-03-15' });

    expect(
      effectiveStartsOn(stored, { ...stored, frequency: 'WEEKLY' }, TODAY),
    ).toBe(TODAY);
  });
});

describe('the schedule of a rule made from a transaction', () => {
  it.each([
    ['2026-12-04', '2026-12-05'],
    ['2026-12-31', '2027-01-01'],
    ['2027-02-28', '2027-03-01'],
    ['2028-02-28', '2028-02-29'],
    ['2026-11-30', '2026-12-01'],
  ])('starts the day after %s, on %s', (today, tomorrow) => {
    expect(draftSchedule(today, '4')).toEqual({
      ...newSchedule(tomorrow),
      monthDay: '4',
    });
  });

  it('leaves the day empty when the transaction names none', () => {
    expect(draftSchedule('2026-12-04', '').monthDay).toBe('');
  });
});
