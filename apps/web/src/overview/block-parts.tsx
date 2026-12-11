/** What every block of S01 shares: its card, its states, and its links. */
import { Button, Card, Skeleton, cn, useCopy } from '@fintrack/ui';
import { ChevronRight } from 'lucide-react';
import type { ReactNode } from 'react';
import { OVERVIEW_COPY } from './copy.js';

/** A query as one block sees it: it loads and fails by itself. */
export interface BlockData<T> {
  data: T | undefined;
  failed: boolean;
  retry: () => void;
}

export function blockData<T>(query: {
  data: T | undefined;
  isError: boolean;
  refetch: () => unknown;
}): BlockData<T> {
  return {
    data: query.data,
    // What was read before stays on screen when a later read fails.
    failed: query.data === undefined && query.isError,
    retry: () => {
      void query.refetch();
    },
  };
}

/** A block of the overview: its title, a line under it, and what ends the row. */
export function BlockCard({
  title,
  subtitle,
  aside,
  className,
  children,
}: {
  title: string;
  subtitle?: ReactNode;
  aside?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section
      aria-label={title}
      className={cn('flex min-w-0 flex-col', className)}
    >
      <Card className="flex min-w-0 flex-1 flex-col max-md:p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-0.5">
            <h2 className="text-card-title text-text">{title}</h2>
            {subtitle ? (
              <p className="text-caption font-medium text-text-muted">
                {subtitle}
              </p>
            ) : null}
          </div>
          {aside ? (
            <div className="flex flex-none items-center gap-2">{aside}</div>
          ) : null}
        </div>
        {children}
      </Card>
    </section>
  );
}

export function BlockSkeleton({
  label,
  className,
}: {
  label: string;
  className?: string;
}) {
  const copy = useCopy(OVERVIEW_COPY);
  return (
    <div
      aria-label={label}
      role="status"
      className={cn('flex min-h-24 flex-col justify-center gap-2', className)}
    >
      <Skeleton className="h-4 w-3/5" />
      <Skeleton className="h-4 w-2/5" />
      <span className="text-caption font-medium text-text-muted">
        {copy.blockLoading}
      </span>
    </div>
  );
}

export function BlockError({
  message,
  onRetry,
  text,
  className,
}: {
  /** What failed, for the name of the retry button. */
  message: string;
  onRetry: () => void;
  /** The line of the block, where it says more than that it failed. */
  text?: string;
  className?: string;
}) {
  const copy = useCopy(OVERVIEW_COPY);
  return (
    <div
      className={cn(
        'flex min-h-24 flex-col items-center justify-center gap-3 text-center',
        className,
      )}
    >
      <p role="alert" className="text-small text-text-2">
        {text ?? copy.blockFailed}
      </p>
      <Button
        variant="secondary"
        size="sm"
        onClick={onRetry}
        className="max-md:h-11"
        aria-label={`${copy.retry}: ${message}`}
      >
        {copy.retry}
      </Button>
    </div>
  );
}

/** The words and the chevron of a "see all" link, which the caller wraps. */
export function MoreLinkText({ children }: { children: ReactNode }) {
  return (
    <>
      <span>{children}</span>
      <ChevronRight aria-hidden="true" className="size-3.5" strokeWidth={2.4} />
    </>
  );
}

export const MORE_LINK =
  'inline-flex min-h-8 shrink-0 items-center gap-0.5 rounded-control text-small font-semibold whitespace-nowrap text-primary outline-hidden hover:underline focus-visible:shadow-halo-button max-md:min-h-11';

/** A small figure or note beside another. */
export function Badge({
  tone,
  children,
}: {
  tone: 'primary' | 'success' | 'warning' | 'plain';
  children: ReactNode;
}) {
  return (
    <span
      className={cn(
        'inline-flex h-5 flex-none items-center gap-1 rounded-badge px-2 text-caption font-semibold whitespace-nowrap tabular-nums',
        {
          primary: 'bg-primary-soft text-primary',
          success: 'bg-success-soft text-success',
          warning: 'bg-warning-soft text-warning',
          plain: 'bg-surface-2 text-text-2',
        }[tone],
      )}
    >
      {children}
    </span>
  );
}

/** A thin track with its filled part, and the mark of an even pace. */
export function Bar({
  percent,
  fill,
  pace,
}: {
  percent: number;
  fill: string;
  /** Where spending evenly would stand today, in percent. */
  pace?: number;
}) {
  return (
    <div
      aria-hidden="true"
      className="relative h-1.5 rounded-full bg-surface-3"
    >
      <div
        className={cn('h-full rounded-full', fill)}
        style={{ width: `${percent}%` }}
      />
      {pace === undefined ? null : (
        <span
          data-testid="pace-mark"
          className="absolute -inset-y-1 w-0.5 rounded-[1px] bg-text opacity-55"
          style={{ left: `${pace}%` }}
        />
      )}
    </div>
  );
}
