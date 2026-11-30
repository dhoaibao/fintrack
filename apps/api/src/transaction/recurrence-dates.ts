import { formatRecurrenceRule, type RecurrenceRule } from '@fintrack/shared';
import { RRuleTemporal } from 'rrule-temporal';

/** A calendar day, `YYYY-MM-DD`, as the compact form that RRULE writes. */
function compact(date: string): string {
  return date.replaceAll('-', '');
}

/**
 * The first date on or after `from` that a rule starting on `startsOn` falls
 * on, or null when it has none left.
 *
 * The dates are local days of the workspace. They are expanded in a UTC
 * calendar, with every day at midnight, so that no timezone can move one.
 */
export function nextOccurrence(
  rule: RecurrenceRule,
  startsOn: string,
  from: string,
): string | null {
  // UNTIL takes the form of DTSTART, which makes its own day count.
  const text = formatRecurrenceRule({ ...rule, until: null });
  const until =
    rule.until === null ? '' : `;UNTIL=${compact(rule.until)}T000000Z`;
  const expanded = new RRuleTemporal({
    rruleString: `DTSTART:${compact(startsOn)}T000000Z\nRRULE:${text}${until}`,
  });
  const next = expanded.next(new Date(`${from}T00:00:00Z`), true);
  return next === null ? null : next.toString().slice(0, 10);
}

/** The day after `date`, from where the date after it is looked for. */
export function dayAfter(date: string): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + 86_400_000)
    .toISOString()
    .slice(0, 10);
}
