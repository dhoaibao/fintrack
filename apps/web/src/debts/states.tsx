/** What the debt screens show while they have nothing to draw (ADR-053). */
import { Button, Card, Skeleton, useCopy } from '@fintrack/ui';
import type { ReactNode } from 'react';
import { DEBTS_COPY, DEBTS_PAGE } from './copy.js';

function Placeholders({ children }: { children: ReactNode }) {
  const copy = useCopy(DEBTS_COPY);
  const page = useCopy(DEBTS_PAGE);
  return (
    <div
      role="status"
      aria-label={copy.loading}
      className="flex flex-col gap-3 md:gap-4"
    >
      {children}
      <span className="text-caption font-medium text-text-muted">
        {page.loadingText}
      </span>
    </div>
  );
}

/** The total, the payment and the extra amount, the strategies, and the debts. */
export function ListLoading() {
  return (
    <Placeholders>
      <div className="grid grid-cols-1 gap-3 md:gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <Skeleton className="h-72 rounded-card" />
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 md:gap-4 lg:grid-cols-1">
          <Skeleton className="h-32 rounded-notice" />
          <Skeleton className="h-32 rounded-card max-md:hidden" />
        </div>
      </div>
      <Skeleton className="h-32 rounded-card md:h-52" />
      <Skeleton className="h-64 rounded-card" />
    </Placeholders>
  );
}

/** One debt: its summary and rows, and beside them what to know about it. */
export function DetailLoading() {
  return (
    <Placeholders>
      <div className="grid grid-cols-1 gap-3 md:gap-4 lg:grid-cols-[380px_minmax(0,1fr)]">
        <div className="flex flex-col gap-3 md:gap-4">
          <Skeleton className="h-36 rounded-card" />
          <Skeleton className="h-50 rounded-card" />
        </div>
        <Skeleton className="h-32 rounded-notice max-md:hidden" />
      </div>
    </Placeholders>
  );
}

export function LoadError({ onRetry }: { onRetry: () => void }) {
  const copy = useCopy(DEBTS_COPY);
  return (
    <Card
      padding="none"
      className="flex flex-col items-center gap-3 px-4 py-10 text-center"
    >
      <p role="alert" className="text-body font-semibold text-text">
        {copy.loadError}
      </p>
      <Button variant="secondary" onClick={onRetry} className="max-md:h-11">
        {copy.retry}
      </Button>
    </Card>
  );
}
