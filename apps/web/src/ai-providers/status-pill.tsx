import { cn } from '@fintrack/ui';
import type { StatusTone } from './copy.js';

const TONES: Record<StatusTone, string> = {
  success: 'bg-success-soft text-success',
  danger: 'bg-danger-soft text-danger',
  neutral: 'bg-surface-2 text-text-2',
};

/** How a profile stands, as a badge with a dot (ADR-054). */
export function StatusPill({
  tone,
  label,
  className,
}: {
  tone: StatusTone;
  label: string;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'inline-flex min-h-5.5 max-w-full items-center gap-1 rounded-badge px-2 py-0.5 text-caption font-semibold',
        TONES[tone],
        className,
      )}
    >
      <span
        aria-hidden="true"
        className="size-1.5 shrink-0 rounded-full bg-current"
      />
      <span className="min-w-0 [overflow-wrap:anywhere]">{label}</span>
    </span>
  );
}
