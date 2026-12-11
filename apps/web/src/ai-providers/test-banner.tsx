import { formatVnd, type AiProviderTest } from '@fintrack/shared';
import { cn, useLanguage } from '@fintrack/ui';
import { Check, CircleAlert } from 'lucide-react';
import {
  describeFailure,
  describeSample,
  describeStatus,
  LIST,
} from './copy.js';

// A server can send any number.
const MAX_SHOWN_MS = 999_999;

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
  const language = useLanguage();
  const copy = LIST[language];
  const title = passed ? copy.connected : describeStatus(test, language).label;
  const text = passed
    ? test.result &&
      describeSample(test.result, categories, wallets, formatVnd, language)
    : describeFailure(test, timeoutMs, language);
  const Icon = passed ? Check : CircleAlert;
  return (
    <div
      role="status"
      aria-label={copy.testResult}
      className={cn(
        'flex items-start gap-3 rounded-notice border px-4 py-3.5',
        passed
          ? 'border-success/30 bg-success-soft'
          : 'border-danger/30 bg-danger-soft',
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          'flex size-7.5 shrink-0 items-center justify-center rounded-icon-sm bg-surface',
          passed ? 'text-success' : 'text-danger',
        )}
      >
        <Icon className="size-4" strokeWidth={2.2} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-body font-semibold">
          {title} · {Math.min(test.latencyMs, MAX_SHOWN_MS)} ms
        </span>
        {text ? (
          <span className="text-small leading-[19px] [overflow-wrap:anywhere] text-text-2">
            {text}
          </span>
        ) : null}
      </span>
    </div>
  );
}
