/** The phone's way between S05 and S06, which share one tab of the bottom bar. */
import { cn } from '@fintrack/ui';
import { Link } from '@tanstack/react-router';
import { GOALS_COPY } from './copy.js';

/** The pill of the old screens, and that of the redesign (ADR-052). */
const LOOKS = {
  old: {
    nav: 'flex lg:hidden',
    track: 'inline-flex gap-1 rounded-full bg-card p-1',
    item: 'inline-flex h-11 items-center rounded-full px-4 text-body-sm font-semibold whitespace-nowrap outline-hidden focus-visible:shadow-button-ring',
    current: 'bg-ink-900 text-card',
    other: 'text-ink-600 hover:text-ink-900',
  },
  redesign: {
    nav: 'flex md:hidden',
    track: 'inline-flex gap-1 rounded-full border border-border bg-surface p-1',
    // 34px, and 44px to touch.
    item: 'relative inline-flex h-8.5 items-center rounded-full px-3.5 text-small font-semibold whitespace-nowrap outline-hidden focus-visible:shadow-halo-button after:absolute after:inset-x-0 after:-inset-y-1.25',
    current: 'bg-primary-soft text-primary',
    other: 'text-text-muted',
  },
} as const;

export function GoalsSectionSwitch({
  current,
  redesigned = false,
}: {
  current: 'goals' | 'debts';
  redesigned?: boolean;
}) {
  const look = LOOKS[redesigned ? 'redesign' : 'old'];
  const items = [
    { key: 'goals', to: '/goals', label: GOALS_COPY.switchGoals },
    { key: 'debts', to: '/debts', label: GOALS_COPY.switchDebts },
  ] as const;
  return (
    <nav aria-label={GOALS_COPY.switchLabel} className={look.nav}>
      <div className={look.track}>
        {items.map((item) => (
          <Link
            key={item.key}
            to={item.to}
            aria-current={item.key === current ? 'page' : undefined}
            className={cn(
              look.item,
              item.key === current ? look.current : look.other,
            )}
          >
            {item.label}
          </Link>
        ))}
      </div>
    </nav>
  );
}
