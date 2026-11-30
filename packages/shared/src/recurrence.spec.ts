import { describe, expect, it } from 'vitest';
import {
  formatRecurrenceRule,
  parseRecurrenceRule,
  recurrenceStartProblem,
  type RecurrenceRule,
} from './recurrence.js';
import {
  createRecurringRuleInputSchema,
  updateRecurringRuleInputSchema,
} from './schemas/recurring-rule.js';

function ruleOf(text: string): RecurrenceRule {
  const parsed = parseRecurrenceRule(text);
  if (!parsed.ok) throw new Error(parsed.message);
  return parsed.rule;
}

describe('parseRecurrenceRule', () => {
  it.each<[string, Partial<RecurrenceRule>]>([
    ['FREQ=DAILY', { frequency: 'DAILY', interval: 1, monthDay: null }],
    ['FREQ=WEEKLY;INTERVAL=2', { frequency: 'WEEKLY', interval: 2 }],
    ['FREQ=MONTHLY;BYMONTHDAY=1', { monthDay: 1 }],
    ['FREQ=MONTHLY;BYMONTHDAY=28', { monthDay: 28 }],
    ['FREQ=MONTHLY;BYMONTHDAY=-1', { monthDay: -1 }],
    ['FREQ=YEARLY;INTERVAL=365', { frequency: 'YEARLY', interval: 365 }],
    ['FREQ=DAILY;UNTIL=20280229', { until: '2028-02-29' }],
  ])('reads %s', (text, expected) => {
    expect(ruleOf(text)).toMatchObject(expected);
  });

  it.each([
    '',
    'FREQ=HOURLY',
    'INTERVAL=2',
    'RRULE:FREQ=DAILY',
    'freq=daily',
    'FREQ=DAILY;',
    'FREQ=DAILY;FREQ=WEEKLY',
    'FREQ=DAILY=1',
    'FREQ=DAILY;INTERVAL=',
    'FREQ=DAILY;INTERVAL=0',
    'FREQ=DAILY;INTERVAL=02',
    'FREQ=DAILY;INTERVAL=366',
    'FREQ=WEEKLY;BYDAY=MO',
    'FREQ=YEARLY;BYMONTH=3',
    'FREQ=DAILY;COUNT=3',
    'FREQ=DAILY;DTSTART=20260101',
    'FREQ=MONTHLY',
    'FREQ=MONTHLY;BYMONTHDAY=0',
    'FREQ=MONTHLY;BYMONTHDAY=29',
    'FREQ=MONTHLY;BYMONTHDAY=30',
    'FREQ=MONTHLY;BYMONTHDAY=31',
    'FREQ=MONTHLY;BYMONTHDAY=-2',
    'FREQ=MONTHLY;BYMONTHDAY=1,15',
    'FREQ=DAILY;BYMONTHDAY=1',
    'FREQ=WEEKLY;BYMONTHDAY=1',
    'FREQ=YEARLY;BYMONTHDAY=1',
    'FREQ=DAILY;UNTIL=20260101T000000Z',
    'FREQ=DAILY;UNTIL=2026-01-01',
    'FREQ=DAILY;UNTIL=20270229',
    'FREQ=DAILY;UNTIL=20261301',
    `FREQ=DAILY;${'X'.repeat(100)}`,
  ])('refuses "%s"', (text) => {
    expect(parseRecurrenceRule(text).ok).toBe(false);
  });
});

describe('formatRecurrenceRule', () => {
  it('writes one spelling whatever the order of the parts', () => {
    expect(
      formatRecurrenceRule(
        ruleOf('UNTIL=20271231;BYMONTHDAY=-1;INTERVAL=1;FREQ=MONTHLY'),
      ),
    ).toBe('FREQ=MONTHLY;BYMONTHDAY=-1;UNTIL=20271231');
    expect(formatRecurrenceRule(ruleOf('INTERVAL=3;FREQ=WEEKLY'))).toBe(
      'FREQ=WEEKLY;INTERVAL=3',
    );
  });
});

describe('recurrenceStartProblem', () => {
  it('refuses a yearly rule that starts on 29 February', () => {
    expect(
      recurrenceStartProblem(ruleOf('FREQ=YEARLY'), '2028-02-29')?.path,
    ).toBe('startsOn');
    expect(
      recurrenceStartProblem(ruleOf('FREQ=YEARLY'), '2028-02-28'),
    ).toBeNull();
    // A monthly rule names its own day, so any start date will do.
    expect(
      recurrenceStartProblem(ruleOf('FREQ=MONTHLY;BYMONTHDAY=5'), '2028-02-29'),
    ).toBeNull();
  });

  it('takes an UNTIL on the start date, not before it', () => {
    const rule = ruleOf('FREQ=DAILY;UNTIL=20260310');

    expect(recurrenceStartProblem(rule, '2026-03-10')).toBeNull();
    expect(recurrenceStartProblem(rule, '2026-03-11')?.path).toBe('rrule');
  });
});

describe('recurring rule input schemas', () => {
  const input = {
    kind: 'expense',
    amount: '250000',
    walletId: '0b8f3a54-8d1c-4a8e-9a53-0a8c6a3a1f10',
    categoryId: '2f1d7c9a-1b2e-4d3c-8e4f-5a6b7c8d9e0f',
    rrule: 'FREQ=MONTHLY;BYMONTHDAY=5',
    startsOn: '2026-12-05',
  };

  it('names the field of a refused schedule', () => {
    const paths = (value: object) =>
      createRecurringRuleInputSchema
        .safeParse(value)
        .error?.issues.map((issue) => issue.path.join('.'));

    expect(paths(input)).toBeUndefined();
    expect(paths({ ...input, rrule: 'FREQ=MONTHLY' })).toEqual(['rrule']);
    expect(
      paths({ ...input, rrule: 'FREQ=YEARLY', startsOn: '2028-02-29' }),
    ).toEqual(['startsOn']);
    expect(paths({ ...input, kind: 'transfer' })).toEqual(['kind']);
    expect(paths({ ...input, amount: '0' })).toEqual(['amount']);
    expect(paths({ ...input, nextRunOn: '2026-12-05' })).toEqual(['']);
  });

  it('refuses an empty change, and lets null clear a note', () => {
    expect(updateRecurringRuleInputSchema.safeParse({}).success).toBe(false);
    expect(updateRecurringRuleInputSchema.parse({ note: null })).toStrictEqual({
      note: null,
    });
  });
});
