/** What every block of S01 shares: its states and its heading. */
import { Button, Card, Skeleton, cn } from '@fintrack/ui';
import { ChevronRight, RotateCcw } from 'lucide-react';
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

export function BlockSkeleton({
  label,
  className,
}: {
  label: string;
  className?: string;
}) {
  return (
    <div aria-label={label} role="status" className="flex flex-col">
      <Skeleton className={cn('h-[180px] flex-1 rounded-xl', className)} />
    </div>
  );
}

export function BlockError({
  message,
  onRetry,
  className,
}: {
  message: string;
  onRetry: () => void;
  className?: string;
}) {
  return (
    <Card
      className={cn(
        'flex flex-col items-center justify-center gap-3 p-6 text-center',
        className,
      )}
    >
      <p role="alert" className="text-body-sm font-semibold text-ink-900">
        {message}
      </p>
      <Button
        variant="secondary"
        size="md"
        onClick={onRetry}
        className="h-11"
        aria-label={`${OVERVIEW_COPY.retry}: ${message}`}
      >
        <RotateCcw aria-hidden="true" className="size-4" strokeWidth={2.2} />
        {OVERVIEW_COPY.retry}
      </Button>
    </Card>
  );
}

/** The words and the chevron of a "see all" link, which the caller wraps. */
export function MoreLinkText({ children }: { children: ReactNode }) {
  return (
    <>
      <span>{children}</span>
      <ChevronRight aria-hidden="true" className="size-4" strokeWidth={2.4} />
    </>
  );
}

export const MORE_LINK =
  'inline-flex min-h-11 shrink-0 items-center gap-0.5 rounded-full px-2 text-body-sm font-semibold text-brand-600 outline-hidden hover:underline focus-visible:shadow-button-ring';

export const BLOCK_TITLE =
  'text-h3 font-bold tracking-[-0.02em] text-ink-900 min-w-0';
