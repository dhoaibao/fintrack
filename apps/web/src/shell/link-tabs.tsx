/**
 * Links between sibling screens in the look of a pill switch: the plan switch
 * of a phone and the tabs of the transactions (ADR-084).
 */
import { cn, useCopy } from '@fintrack/ui';
import { Link } from '@tanstack/react-router';
import type { DEBTS_PATH } from '../debts/path.js';
import type { GOALS_PATH } from '../goals/path.js';
import { RECURRING_RULES_PATH } from '../recurring/path.js';
import { SHELL_COPY } from './copy.js';

export interface LinkTab {
  key: string;
  to:
    | '/budget'
    | typeof GOALS_PATH
    | typeof DEBTS_PATH
    | '/transactions'
    | typeof RECURRING_RULES_PATH;
  label: string;
}

export function LinkTabs({
  label,
  items,
  current,
  className,
}: {
  label: string;
  items: readonly LinkTab[];
  current: string;
  className?: string;
}) {
  return (
    <nav aria-label={label} className={cn('flex', className)}>
      <div className="inline-flex gap-1 rounded-full border border-border bg-surface p-1">
        {items.map((item) => (
          <Link
            key={item.key}
            to={item.to}
            search={{}}
            // The tab says what is current: /transactions is a prefix of its
            // rules.
            activeOptions={{ exact: true }}
            aria-current={item.key === current ? 'page' : undefined}
            className={cn(
              // 34px, and 44px to touch.
              'relative inline-flex h-8.5 items-center rounded-full px-3.5 text-small font-semibold whitespace-nowrap outline-hidden focus-visible:shadow-halo-button after:absolute after:inset-x-0 after:-inset-y-1.25',
              item.key === current
                ? 'bg-primary-soft text-primary'
                : 'text-text-muted',
            )}
          >
            {item.label}
          </Link>
        ))}
      </div>
    </nav>
  );
}

/** The transactions and their rules, at every width (ADR-084). */
export function TransactionTabs({
  current,
}: {
  current: 'transactions' | 'recurring';
}) {
  const { nav } = useCopy(SHELL_COPY);
  const items: readonly LinkTab[] = [
    { key: 'transactions', to: '/transactions', label: nav.transactions },
    { key: 'recurring', to: RECURRING_RULES_PATH, label: nav.recurring },
  ];
  return <LinkTabs label={nav.transactions} items={items} current={current} />;
}
