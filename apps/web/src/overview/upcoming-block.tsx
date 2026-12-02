/** What comes up in the next 14 days: S-Overview-Desktop:131-143. */
import type { OverviewInsights, UpcomingPayment } from '@fintrack/shared';
import { AmountText, cn } from '@fintrack/ui';
import { Link } from '@tanstack/react-router';
import { CreditCard, Repeat } from 'lucide-react';
import type { ReactNode } from 'react';
import { DEBT_DETAIL_PATH } from '../debts/path.js';
import { RECURRING_RULES_PATH } from '../recurring/path.js';
import { BlockError, BlockSkeleton, type BlockData } from './block-parts.js';
import { OVERVIEW_COPY, money, upcomingLine } from './copy.js';

const ROW =
  'flex min-h-16 items-center gap-3.5 rounded-md py-1.5 outline-hidden hover:bg-ink-50 focus-visible:shadow-button-ring';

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

export function upcomingSummary(
  upcoming: OverviewInsights['upcoming'],
): string {
  return `${upcoming.payments.length} khoản · ${money(upcoming.total)}`;
}

export function UpcomingBody({
  insights,
  today,
}: {
  insights: BlockData<OverviewInsights>;
  today: string;
}) {
  if (!insights.data) {
    return insights.failed ? (
      <BlockError
        message={OVERVIEW_COPY.upcomingError}
        onRetry={insights.retry}
        className="p-3"
      />
    ) : (
      <BlockSkeleton label={OVERVIEW_COPY.upcomingLoading} />
    );
  }
  const { payments } = insights.data.upcoming;
  if (payments.length === 0) {
    return (
      <p className="py-6 text-center text-body-sm text-ink-600">
        {OVERVIEW_COPY.upcomingEmpty}
      </p>
    );
  }
  return (
    <ul className="flex flex-col">
      {payments.map((payment) => {
        const Icon = payment.type === 'debt' ? CreditCard : Repeat;
        return (
          <li key={`${payment.type}:${payment.id}`}>
            <PaymentLink payment={payment}>
              <span
                className={cn(
                  'flex size-11 shrink-0 items-center justify-center rounded-full',
                  payment.type === 'debt'
                    ? 'bg-tint-peach-bg text-tint-peach-fg'
                    : 'bg-tint-blue-bg text-tint-blue-fg',
                )}
              >
                <Icon aria-hidden="true" className="size-5" strokeWidth={2} />
              </span>
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="truncate text-legacy-body font-semibold text-ink-900">
                  {payment.name}
                </span>
                <span className="text-small text-ink-500">
                  {upcomingLine(payment, today)}
                </span>
              </span>
              <AmountText
                amount={payment.amount}
                size={15}
                className="shrink-0 text-ink-900"
              />
            </PaymentLink>
          </li>
        );
      })}
    </ul>
  );
}
