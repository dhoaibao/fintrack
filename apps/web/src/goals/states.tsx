/** What the goal screens show while they have nothing to draw. */
import { Button, Card, Skeleton } from '@fintrack/ui';
import { RotateCcw } from 'lucide-react';
import { GOALS_COPY } from './copy.js';

export function Loading() {
  return (
    <div
      role="status"
      aria-label={GOALS_COPY.loading}
      className="flex flex-col gap-3.5 lg:gap-5"
    >
      <Skeleton className="h-52 w-full rounded-2xl" />
      <Skeleton className="h-40 w-full rounded-xl" />
      <Skeleton className="h-40 w-full rounded-xl" />
    </div>
  );
}

export function LoadError({ onRetry }: { onRetry: () => void }) {
  return (
    <Card className="flex flex-col items-center gap-3 p-6 text-center">
      <p role="alert" className="text-legacy-body font-semibold text-ink-900">
        {GOALS_COPY.loadError}
      </p>
      <Button variant="secondary" size="md" onClick={onRetry} className="h-11">
        <RotateCcw aria-hidden="true" className="size-4" strokeWidth={2.2} />
        {GOALS_COPY.retry}
      </Button>
    </Card>
  );
}
