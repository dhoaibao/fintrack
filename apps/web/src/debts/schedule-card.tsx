/** The payment schedule of one debt, on its page (ADR-074, S06). */
import type { Debt, DebtScheduleRow } from '@fintrack/shared';
import { AmountText, Button, Card, cn, useCopy } from '@fintrack/ui';
import {
  fullDateText,
  isOverdue,
  nextRowOf,
  PURCHASE_COPY,
  SCHEDULE_COPY,
} from './copy.js';
import type { DebtActions } from './use-debt-actions.js';

function RowState({ row, today }: { row: DebtScheduleRow; today: string }) {
  const copy = useCopy(SCHEDULE_COPY);
  if (row.left === 0n) {
    return (
      <span className="text-caption leading-[17px] font-medium text-success">
        {copy.paid}
      </span>
    );
  }
  return isOverdue(row, today) ? (
    <span className="text-caption leading-[17px] font-semibold text-danger">
      {copy.overdue}
    </span>
  ) : (
    <span className="text-caption leading-[17px] font-medium text-text-muted">
      {copy.left(row.left)}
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
  const copy = useCopy(SCHEDULE_COPY);
  const purchase = useCopy(PURCHASE_COPY);
  const next = nextRowOf(debt);
  // A paid-off debt has nothing left to schedule, except a Trả sau, which
  // takes its rows as what is owed (ADR-099).
  const editable =
    actions !== undefined && (debt.owed > 0n || debt.kind === 'pay_later');

  return (
    <Card padding="none" className="flex flex-col px-5 py-4">
      <div className="flex min-h-9 items-center justify-between gap-3">
        <h2 className="text-small leading-[19px] text-text-muted">
          {copy.title}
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
              {purchase.open}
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
              {copy.edit}
            </Button>
          ) : null}
        </div>
      </div>
      {debt.schedule.length === 0 ? (
        <p className="py-2 text-small leading-[19px] text-text-muted">
          {copy.empty}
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
              <span className="text-body font-medium text-text tabular-nums">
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
