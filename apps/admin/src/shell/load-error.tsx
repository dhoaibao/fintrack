import { Button, Card, useCopy } from '@fintrack/ui';
import { API_ERROR_COPY } from '../lib/api.js';
import { SHELL_COPY } from './copy.js';

/** A region that did not load; it fails by itself (F05). */
export function LoadError({ onRetry }: { onRetry: () => void }) {
  const copy = useCopy(SHELL_COPY);
  const { other } = useCopy(API_ERROR_COPY);
  return (
    <Card className="flex flex-col items-start gap-3">
      <p role="alert" className="text-body text-text-2">
        {other}
      </p>
      <Button variant="secondary" onClick={onRetry} className="max-md:h-11">
        {copy.retry}
      </Button>
    </Card>
  );
}
