/** What the goal screens show while they have nothing to draw (ADR-052). */
import { Button, Card, Skeleton, useCopy } from '@fintrack/ui';
import { GOALS_COPY, GOALS_PAGE } from './copy.js';

function Placeholders({ children }: { children: React.ReactNode }) {
  const copy = useCopy(GOALS_COPY);
  const page = useCopy(GOALS_PAGE);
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

/** The fund, the summary from 768px, the goals, and the latest transfers. */
export function ListLoading() {
  return (
    <Placeholders>
      <div className="grid grid-cols-1 gap-3 md:gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
        <Skeleton className="h-56 rounded-card" />
        <div className="grid grid-cols-2 gap-4 max-md:hidden lg:grid-cols-1">
          <Skeleton className="h-26 rounded-card" />
          <Skeleton className="h-26 rounded-card" />
        </div>
      </div>
      <Skeleton className="h-72 rounded-card md:hidden" />
      <div className="grid grid-cols-2 gap-4 max-md:hidden xl:grid-cols-4">
        {[0, 1, 2, 3].map((card) => (
          <Skeleton key={card} className="h-72 rounded-card" />
        ))}
      </div>
      <Skeleton className="h-56 rounded-card" />
    </Placeholders>
  );
}

/** One goal: its ring, its rows, and beside them its transfers. */
export function DetailLoading() {
  return (
    <Placeholders>
      <div className="grid grid-cols-1 gap-3 md:gap-4 lg:grid-cols-[380px_minmax(0,1fr)]">
        <div className="flex flex-col gap-3 md:gap-4">
          <Skeleton className="h-76 rounded-card" />
          <Skeleton className="h-50 rounded-card" />
        </div>
        <Skeleton className="h-56 rounded-card" />
      </div>
    </Placeholders>
  );
}

export function LoadError({ onRetry }: { onRetry: () => void }) {
  const copy = useCopy(GOALS_COPY);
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
