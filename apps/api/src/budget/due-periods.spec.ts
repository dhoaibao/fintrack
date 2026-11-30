import { describe, expect, it } from 'vitest';
import {
  duePeriodsToClose,
  type BudgetStartDayChange,
} from './budget.service.js';

const FROM_AUGUST: BudgetStartDayChange[] = [
  { startDay: 1, effectiveFrom: '2026-08-01', bridgingEnd: null },
];

/** The start day moves to 25 after September, through a bridging period. */
const MOVED_TO_25: BudgetStartDayChange[] = [
  ...FROM_AUGUST,
  { startDay: 25, effectiveFrom: '2026-10-01', bridgingEnd: '2026-10-24' },
];

function startsOf(
  today: string,
  changes = FROM_AUGUST,
  closed: string[] = [],
): string[] {
  return duePeriodsToClose(today, changes, 1, new Set(closed)).map(
    (period) => period.start,
  );
}

describe('duePeriodsToClose', () => {
  it('leaves a period that ended yesterday for one day of grace', () => {
    const closed = ['2026-08-01', '2026-09-01', '2026-10-01'];
    expect(startsOf('2026-12-01', FROM_AUGUST, closed)).toEqual([]);
    expect(
      duePeriodsToClose('2026-12-02', FROM_AUGUST, 1, new Set(closed)),
    ).toEqual([{ start: '2026-11-01', end: '2026-11-30' }]);
  });

  it('returns every due period, oldest first', () => {
    expect(startsOf('2026-12-01')).toEqual([
      '2026-08-01',
      '2026-09-01',
      '2026-10-01',
    ]);
  });

  it('skips the periods that are already closed', () => {
    expect(startsOf('2026-12-02', FROM_AUGUST, ['2026-09-01'])).toEqual([
      '2026-08-01',
      '2026-10-01',
      '2026-11-01',
    ]);
  });

  it('closes a bridging period on its own dates, after its grace', () => {
    const closed = ['2026-08-01', '2026-09-01'];
    expect(startsOf('2026-10-25', MOVED_TO_25, closed)).toEqual([]);
    expect(
      duePeriodsToClose('2026-10-26', MOVED_TO_25, 1, new Set(closed)),
    ).toEqual([{ start: '2026-10-01', end: '2026-10-24' }]);
  });

  it('follows the new start day after it applies', () => {
    expect(startsOf('2026-12-02', MOVED_TO_25)).toEqual([
      '2026-08-01',
      '2026-09-01',
      '2026-10-01',
      '2026-10-25',
    ]);
  });

  it('ignores a start day change that does not apply yet', () => {
    expect(startsOf('2026-09-15', MOVED_TO_25)).toEqual(['2026-08-01']);
  });

  it('closes a period that ended in the previous year', () => {
    const changes = [
      { startDay: 1, effectiveFrom: '2026-12-01', bridgingEnd: null },
    ];
    expect(startsOf('2027-01-01', changes)).toEqual([]);
    expect(startsOf('2027-01-02', changes)).toEqual(['2026-12-01']);
  });

  it('has nothing before the plan began', () => {
    expect(startsOf('2026-08-15')).toEqual([]);
    expect(duePeriodsToClose('2026-12-02', [], 1, new Set())).toEqual([]);
  });
});
