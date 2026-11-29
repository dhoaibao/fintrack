import { cn } from '@fintrack/ui';
import type { StatusTone } from './copy.js';

const TONES: Record<StatusTone, { pill: string; dot: string | null }> = {
  success: {
    pill: 'bg-success-bg text-success-fg',
    dot: 'bg-success-border',
  },
  danger: { pill: 'bg-danger-bg text-danger-fg', dot: 'bg-danger-solid' },
  neutral: { pill: 'bg-card text-ink-600', dot: null },
};

/** S-AI-Desktop.dc.html:28. */
export function StatusPill({
  tone,
  label,
  className,
}: {
  tone: StatusTone;
  label: string;
  className?: string;
}) {
  const { pill, dot } = TONES[tone];
  return (
    <span
      className={cn(
        'inline-flex h-[26px] max-w-full items-center gap-1.5 rounded-full px-3 text-caption font-bold whitespace-nowrap',
        pill,
        className,
      )}
    >
      {dot ? (
        <span
          aria-hidden="true"
          className={cn('size-2 shrink-0 rounded-full', dot)}
        />
      ) : null}
      <span className="truncate">{label}</span>
    </span>
  );
}
