import { describe, expect, it } from 'vitest';
import {
  duePeriodsToClose,
  rescheduleStartDay,
  resolveBudgetPeriod,
  type BudgetStartDayChange,
} from './budget.service.js';

/** Day 10, set up long ago. */
const ON_10: BudgetStartDayChange[] = [
  { startDay: 10, effectiveFrom: '2026-08-10', bridgingEnd: null },
];

function save(
  changes: readonly BudgetStartDayChange[],
  startDay: number,
  today = '2026-12-10',
  closedEnd: string | null = '2026-11-09',
): BudgetStartDayChange[] {
  const { deleteFrom, rows } = rescheduleStartDay({
    changes,
    fallbackStartDay: 1,
    today,
    startDay,
    closedEnd,
  });
  return [...changes.filter((row) => row.effectiveFrom < deleteFrom), ...rows];
}

function periodOn(changes: readonly BudgetStartDayChange[], date: string) {
  const { period } = resolveBudgetPeriod(date, changes, 1);
  return `${period.start}..${period.end}`;
}

/** Every day of 180 belongs to exactly one period: the next one starts after it. */
function expectTiled(changes: readonly BudgetStartDayChange[]) {
  let previous = periodOn(changes, '2026-09-01');
  for (let offset = 1; offset < 180; offset += 1) {
    const day = addDays('2026-09-01', offset);
    const current = periodOn(changes, day);
    if (current !== previous) {
      expect(current.slice(0, 10)).toBe(day);
      expect(previous.slice(-10)).toBe(addDays(day, -1));
      previous = current;
    }
  }
}

function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000)
    .toISOString()
    .slice(0, 10);
}

describe('rescheduleStartDay', () => {
  it('moves the open period back to the new day, cutting the one before', () => {
    const changed = save(ON_10, 25);

    expect(periodOn(changed, '2026-12-10')).toBe('2026-11-25..2026-12-24');
    expect(periodOn(changed, '2026-11-24')).toBe('2026-11-10..2026-11-24');
    expect(periodOn(changed, '2026-12-25')).toBe('2026-12-25..2027-01-24');
    expect(periodOn(changed, '2026-11-09')).toBe('2026-10-10..2026-11-09');
    expectTiled(changed);
    expect(
      duePeriodsToClose(
        '2026-12-10',
        changed,
        1,
        new Set(['2026-08-10', '2026-09-10', '2026-10-10']),
      ),
    ).toEqual([{ start: '2026-11-10', end: '2026-11-24' }]);
  });

  it('keeps the open start when the new period reaches into a closed one', () => {
    const changed = save(ON_10, 25, '2026-12-10', '2026-12-09');

    expect(periodOn(changed, '2026-12-10')).toBe('2026-12-10..2026-12-24');
    expect(periodOn(changed, '2026-12-09')).toBe('2026-11-10..2026-12-09');
    expect(periodOn(changed, '2026-12-25')).toBe('2026-12-25..2027-01-24');
    expectTiled(changed);

    const back = save(changed, 10, '2026-12-10', '2026-12-09');
    expect(periodOn(back, '2026-12-10')).toBe('2026-12-10..2027-01-09');
    expectTiled(back);
  });

  it('keeps the open start when a closed period ends inside the pulled-back range', () => {
    // A period cut at 30/11 was closed; day 25 would reach back to 25/11.
    const cut = [
      ...ON_10,
      { startDay: 10, effectiveFrom: '2026-11-10', bridgingEnd: '2026-11-30' },
      { startDay: 1, effectiveFrom: '2026-12-01', bridgingEnd: null },
    ];

    const changed = save(cut, 25, '2026-12-10', '2026-11-30');

    expect(periodOn(changed, '2026-12-10')).toBe('2026-12-01..2026-12-24');
    expect(periodOn(changed, '2026-11-30')).toBe('2026-11-10..2026-11-30');
    expectTiled(changed);
  });

  it('leaves the days before a later new day as an ended period', () => {
    const changed = save(ON_10, 15, '2026-12-20', '2026-12-09');

    expect(periodOn(changed, '2026-12-20')).toBe('2026-12-15..2027-01-14');
    expect(periodOn(changed, '2026-12-14')).toBe('2026-12-10..2026-12-14');
    expectTiled(changed);
  });

  it('drops a short period that falls wholly inside the new one', () => {
    const shortened = [
      ...ON_10,
      { startDay: 10, effectiveFrom: '2026-12-10', bridgingEnd: '2026-12-11' },
      { startDay: 12, effectiveFrom: '2026-12-12', bridgingEnd: null },
    ];

    const changed = save(shortened, 25, '2026-12-15');

    expect(periodOn(changed, '2026-12-11')).toBe('2026-11-25..2026-12-24');
    expect(periodOn(changed, '2026-11-24')).toBe('2026-11-10..2026-11-24');
    expectTiled(changed);
  });

  it('restores the periods on the way back while nothing in between is closed', () => {
    const back = save(save(ON_10, 25), 10);

    expect(periodOn(back, '2026-12-10')).toBe('2026-12-10..2027-01-09');
    expect(periodOn(back, '2026-12-09')).toBe('2026-11-10..2026-12-09');
    expectTiled(back);
  });

  it('keeps a period that was closed after it was cut', () => {
    const back = save(save(ON_10, 25), 10, '2026-12-10', '2026-11-24');

    expect(periodOn(back, '2026-11-24')).toBe('2026-11-10..2026-11-24');
    expect(periodOn(back, '2026-12-09')).toBe('2026-11-25..2026-12-09');
    expect(periodOn(back, '2026-12-10')).toBe('2026-12-10..2027-01-09');
    expectTiled(back);
  });

  it('treats a change in the plan’s first period as a new setup', () => {
    const setUp = [
      { startDay: 10, effectiveFrom: '2026-12-10', bridgingEnd: null },
    ];

    const moved = save(setUp, 25, '2026-12-10', null);
    expect(moved).toEqual([
      { startDay: 25, effectiveFrom: '2026-11-25', bridgingEnd: null },
    ]);

    expect(save(moved, 10, '2026-12-10', null)).toEqual(setUp);
    expect(save(setUp, 15, '2026-12-20', null)).toEqual([
      { startDay: 15, effectiveFrom: '2026-12-15', bridgingEnd: null },
    ]);
  });

  it('only drops what was scheduled when the day is the same', () => {
    const scheduled = [
      ...ON_10,
      { startDay: 25, effectiveFrom: '2027-01-10', bridgingEnd: '2027-01-24' },
    ];

    expect(save(scheduled, 10)).toEqual(ON_10);
    expect(periodOn(save(scheduled, 5), '2026-12-10')).toBe(
      '2026-12-05..2027-01-04',
    );
    expectTiled(save(scheduled, 5));
  });
});
