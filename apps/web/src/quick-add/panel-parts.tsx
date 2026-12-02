import { Button, Card, Skeleton, cn } from '@fintrack/ui';
import type { QuickAddAttempt } from '@fintrack/shared';
import {
  Keyboard,
  Mic,
  Plus,
  RotateCcw,
  ScanLine,
  Sparkle,
  TriangleAlert,
} from 'lucide-react';
import type { KeyboardEvent, Ref } from 'react';
import { isApplePlatform } from '../lib/platform.js';
import { describeFallback } from './fallback-copy.js';

const SAMPLES = ['lương 28tr vcb', 'xăng 80k', 'điện 1tr25 hôm qua'] as const;

// Voice input and receipt scanning come later, so they are badges only.
const COMING_SOON = [
  { Icon: Mic, label: 'Giọng nói · sắp có' },
  { Icon: ScanLine, label: 'Quét hóa đơn · sắp có' },
] as const;

const KEY =
  'inline-flex h-5.5 items-center rounded-kbd border border-border bg-surface-2 px-1.5 text-[11px] leading-[14px] font-semibold';

/** The sentence field (ADR-054). */
export function SentenceInput({
  ref,
  value,
  onChange,
  onParse,
  canParse,
}: {
  ref: Ref<HTMLTextAreaElement>;
  value: string;
  onChange: (value: string) => void;
  onParse: () => void;
  canParse: boolean;
}) {
  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    // Enter alone starts a new line, which starts a new item.
    if (event.key !== 'Enter' || !(event.metaKey || event.ctrlKey)) return;
    if (event.nativeEvent.isComposing) return;
    event.preventDefault();
    onParse();
  }

  return (
    <div className="flex min-h-30 shrink-0 flex-col justify-between gap-3 rounded-[12px] border border-border bg-surface px-4 py-3.5 focus-within:border-primary focus-within:shadow-halo-field">
      <textarea
        ref={ref}
        aria-label="Câu cần nhập"
        value={value}
        rows={2}
        placeholder="cf 35k tiền mặt, grab 52k momo"
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={handleKeyDown}
        className="w-full flex-1 resize-none bg-transparent text-[16px] leading-6 font-semibold text-text outline-hidden placeholder:font-medium placeholder:text-text-muted"
      />
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <span className="flex flex-wrap gap-1.5">
          {COMING_SOON.map(({ Icon, label }) => (
            <span
              key={label}
              className="inline-flex h-6 items-center gap-1 rounded-badge bg-surface-2 px-2 text-caption font-semibold whitespace-nowrap text-text-2"
            >
              <Icon aria-hidden="true" className="size-3.25" strokeWidth={2} />
              {label}
            </span>
          ))}
        </span>
        <button
          type="button"
          onClick={onParse}
          disabled={!canParse}
          className="ml-auto inline-flex min-h-11 cursor-pointer items-center rounded-badge text-caption font-medium whitespace-nowrap text-text-muted outline-hidden focus-visible:shadow-halo-button disabled:cursor-not-allowed md:min-h-0"
        >
          <span>
            <kbd className={KEY}>{isApplePlatform() ? '⌘' : 'Ctrl'}</kbd>{' '}
            <kbd className={KEY}>↵</kbd>
            {' để phân tích'}
          </span>
        </button>
      </div>
    </div>
  );
}

export function Samples({ onPick }: { onPick: (sample: string) => void }) {
  return (
    <div className="flex shrink-0 flex-col gap-2">
      <span className="text-caption leading-[17px] font-semibold text-text-muted">
        Gõ thử
      </span>
      <div className="flex flex-wrap gap-1.5">
        {SAMPLES.map((sample) => (
          <button
            key={sample}
            type="button"
            onClick={() => onPick(sample)}
            className="inline-flex h-7.5 cursor-pointer items-center rounded-full border border-border bg-surface px-3 text-caption font-semibold text-text-2 outline-hidden hover:bg-surface-2 focus-visible:shadow-halo-button max-md:h-11"
          >
            {sample}
          </button>
        ))}
      </div>
    </div>
  );
}

export function ParseButton({
  onClick,
  disabled,
  loading,
}: {
  onClick: () => void;
  disabled: boolean;
  loading: boolean;
}) {
  return (
    <Button
      size="lg"
      onClick={onClick}
      disabled={disabled}
      loading={loading}
      className="w-full shrink-0"
    >
      Phân tích
      {loading ? null : (
        <Sparkle aria-hidden="true" className="size-4" strokeWidth={2.2} />
      )}
    </Button>
  );
}

// The second sentence as ADR-023 words it.
export function NoProviderNotice({ onAdd }: { onAdd: () => void }) {
  return (
    <Card padding="none" className="shrink-0 p-2">
      <div className="flex flex-col items-center gap-2.5 px-4 py-8 text-center">
        <span
          aria-hidden="true"
          className="flex size-13 items-center justify-center rounded-card bg-primary-soft text-primary"
        >
          <Keyboard className="size-6" strokeWidth={2} />
        </span>
        <h3 className="text-[16px] leading-[23px] font-semibold text-text">
          Chưa kết nối AI
        </h3>
        <p className="max-w-90 text-small leading-5 text-text-muted">
          Vẫn nhập nhanh được bằng bộ quy tắc: “35k”, “2tr5”, “3 củ”. Thêm API
          key để AI đọc những khoản bộ quy tắc chưa chắc và tự chia tiền.
        </p>
        <Button variant="secondary" onClick={onAdd} className="max-md:h-11">
          <Plus aria-hidden="true" className="size-4" strokeWidth={2.2} />
          Thêm nhà cung cấp AI
        </Button>
      </div>
    </Card>
  );
}

/** Every provider that was tried failed: above the items (ADR-023). */
export function FallbackNotice({
  attempts,
  canRetry,
  onRetry,
  onKeep,
}: {
  attempts: readonly QuickAddAttempt[];
  canRetry: boolean;
  onRetry: () => void;
  onKeep: () => void;
}) {
  const { title, text } = describeFallback(attempts);
  return (
    <section
      aria-label="AI không dùng được"
      className="flex shrink-0 flex-col gap-2"
    >
      <div
        role="status"
        className="flex items-start gap-3 rounded-notice border border-warning/30 bg-warning-soft px-4 py-3.5"
      >
        <span
          aria-hidden="true"
          className="flex size-7.5 shrink-0 items-center justify-center rounded-icon-sm bg-surface text-warning"
        >
          <TriangleAlert className="size-4" strokeWidth={2} />
        </span>
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="text-body font-semibold [overflow-wrap:anywhere] text-text">
            {title}
          </span>
          <span className="text-small leading-[19px] [overflow-wrap:anywhere] text-text-2">
            {text}
          </span>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="secondary"
          size="sm"
          disabled={!canRetry}
          onClick={onRetry}
          className="max-md:h-11"
        >
          <RotateCcw aria-hidden="true" className="size-4" strokeWidth={2.2} />
          Thử lại AI
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={onKeep}
          className="max-md:h-11"
        >
          Dùng kết quả này
        </Button>
      </div>
    </section>
  );
}

const RULES = 'Bộ quy tắc';

export function ParsingSkeleton({
  provider,
}: {
  /** The profile that is asked first; null when there is none. */
  provider: string | null;
}) {
  return (
    <Card role="status" className="flex shrink-0 flex-col gap-3">
      <div className="flex items-center gap-3">
        <span
          aria-hidden="true"
          className="flex size-10 shrink-0 items-center justify-center rounded-[12px] bg-primary-soft text-primary"
        >
          <Sparkle className="size-5" strokeWidth={2} />
        </span>
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="text-body font-semibold text-text">
            Đang phân tích…
          </span>
          <span className="text-caption font-medium [overflow-wrap:anywhere] text-text-muted">
            {provider ?? RULES}
          </span>
        </div>
      </div>
      <div aria-hidden="true" className="h-1 rounded-full bg-surface-3">
        <div className="h-full w-[45%] rounded-full bg-primary" />
      </div>
      {[0, 1].map((row) => (
        <div key={row} aria-hidden="true" className="flex items-center gap-3">
          <Skeleton className="size-9 shrink-0 rounded-icon" />
          <div className="flex flex-1 flex-col gap-2">
            <Skeleton className="h-3 w-3/5 rounded-full" />
            <Skeleton className="h-2.5 w-2/5 rounded-full" />
          </div>
          <Skeleton className="h-3 w-16 rounded-full" />
        </div>
      ))}
    </Card>
  );
}

/** Which reader made the results, and how long the browser waited. */
export function ResultPill({
  provider,
  elapsedMs,
  className,
}: {
  /** The profile that was used; null for the rule engine. */
  provider: string | null;
  elapsedMs: number;
  className?: string;
}) {
  const seconds = (Math.max(elapsedMs, 100) / 1000)
    .toFixed(1)
    .replace('.', ',');
  return (
    <span
      className={cn(
        'inline-flex min-h-6 min-w-0 items-center gap-1.5 rounded-badge bg-surface-2 px-2 py-1 text-caption font-semibold text-text-2',
        className,
      )}
    >
      <span
        aria-hidden="true"
        className="size-1.75 shrink-0 rounded-full bg-text-muted"
      />
      {/* A long name wraps; the time stays whole. */}
      <span className="flex min-w-0 flex-wrap gap-x-1">
        <span className="min-w-0 [overflow-wrap:anywhere]">
          {provider ?? RULES}
        </span>
        <span className="whitespace-nowrap">· {seconds} giây</span>
      </span>
    </span>
  );
}
