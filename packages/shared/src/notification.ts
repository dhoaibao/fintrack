/**
 * When something notifies, and under which key (ADR-038). Pure, with whole
 * đồng in `bigint` and dates as `YYYY-MM-DD`.
 */
import type { DebtKind } from './debt.js';
import type { BudgetBucketView, BudgetView } from './schemas/budget.js';

/** A jar alerts once its spending passes this share of its limit. */
export const JAR_ALERT_PERCENT = 85n;

/** How many days before a due date its reminder starts. */
export const DEBT_REMINDER_DAYS = 3;

/** A percent above this says nothing more, and stays a safe integer. */
const MAX_PERCENT = 99_999n;

export function isOverAlertShare(spent: bigint, limit: bigint): boolean {
  return limit > 0n && spent * 100n > limit * JAR_ALERT_PERCENT;
}

/** The used share of a limit above zero, rounded down. */
export function usedPercent(spent: bigint, limit: bigint): number {
  const percent = (spent * 100n) / limit;
  return Number(percent < MAX_PERCENT ? percent : MAX_PERCENT);
}

/**
 * The buckets of an open period that alert: top-level ones with a pace, in an
 * active plan. A jar to set aside has no pace, and a jar's envelopes alert
 * through their jar only.
 */
export function alertingBuckets(view: BudgetView): BudgetBucketView[] {
  if (view.plan?.status !== 'active' || view.closedAt !== null) return [];
  return view.buckets.filter(
    (bucket) =>
      bucket.parentId === null &&
      bucket.status !== null &&
      isOverAlertShare(bucket.spent, bucket.limit),
  );
}

/** Days from one date to another; negative when `to` is earlier. */
function daysBetween(from: string, to: string): number {
  return (Date.parse(to) - Date.parse(from)) / 86_400_000;
}

/** From a few days before the due date through the date itself. */
export function inReminderWindow(dueOn: string, today: string): boolean {
  const days = daysBetween(today, dueOn);
  return days >= 0 && days <= DEBT_REMINDER_DAYS;
}

/**
 * What a reminder asks to be paid: all that a card owes, or a loan's minimum,
 * capped at what is owed; all of it when the loan has no minimum. A debt whose
 * schedule has a next row (ADR-074) asks for what is left on that row, capped
 * at what is owed.
 */
export function amountDue(
  kind: DebtKind,
  owed: bigint,
  minPayment: bigint | null,
  scheduled: { left: bigint } | null = null,
): bigint {
  if (scheduled !== null) return scheduled.left < owed ? scheduled.left : owed;
  if (kind === 'credit_card' || minPayment === null) return owed;
  return minPayment < owed ? minPayment : owed;
}

/** One alert for each bucket and period. */
export function jarAlertKey(bucketId: string, periodStart: string): string {
  return `${bucketId}:${periodStart}`;
}

/** One reminder for each debt and due date. */
export function debtDueKey(debtId: string, dueOn: string): string {
  return `${debtId}:${dueOn}`;
}
