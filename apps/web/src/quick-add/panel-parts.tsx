import { Button, Skeleton, cn } from '@fintrack/ui';
import type { QuickAddAttempt } from '@fintrack/shared';
import {
  Keyboard,
  Mic,
  Plus,
  ScanLine,
  Sparkle,
  TriangleAlert,
} from 'lucide-react';
import type { KeyboardEvent, Ref } from 'react';
import { isApplePlatform } from '../lib/platform.js';
import { describeFallback } from './fallback-copy.js';

const SAMPLES = ['lương 28tr vcb', 'xăng 80k', 'điện 1tr25 hôm qua'] as const;

// Voice input and receipt scanning come later, so their buttons are off.
const COMING_SOON = [
  { Icon: Mic, label: 'Nhập bằng giọng nói · Sắp có' },
  { Icon: ScanLine, label: 'Quét hóa đơn · Sắp có' },
] as const;

/** The sentence field: S-QuickAdd-Desktop.dc.html:30-34. */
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
    <div className="flex min-h-[150px] shrink-0 flex-col justify-between gap-3 rounded-lg border-2 border-input bg-card px-[18px] py-4 focus-within:border-brand-600 focus-within:shadow-focus-ring lg:min-h-[120px]">
      <textarea
        ref={ref}
        aria-label="Câu cần nhập"
        value={value}
        rows={2}
        placeholder="cf 35k tiền mặt, grab 52k momo"
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={handleKeyDown}
        className="w-full flex-1 resize-none bg-transparent text-[17px] leading-[26px] font-semibold text-ink-900 outline-hidden placeholder:font-medium placeholder:text-ink-500"
      />
      <div className="flex items-center justify-between gap-3">
        <span className="flex gap-1.5">
          {COMING_SOON.map(({ Icon, label }) => (
            <button
              key={label}
              type="button"
              disabled
              aria-label={label}
              title={label}
              className="flex size-11 cursor-not-allowed items-center justify-center rounded-full bg-secondary text-ink-900 lg:size-9"
            >
              <Icon
                aria-hidden="true"
                className="size-[18px]"
                strokeWidth={2}
              />
            </button>
          ))}
        </span>
        <button
          type="button"
          onClick={onParse}
          disabled={!canParse}
          className="inline-flex min-h-11 cursor-pointer items-center rounded-full px-1 text-caption font-semibold text-ink-500 outline-hidden focus-visible:shadow-button-ring disabled:cursor-not-allowed lg:min-h-0"
        >
          {`${isApplePlatform() ? '⌘' : 'Ctrl'} ↵ để phân tích`}
        </button>
      </div>
    </div>
  );
}

/** S-QuickAdd-Mobile.dc.html:33-34. */
export function Samples({ onPick }: { onPick: (sample: string) => void }) {
  return (
    <div className="flex flex-col gap-3">
      <span className="px-1 pt-1 text-small font-semibold text-ink-600">
        Gõ thử
      </span>
      <div className="flex flex-wrap gap-2">
        {SAMPLES.map((sample) => (
          <button
            key={sample}
            type="button"
            onClick={() => onPick(sample)}
            className="inline-flex h-11 cursor-pointer items-center rounded-full bg-card px-3.5 text-small font-semibold text-ink-900 outline-hidden hover:bg-ink-50 focus-visible:shadow-button-ring"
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
      className="w-full shrink-0 font-bold"
    >
      {loading ? null : (
        <Sparkle aria-hidden="true" className="size-4.5" strokeWidth={2.6} />
      )}
      Phân tích
    </Button>
  );
}

// S-QuickAdd-Desktop.dc.html:76, with the second sentence as ADR-023 words it.
export function NoProviderNotice({ onAdd }: { onAdd: () => void }) {
  return (
    <section className="flex shrink-0 flex-col items-center gap-2.5 rounded-xl bg-card px-5 py-7 text-center">
      <span className="flex size-14 items-center justify-center rounded-full bg-ink-100 text-ink-700">
        <Keyboard aria-hidden="true" className="size-6" strokeWidth={2} />
      </span>
      <h3 className="text-[16px] font-bold text-ink-900">Chưa kết nối AI</h3>
      <p className="text-small leading-[19px] text-ink-500">
        Vẫn nhập nhanh được bằng bộ quy tắc: “35k”, “2tr5”, “3 củ”. Thêm API key
        để AI đọc những khoản bộ quy tắc chưa chắc và tự chia tiền.
      </p>
      <Button onClick={onAdd} className="mt-1 h-11 px-[18px] font-bold">
        <Plus aria-hidden="true" className="size-4.5" strokeWidth={2.6} />
        Thêm nhà cung cấp AI
      </Button>
    </section>
  );
}

/**
 * Every provider that was tried failed: S-QuickAdd-Desktop.dc.html:68-73, above
 * the items and with a taller button on a phone (ADR-023).
 */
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
      className="flex shrink-0 flex-col gap-3"
    >
      <div
        role="status"
        className="flex items-start gap-3 rounded-lg bg-warning-bg p-3.5"
      >
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-card text-warning-fg">
          <TriangleAlert
            aria-hidden="true"
            className="size-4.5"
            strokeWidth={2}
          />
        </span>
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="text-body-sm font-bold break-words text-ink-900">
            {title}
          </span>
          <span className="text-small leading-[19px] break-words text-ink-700">
            {text}
          </span>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="secondary"
          disabled={!canRetry}
          onClick={onRetry}
          className="h-11 px-[18px] font-bold lg:h-10"
        >
          Thử lại AI
        </Button>
        <Button
          variant="dark"
          onClick={onKeep}
          className="h-11 px-[18px] font-bold lg:h-10"
        >
          Dùng kết quả này
        </Button>
      </div>
    </section>
  );
}

const RULES = 'Bộ quy tắc';

/** S-QuickAdd-Desktop.dc.html:64-66. */
export function ParsingSkeleton({
  provider,
}: {
  /** The profile that is asked first; null when there is none. */
  provider: string | null;
}) {
  return (
    <section
      role="status"
      className="flex shrink-0 flex-col gap-3 rounded-xl bg-card p-5"
    >
      <div className="flex items-center gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-brand-100 text-brand-600">
          <Sparkle aria-hidden="true" className="size-4.5" strokeWidth={2} />
        </span>
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="text-legacy-body font-bold">Đang phân tích…</span>
          <span className="truncate text-small text-ink-500">
            {provider ?? RULES}
          </span>
        </div>
      </div>
      <div aria-hidden="true" className="h-1 rounded-full bg-ink-100">
        <div className="h-full w-[45%] rounded-full bg-brand-600" />
      </div>
      {[0, 1].map((row) => (
        <div key={row} aria-hidden="true" className="flex items-center gap-3">
          <Skeleton className="size-11 shrink-0 rounded-full" />
          <div className="flex flex-1 flex-col gap-2">
            <Skeleton className="h-3 w-3/5 rounded-full" />
            <Skeleton className="h-2.5 w-2/5 rounded-full" />
          </div>
          <Skeleton className="h-3 w-16 rounded-full" />
        </div>
      ))}
    </section>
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
        'inline-flex h-7 min-w-0 items-center gap-1.5 rounded-full bg-ink-100 px-3 text-caption font-semibold whitespace-nowrap text-ink-600',
        className,
      )}
    >
      <span
        aria-hidden="true"
        className="size-2 shrink-0 rounded-full bg-success-border"
      />
      {/* Only the name is cut off, never the time. A word's space apart. */}
      <span className="flex min-w-0 gap-1">
        <span className="truncate">{provider ?? RULES}</span>
        <span className="shrink-0">· {seconds} giây</span>
      </span>
    </span>
  );
}
