/**
 * The part of RRULE (RFC 5545) that a recurring rule may use (ADR-033). This
 * reads and writes the text only; expanding it into dates is the API's job.
 */

export const recurrenceFrequencies = [
  'DAILY',
  'WEEKLY',
  'MONTHLY',
  'YEARLY',
] as const;
export type RecurrenceFrequency = (typeof recurrenceFrequencies)[number];

export const MAX_RECURRENCE_INTERVAL = 365;
export const MAX_RECURRENCE_TEXT_LENGTH = 100;

export interface RecurrenceRule {
  frequency: RecurrenceFrequency;
  interval: number;
  /** The day of a monthly rule, 1 to 28 or -1 for the last; else null. */
  monthDay: number | null;
  /** The last day the rule may fall on, as `YYYY-MM-DD`, or null. */
  until: string | null;
}

export type RecurrenceParse =
  { ok: true; rule: RecurrenceRule } | { ok: false; message: string };

const SUPPORTED_PARTS = new Set(['FREQ', 'INTERVAL', 'BYMONTHDAY', 'UNTIL']);

function refused(message: string): RecurrenceParse {
  return { ok: false, message };
}

/** `YYYYMMDD` as `YYYY-MM-DD`, or null when there is no such day. */
function untilDate(value: string): string | null {
  const match = /^(\d{4})(\d{2})(\d{2})$/.exec(value);
  if (!match) return null;
  const date = `${match[1]}-${match[2]}-${match[3]}`;
  const time = Date.parse(`${date}T00:00:00Z`);
  return !Number.isNaN(time) &&
    new Date(time).toISOString().slice(0, 10) === date
    ? date
    : null;
}

export function parseRecurrenceRule(text: string): RecurrenceParse {
  if (text.length > MAX_RECURRENCE_TEXT_LENGTH) {
    return refused('The rule is too long');
  }
  const parts = new Map<string, string>();
  for (const part of text.split(';')) {
    const [name = '', value, ...rest] = part.split('=');
    if (!SUPPORTED_PARTS.has(name) || !value || rest.length > 0) {
      return refused(
        'Only FREQ, INTERVAL, BYMONTHDAY and UNTIL are supported, as NAME=VALUE',
      );
    }
    if (parts.has(name)) return refused(`${name} appears twice`);
    parts.set(name, value);
  }

  const frequency = recurrenceFrequencies.find(
    (item) => item === parts.get('FREQ'),
  );
  if (!frequency) {
    return refused('FREQ must be DAILY, WEEKLY, MONTHLY or YEARLY');
  }

  const intervalText = parts.get('INTERVAL') ?? '1';
  const interval = Number(intervalText);
  if (
    !/^[1-9]\d{0,2}$/.test(intervalText) ||
    interval > MAX_RECURRENCE_INTERVAL
  ) {
    return refused(`INTERVAL must be 1 to ${MAX_RECURRENCE_INTERVAL}`);
  }

  // A monthly rule names its day, so that no month is ever skipped: a day taken
  // from the start date would skip the months that lack it.
  const dayText = parts.get('BYMONTHDAY');
  if (frequency !== 'MONTHLY') {
    if (dayText !== undefined) {
      return refused('BYMONTHDAY is only for a monthly rule');
    }
  } else if (
    dayText === undefined ||
    !/^(-1|[1-9]|1\d|2[0-8])$/.test(dayText)
  ) {
    return refused('A monthly rule needs BYMONTHDAY of 1 to 28, or -1');
  }

  const untilText = parts.get('UNTIL');
  const until = untilText === undefined ? null : untilDate(untilText);
  if (untilText !== undefined && until === null) {
    return refused('UNTIL must be a date written as YYYYMMDD');
  }

  return {
    ok: true,
    rule: {
      frequency,
      interval,
      monthDay: dayText === undefined ? null : Number(dayText),
      until,
    },
  };
}

/** The one spelling a rule is stored and sent in. */
export function formatRecurrenceRule(rule: RecurrenceRule): string {
  return [
    `FREQ=${rule.frequency}`,
    ...(rule.interval === 1 ? [] : [`INTERVAL=${rule.interval}`]),
    ...(rule.monthDay === null ? [] : [`BYMONTHDAY=${rule.monthDay}`]),
    ...(rule.until === null ? [] : [`UNTIL=${rule.until.replaceAll('-', '')}`]),
  ].join(';');
}

/** What is wrong with running `rule` from `startsOn`, or null. */
export function recurrenceStartProblem(
  rule: RecurrenceRule,
  startsOn: string,
): { path: 'startsOn' | 'rrule'; message: string } | null {
  if (rule.frequency === 'YEARLY' && startsOn.endsWith('-02-29')) {
    return {
      path: 'startsOn',
      message: 'A yearly rule cannot start on 29 February',
    };
  }
  if (rule.until !== null && rule.until < startsOn) {
    return { path: 'rrule', message: 'UNTIL is before the start date' };
  }
  return null;
}
