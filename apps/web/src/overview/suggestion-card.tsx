/** One suggestion at a time: S-Overview-Desktop:101-108, mobile:55-60. */
import type { OverviewSuggestion } from '@fintrack/shared';
import { cn } from '@fintrack/ui';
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

const BUTTON =
  'inline-flex h-10 items-center rounded-full px-4 text-small font-bold outline-hidden focus-visible:shadow-button-ring lg:h-9 lg:px-3.5';

export function SuggestionCard({
  suggestion,
  phone,
  onLater,
}: {
  suggestion: OverviewSuggestion;
  phone: boolean;
  onLater: () => void;
}) {
  const Icon = ICONS[suggestion.type];
  const words = suggestionWords(suggestion);

  return (
    <section
      aria-label={OVERVIEW_COPY.suggestionTitle}
      className={cn(
        'flex flex-none gap-3 rounded-xl bg-warning-bg p-5 lg:gap-4 lg:px-[22px]',
        phone ? 'flex-col' : 'items-start',
      )}
    >
      <span className="flex size-12 flex-none items-center justify-center rounded-full bg-card text-warning-fg">
        <Icon aria-hidden="true" className="size-[22px]" strokeWidth={2} />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <h2 className="text-[16px] leading-[22px] font-bold tracking-[-0.02em] break-words text-ink-900 max-lg:text-h3">
          {words.title}
        </h2>
        <p className="text-body-sm break-words text-ink-700">{words.text}</p>
        <div className="flex flex-wrap gap-2 pt-2">
          <ActionLink
            suggestion={suggestion}
            className={cn(BUTTON, 'bg-warning-fg text-card')}
          >
            {words.action}
          </ActionLink>
          <button
            type="button"
            onClick={onLater}
            className={cn(BUTTON, 'cursor-pointer bg-card text-ink-900')}
          >
            {OVERVIEW_COPY.suggestionLater}
          </button>
        </div>
      </div>
    </section>
  );
}
