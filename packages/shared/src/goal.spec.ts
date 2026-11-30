import { describe, expect, it } from 'vitest';
import {
  addMonths,
  emergencyAverage,
  emergencyTarget,
  followingContributionOn,
  goalPercent,
  goalStatus,
  monthsBetween,
  neededPerMonth,
  nextContributionOn,
  projectedMonth,
  runwayTenths,
} from './goal.js';

describe('the emergency fund (phase AC-5)', () => {
  it('averages 3 periods and counts the runway in tenths, rounded down', () => {
    const average = emergencyAverage([14_000_000n, 15_000_000n, 14_500_000n]);

    expect(average).toBe(14_500_000n);
    expect(emergencyTarget(average!, 6)).toBe(87_000_000n);
    // 52 / 14.5 is 3.586: never shown as 3.6.
    expect(runwayTenths(52_000_000n, average!)).toBe(35);
  });

  it.each([
    ['one period', [9_000_000n], 9_000_000n],
    ['two periods', [9_000_000n, 10_000_001n], 9_500_000n],
    ['an empty period among them', [9_000_000n, 0n, 0n], 3_000_000n],
  ])('averages %s in whole đồng', (_case, periods, average) => {
    expect(emergencyAverage(periods)).toBe(average);
  });

  it.each([
    ['no period', []],
    ['no spending', [0n, 0n, 0n]],
    ['less than a đồng each', [1n, 0n, 0n]],
  ])('has no average with %s', (_case, periods) => {
    expect(emergencyAverage(periods)).toBeNull();
  });

  it('stops the runway at 100 years', () => {
    expect(runwayTenths(999_999_999_999_999n, 1n)).toBe(12_000);
    expect(runwayTenths(1_200n, 1n)).toBe(12_000);
    expect(runwayTenths(1_199n, 1n)).toBe(11_990);
  });

  it.each([
    [0n, 0],
    [-5_000_000n, 0],
    [14_499_999n, 9],
    [14_500_000n, 10],
    [87_000_000n, 60],
  ])('covers %s in %i tenths of a month', (saved, tenths) => {
    expect(runwayTenths(saved, 14_500_000n)).toBe(tenths);
  });
});

describe('a deadline goal', () => {
  const TODAY = '2026-11-20';

  it('follows the example of the plan', () => {
    const needed = neededPerMonth(8_500_000n, 15_000_000n, '2027-01', TODAY);
    const projected = projectedMonth(
      8_500_000n,
      15_000_000n,
      1_500_000n,
      '2026-12-05',
    );

    expect(needed).toBe(3_250_000n);
    expect(goalStatus(8_500_000n, 15_000_000n, needed, 1_500_000n)).toBe(
      'behind',
    );
    expect(projected).toBe('2027-04');
    expect(monthsBetween('2027-01', projected!)).toBe(3);
    expect(goalPercent(8_500_000n, 15_000_000n)).toBe(56);
  });

  it.each([
    ['rounds up', '2027-02', 3_333_334n],
    ['asks for all in the deadline month', '2026-11', 10_000_000n],
    ['asks for all after the deadline', '2026-09', 10_000_000n],
    ['asks for all with one month left', '2026-12', 10_000_000n],
  ])('%s', (_case, deadline, needed) => {
    expect(neededPerMonth(0n, 10_000_000n, deadline, TODAY)).toBe(needed);
  });

  it('needs nothing once reached', () => {
    expect(neededPerMonth(11n, 10n, '2027-01', TODAY)).toBe(0n);
    expect(goalStatus(10n, 10n, 0n, null)).toBe('reached');
    expect(projectedMonth(10n, 10n, 5n, '2026-12-05')).toBeNull();
    expect(goalPercent(11n, 10n)).toBe(100);
  });

  it('is on time only with enough auto-contribution', () => {
    expect(goalStatus(0n, 10n, 5n, 5n)).toBe('on_track');
    expect(goalStatus(0n, 10n, 5n, 4n)).toBe('behind');
    expect(goalStatus(0n, 10n, 5n, null)).toBe('behind');
  });

  it('projects nothing without auto-contribution or too far away', () => {
    expect(projectedMonth(0n, 10n, null, null)).toBeNull();
    expect(projectedMonth(0n, 999_999_999_999n, 1n, '2026-12-05')).toBeNull();
  });

  it('never shows a negative part of the target', () => {
    expect(goalPercent(-1n, 10n)).toBe(0);
  });
});

describe('the dates of auto-contribution', () => {
  it.each([
    ['today', 20, '2026-11-20', null, '2026-11-20'],
    ['later this month', 25, '2026-11-20', null, '2026-11-25'],
    ['next month once passed', 5, '2026-11-20', null, '2026-12-05'],
    ['across the year', 5, '2026-12-20', null, '2027-01-05'],
    [
      'after the month that has one',
      25,
      '2026-11-20',
      '2026-11-05',
      '2026-12-25',
    ],
    [
      'after a contribution dated ahead',
      25,
      '2026-11-20',
      '2027-01-05',
      '2027-02-25',
    ],
  ])('starts %s', (_case, day, today, lastDueOn, next) => {
    expect(nextContributionOn(day, today, lastDueOn)).toBe(next);
  });

  it('moves to the same day of the next month, February included', () => {
    expect(followingContributionOn('2027-01-28')).toBe('2027-02-28');
    expect(followingContributionOn('2026-12-01')).toBe('2027-01-01');
    expect(addMonths('2026-11', 14)).toBe('2028-01');
  });
});
