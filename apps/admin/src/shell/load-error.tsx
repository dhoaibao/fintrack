import { Button, Card } from '@fintrack/ui';
import { OTHER_ERROR_MESSAGE } from '../lib/api.js';

/** A region that did not load; it fails by itself (F05). */
export function LoadError({ onRetry }: { onRetry: () => void }) {
  return (
    <Card className="flex flex-col items-start gap-3">
      <p role="alert" className="text-body text-text-2">
        {OTHER_ERROR_MESSAGE}
      </p>
      <Button variant="secondary" onClick={onRetry} className="max-md:h-11">
        Thử lại
      </Button>
    </Card>
  );
}
