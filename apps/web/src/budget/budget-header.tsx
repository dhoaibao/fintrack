/** The header of /budget, which stands from loading to loaded (ADR-051). */
import { Button } from '@fintrack/ui';
import { Plus, Search } from 'lucide-react';
import type { ReactNode } from 'react';
import { BellButton } from '../notifications/bell.js';
import { SearchField } from '../shell/search-field.js';
import { useShell } from '../shell/shell-context.js';
import { useLongPress } from '../shell/use-long-press.js';
import { useTransactionModal } from '../transactions/add-transaction-context.js';
import { useIsMobileViewport } from '../transactions/transaction-detail.js';
import { BUDGET_COPY } from './copy.js';

/** Below 1024px the old screens had the add button of the shell's row. */
function AddButton() {
  const { openAddTransaction, openQuickAdd } = useTransactionModal();
  const handlers = useLongPress(
    () => openAddTransaction(),
    () => openQuickAdd(),
  );
  return (
    <Button
      title={BUDGET_COPY.addHint}
      {...handlers}
      className="touch-manipulation select-none [-webkit-touch-callout:none]"
    >
      <Plus aria-hidden="true" className="size-4" strokeWidth={2.2} />
      {BUDGET_COPY.addTransaction}
    </Button>
  );
}

export function BudgetHeader({
  phone,
  title,
  line,
  switcher,
  action,
}: {
  phone: boolean;
  title: string;
  /** The line under the title; empty until the plan is read. */
  line: string;
  /** The method switch of a plan. */
  switcher: ReactNode;
  /** The primary action of the setup, from 768px. */
  action: ReactNode;
}) {
  const shell = useShell();
  const narrow = useIsMobileViewport();

  if (phone) {
    return (
      <>
        <header className="flex items-end justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-0.5">
            <span className="min-h-4.5 text-small text-text-muted">{line}</span>
            <h1 className="text-[24px] leading-[30px] font-bold tracking-[-0.025em] text-text">
              {title}
            </h1>
          </div>
          <div className="flex flex-none gap-2">
            <Button
              variant="secondary"
              size="icon-lg"
              aria-label={BUDGET_COPY.search}
              onClick={shell.openSearch}
              className="[&_svg]:size-[17px]"
            >
              <Search aria-hidden="true" strokeWidth={2} />
            </Button>
            <BellButton
              unread={shell.unread}
              onClick={shell.openNotifications}
            />
          </div>
        </header>
        {switcher}
      </>
    );
  }

  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="flex min-w-0 flex-col gap-1">
        <h1 className="text-h1 text-text">{title}</h1>
        <p className="min-h-5 text-body text-text-muted">{line}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {switcher}
        <SearchField />
        {narrow ? <AddButton /> : null}
        {action}
      </div>
    </header>
  );
}
