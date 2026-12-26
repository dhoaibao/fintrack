/** The header of /budget, which stands from loading to loaded (ADR-051). */
import { Button, useCopy } from '@fintrack/ui';
import { Search } from 'lucide-react';
import type { ReactNode } from 'react';
import { PlanSwitch } from '../goals/section-switch.js';
import { NARROW_QUERY, useMediaQuery } from '../lib/use-media-query.js';
import { BellButton } from '../notifications/bell.js';
import { AddTransactionButton } from '../shell/add-transaction-button.js';
import { useShell } from '../shell/shell-context.js';
import { BUDGET_COPY } from './copy.js';

export function BudgetHeader({
  phone,
  title,
  line,
  picker,
  switcher,
  action,
}: {
  phone: boolean;
  title: string;
  /** The line under the title; empty until the plan is read. */
  line: string;
  /** The month picker of a plan. */
  picker: ReactNode;
  /** The method switch of a plan. */
  switcher: ReactNode;
  /** The primary action of the setup, from 768px. */
  action: ReactNode;
}) {
  const shell = useShell();
  const copy = useCopy(BUDGET_COPY);
  const narrow = useMediaQuery(NARROW_QUERY);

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
              aria-label={copy.search}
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
        <PlanSwitch current="budget" />
        {picker}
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
        {picker}
        {switcher}
        {narrow ? <AddTransactionButton /> : null}
        {action}
      </div>
    </header>
  );
}
