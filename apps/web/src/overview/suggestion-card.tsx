/** One suggestion at a time, as the warning card of Main draws it (ADR-048). */
import type { OverviewSuggestion } from '@fintrack/shared';
import { Button, cn, useCopy, useLanguage } from '@fintrack/ui';
import { Link } from '@tanstack/react-router';
import {
  ChartPie,
  CreditCard,
  Target,
  TrendingUp,
  type LucideIcon,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { DEBT_DETAIL_PATH } from '../debts/path.js';
import { GOAL_DETAIL_PATH } from '../goals/path.js';
import { OVERVIEW_COPY, suggestionWords } from './copy.js';

const ICONS: Record<OverviewSuggestion['type'], LucideIcon> = {
  debt_due: CreditCard,
  bucket_high: ChartPie,
  goal_behind: Target,
  category_up: TrendingUp,
};

function ActionLink({
  suggestion,
  className,
  children,
}: {
  suggestion: OverviewSuggestion;
  className: string;
  children: ReactNode;
}) {
  switch (suggestion.type) {
    case 'debt_due':
      return (
        <Link
          to={DEBT_DETAIL_PATH}
          params={{ debtId: suggestion.debtId }}
          className={className}
        >
          {children}
        </Link>
      );
    case 'goal_behind':
      return (
        <Link
          to={GOAL_DETAIL_PATH}
          params={{ goalId: suggestion.goalId }}
          className={className}
        >
          {children}
        </Link>
      );
    default:
      return (
        <Link to="/budget" className={className}>
          {children}
        </Link>
      );
  }
}

/** The primary button of the redesign at 34px, for a link. */
const ACTION =
  'inline-flex h-8.5 items-center rounded-control bg-primary px-3.5 text-small font-semibold text-on-primary outline-hidden hover:brightness-[0.94] focus-visible:shadow-halo-button max-md:h-11 dark:hover:brightness-[1.08]';

export function SuggestionCard({
  suggestion,
  onLater,
}: {
  suggestion: OverviewSuggestion;
  onLater: () => void;
}) {
  const Icon = ICONS[suggestion.type];
  const copy = useCopy(OVERVIEW_COPY);
  const words = suggestionWords(suggestion, useLanguage());

  return (
    <section
      aria-label={copy.suggestionTitle}
      className="flex items-start gap-3 rounded-card border border-warning-border bg-warning-soft p-4"
    >
      <span
        aria-hidden="true"
        className="flex size-8.5 flex-none items-center justify-center rounded-control bg-surface text-warning"
      >
        <Icon className="size-[17px]" strokeWidth={2} />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <h2 className="text-body font-semibold break-words text-text">
          {words.title}
        </h2>
        <p className="text-small break-words text-text-2">{words.text}</p>
        <div className="flex flex-wrap gap-2 pt-3">
          <ActionLink suggestion={suggestion} className={ACTION}>
            {words.action}
          </ActionLink>
          <Button
            variant="ghost"
            size="sm"
            onClick={onLater}
            className={cn('border-warning-border text-text max-md:h-11')}
          >
            {copy.suggestionLater}
          </Button>
        </div>
      </div>
    </section>
  );
}
