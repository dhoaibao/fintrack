import { formatVnd, type AiProviderTest } from '@fintrack/shared';
import { cn } from '@fintrack/ui';
import { Check, CircleAlert } from 'lucide-react';
import { describeFailure, describeSample, describeStatus } from './copy.js';

// A server can send any number.
const MAX_SHOWN_MS = 999_999;

/** S-AI-Desktop.dc.html:63. */
export function TestBanner({
  test,
  timeoutMs,
  categories,
  wallets,
}: {
  test: AiProviderTest;
  /** The limit that the test ran with. */
  timeoutMs: number;
  categories: readonly { id: string; name: string }[];
  wallets: readonly { id: string; name: string }[];
}) {
  const passed = test.outcome === 'success';
  const title = passed ? 'Kết nối được' : describeStatus(test).label;
  const text = passed
    ? test.result && describeSample(test.result, categories, wallets, formatVnd)
    : describeFailure(test, timeoutMs);
  const Icon = passed ? Check : CircleAlert;
  return (
    <div
      role="status"
      aria-label="Kết quả kiểm tra"
      className={cn(
        'flex items-center gap-3 rounded-[20px] px-4 py-3.5',
        passed ? 'bg-success-bg' : 'bg-danger-bg',
      )}
    >
      <span
        className={cn(
          'flex size-8 shrink-0 items-center justify-center rounded-full bg-card',
          passed ? 'text-success-fg' : 'text-danger-fg',
        )}
      >
        <Icon aria-hidden="true" className="size-4" strokeWidth={2.6} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-body-sm font-semibold">
          {title} · {Math.min(test.latencyMs, MAX_SHOWN_MS)} ms
        </span>
        {text ? (
          <span className="text-small break-words text-ink-700">{text}</span>
        ) : null}
      </span>
    </div>
  );
}
