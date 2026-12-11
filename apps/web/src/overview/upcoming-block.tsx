/** What comes up in the next 14 days, with a tile for each day (ADR-048). */
import type { OverviewInsights, UpcomingPayment } from '@fintrack/shared';
import { AmountText, useCopy, useLanguage } from '@fintrack/ui';
import { Link } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { DEBT_DETAIL_PATH } from '../debts/path.js';
import { RECURRING_RULES_PATH } from '../recurring/path.js';
import { BlockError, BlockSkeleton, type BlockData } from './block-parts.js';
import { OVERVIEW_COPY, upcomingLine } from './copy.js';

const ROW =
  'flex min-h-15 items-center gap-3 rounded-control outline-hidden hover:bg-surface-2 focus-visible:shadow-halo-button';

/** A debt opens itself; a recurring expense opens the rules. */
function PaymentLink({
  payment,
  children,
}: {
  payment: UpcomingPayment;
  children: ReactNode;
}) {
  return payment.type === 'debt' ? (
    <Link to={DEBT_DETAIL_PATH} params={{ debtId: payment.id }} className={ROW}>
      {children}
    </Link>
  ) : (
    <Link to={RECURRING_RULES_PATH} className={ROW}>
      {children}
    </Link>
  );
}

export function UpcomingBody({
  insights,
  today,
}: {
  insights: BlockData<OverviewInsights>;
  today: string;
}) {
  const copy = useCopy(OVERVIEW_COPY);
  const language = useLanguage();
  if (!insights.data) {
    return insights.failed ? (
      <BlockError message={copy.upcomingError} onRetry={insights.retry} />
    ) : (
      <BlockSkeleton label={copy.upcomingLoading} />
    );
  }
  const { payments, total } = insights.data.upcoming;
  if (payments.length === 0) {
    return (
      <p className="py-6 text-center text-small text-text-muted">
        {copy.upcomingEmpty}
      </p>
    );
  }
  return (
    <div className="mt-1.5 flex flex-col">
      <ul className="flex flex-col">
        {payments.map((payment) => (
          <li
            key={`${payment.type}:${payment.id}`}
            className="border-t border-border first:border-t-0"
          >
            <PaymentLink payment={payment}>
              <span
                aria-hidden="true"
                className="flex h-11 w-10.5 flex-none flex-col items-center justify-center rounded-icon bg-surface-2"
              >
                <span className="text-[15px] leading-[18px] font-bold text-text tabular-nums">
                  {payment.dueOn.slice(8)}
                </span>
                <span className="text-[11px] leading-[13px] font-semibold text-text-muted">
                  {copy.upcomingMonth(payment.dueOn.slice(0, 7))}
                </span>
              </span>
              <span className="flex min-w-0 flex-1 flex-col gap-px">
                <span className="truncate text-body font-semibold text-text">
                  {payment.name}
                </span>
                <span className="text-caption font-medium text-text-muted">
                  {upcomingLine(payment, today, language)}
                </span>
              </span>
              <AmountText
                amount={payment.amount}
                className="shrink-0 text-body leading-5 font-bold"
              />
            </PaymentLink>
          </li>
        ))}
      </ul>
      <div className="mt-1 flex items-center justify-between gap-3 border-t border-border pt-3">
        <span className="text-small text-text-muted">
          {copy.upcomingTotal(payments.length)}
        </span>
        <AmountText amount={total} className="text-body leading-5 font-bold" />
      </div>
    </div>
  );
}
