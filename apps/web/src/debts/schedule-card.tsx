/** The payment schedule of one debt, on its page (ADR-074, S06). */
import type { Debt, DebtScheduleRow } from '@fintrack/shared';
import { AmountText, Button, Card, cn } from '@fintrack/ui';
import {
  fullDateText,
  isOverdue,
  nextRowOf,
  PURCHASE_COPY,
  SCHEDULE_COPY,
} from './copy.js';
import type { DebtActions } from './use-debt-actions.js';

function RowState({ row, today }: { row: DebtScheduleRow; today: string }) {
  if (row.left === 0n) {
    return (
      <span className="text-caption leading-[17px] font-medium text-success">
        {SCHEDULE_COPY.paid}
      </span>
    );
  }
  return isOverdue(row, today) ? (
    <span className="text-caption leading-[17px] font-semibold text-danger">
      {SCHEDULE_COPY.overdue}
    </span>
  ) : (
    <span className="text-caption leading-[17px] font-medium text-text-muted">
      {SCHEDULE_COPY.left(row.left)}
    </span>
  );
}

export function ScheduleCard({
  debt,
  today,
  actions,
}: {
  debt: Debt;
  today: string;
  /** The owner's; a member reads only. */
  actions?: DebtActions;
}) {
  const next = nextRowOf(debt);
  // A paid-off debt has nothing left to schedule.
  const editable = actions !== undefined && debt.owed > 0n;

  return (
    <Card padding="none" className="flex flex-col px-5 py-4">
      <div className="flex min-h-9 items-center justify-between gap-3">
        <h2 className="text-small leading-[19px] text-text-muted">
          {SCHEDULE_COPY.title}
        </h2>
        <div className="flex flex-wrap items-center justify-end gap-2">
          {/* A Trả sau takes purchases even once paid off (ADR-077). */}
          {actions !== undefined && debt.kind === 'pay_later' ? (
            <Button
              variant="secondary"
              size="sm"
              disabled={actions.busy}
              onClick={() => actions.buy(debt)}
              className="max-md:h-11"
            >
              {PURCHASE_COPY.open}
            </Button>
          ) : null}
          {editable ? (
            <Button
              variant="secondary"
              size="sm"
              disabled={actions.busy}
              onClick={() => actions.editSchedule(debt)}
              className="max-md:h-11"
            >
              {SCHEDULE_COPY.edit}
            </Button>
          ) : null}
        </div>
      </div>
      {debt.schedule.length === 0 ? (
        <p className="py-2 text-small leading-[19px] text-text-muted">
          {SCHEDULE_COPY.empty}
        </p>
      ) : (
        <ul className="mt-1 flex flex-col">
          {debt.schedule.map((row) => (
            <li
              key={row.dueOn}
              aria-current={row === next ? 'step' : undefined}
              className={cn(
                'flex min-h-14 items-center justify-between gap-3 border-t border-border px-3 py-2 first:border-t-0',
                row === next && 'rounded-[12px] border-t-0 bg-primary-soft',
              )}
            >
              <span
                className={cn(
                  'text-body text-text tabular-nums',
                  row === next ? 'font-semibold' : 'font-medium',
                )}
              >
                {fullDateText(row.dueOn)}
              </span>
              <span className="flex flex-col items-end">
                <AmountText
                  amount={row.amount}
                  size={15}
                  className="text-body leading-5"
                />
                <RowState row={row} today={today} />
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
