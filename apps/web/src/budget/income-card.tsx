/** The income that a month splits, ticked one by one (ADR-105). */
import {
  formatVnd,
  monthOf,
  type BudgetIncomeLine,
  type BudgetView,
} from '@fintrack/shared';
import {
  AmountText,
  Button,
  Card,
  Checkbox,
  cn,
  useCopy,
  useLanguage,
} from '@fintrack/ui';
import { setBudgetIncome } from '../lib/api.js';
import { useActiveWorkspace, useCategoriesQuery } from '../lib/workspace.js';
import { NOTICE } from '../shell/form-overlay.js';
import { useTransactionModal } from '../transactions/add-transaction-context.js';
import { CARD_COPY, monthName, paddedDay } from './copy.js';
import { useSavedChoices } from './queries.js';

export function IncomeCard({
  workspaceId,
  view,
  month,
}: {
  workspaceId: string;
  view: BudgetView;
  /** The earlier month that `view` holds; null for the current one. */
  month: string | null;
}) {
  const copy = useCopy(CARD_COPY);
  const language = useLanguage();
  const isOwner = useActiveWorkspace().workspace?.role === 'owner';
  const categories = useCategoriesQuery(workspaceId);
  const { openAddTransaction } = useTransactionModal();
  const { waiting, choose, error } = useSavedChoices<boolean>(
    workspaceId,
    month,
  );
  const { total, provisionalFrom, transactions } = view.income;
  const name = monthName(monthOf(view.period.start), language);
  const title = copy.income(name);

  /** Without a title it is known by its category, as in the transactions. */
  const nameOf = (line: BudgetIncomeLine) =>
    line.title ??
    categories.data?.find((each) => each.id === line.categoryId)?.name ??
    copy.untitled;

  return (
    <section aria-label={title} className="flex min-w-0 flex-col">
      <Card className="flex flex-col gap-3 max-md:p-4">
        <div className="flex flex-col gap-1">
          <h2 className="text-card-title text-text">{title}</h2>
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <AmountText amount={total} size={20} className="leading-[29px]" />
            {provisionalFrom ? (
              <span className="inline-flex h-5.5 items-center rounded-badge bg-warning-soft px-2 text-caption font-semibold whitespace-nowrap text-warning">
                {copy.provisional(monthName(provisionalFrom, language))}
              </span>
            ) : null}
          </div>
          {transactions.length > 0 ? (
            <p className="text-small text-text-muted">
              {isOwner ? copy.incomeText : copy.incomeMember}
            </p>
          ) : null}
        </div>

        {error ? (
          <p role="alert" className={cn(NOTICE, 'bg-danger-soft text-danger')}>
            {error}
          </p>
        ) : null}

        {transactions.length > 0 ? (
          <ul className="flex flex-col">
            {transactions.map((line) => {
              const included = waiting.get(line.id) ?? line.included;
              return (
                <li
                  key={line.id}
                  className="border-t border-border first:border-t-0"
                >
                  <label
                    className={cn(
                      'flex min-h-12 items-center gap-3 rounded-icon-sm py-1.5',
                      isOwner && 'cursor-pointer hover:bg-surface-2',
                    )}
                  >
                    <Checkbox
                      checked={included}
                      disabled={!isOwner}
                      onChange={(event) => {
                        const next = event.target.checked;
                        choose(line.id, next, () =>
                          setBudgetIncome(workspaceId, line.id, next, month),
                        );
                      }}
                    />
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span
                        className={cn(
                          'truncate text-body',
                          included
                            ? 'font-semibold text-text'
                            : 'text-text-muted',
                        )}
                      >
                        {nameOf(line)}
                      </span>{' '}
                      <span className="text-caption font-medium text-text-muted tabular-nums">
                        {paddedDay(line.day)}
                      </span>
                    </span>{' '}
                    <span
                      className={cn(
                        'flex-none text-body whitespace-nowrap tabular-nums',
                        included
                          ? 'font-semibold text-text'
                          : 'text-text-muted',
                      )}
                    >
                      {formatVnd(line.amount)} ₫
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="flex flex-col items-start gap-2.5">
            <p className="text-small text-text-muted">{copy.noIncome(name)}</p>
            <Button
              variant="secondary"
              className="max-md:h-11"
              onClick={() => openAddTransaction()}
            >
              {copy.addTransaction}
            </Button>
          </div>
        )}
      </Card>
    </section>
  );
}
