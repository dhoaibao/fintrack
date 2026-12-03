/** The phone's way between S05 and S06, which share one tab of the bottom bar. */
import { cn } from '@fintrack/ui';
import { Link } from '@tanstack/react-router';
import { GOALS_COPY } from './copy.js';

export function GoalsSectionSwitch({
  current,
}: {
  current: 'goals' | 'debts';
}) {
  const items = [
    { key: 'goals', to: '/goals', label: GOALS_COPY.switchGoals },
    { key: 'debts', to: '/debts', label: GOALS_COPY.switchDebts },
  ] as const;
  return (
    <nav aria-label={GOALS_COPY.switchLabel} className="flex md:hidden">
      <div className="inline-flex gap-1 rounded-full border border-border bg-surface p-1">
        {items.map((item) => (
          <Link
            key={item.key}
            to={item.to}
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
