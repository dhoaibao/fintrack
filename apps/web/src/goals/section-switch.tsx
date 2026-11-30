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
    <nav aria-label={GOALS_COPY.switchLabel} className="flex lg:hidden">
      <div className="inline-flex gap-1 rounded-full bg-card p-1">
        {items.map((item) => (
          <Link
            key={item.key}
            to={item.to}
            aria-current={item.key === current ? 'page' : undefined}
            className={cn(
              'inline-flex h-11 items-center rounded-full px-4 text-body-sm font-semibold whitespace-nowrap outline-hidden focus-visible:shadow-button-ring',
              item.key === current
                ? 'bg-ink-900 text-card'
                : 'text-ink-600 hover:text-ink-900',
            )}
          >
            {item.label}
          </Link>
        ))}
      </div>
    </nav>
  );
}
