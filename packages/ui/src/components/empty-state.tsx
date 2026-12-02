import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '../lib/cn.js';
import { Button } from './button.js';
import { useRedesign } from './redesign-scope.js';

const TONES = {
  brand: 'bg-brand-100 text-brand-700',
  neutral: 'bg-ink-200 text-ink-700',
  danger: 'bg-danger-bg text-danger-fg',
};

// The empty state of the redesign (docs/DESIGN.md, "Empty states"): of a region
// of a screen, or of a whole screen.
const REDESIGN_TONES: Record<keyof typeof TONES, string> = {
  brand: 'bg-primary-soft text-primary',
  neutral: 'bg-surface-2 text-text-2',
  danger: 'bg-danger-soft text-danger',
};

const REDESIGN_SIZES = {
  region: {
    box: 'px-5 py-8',
    iconBox: 'size-12 rounded-notice',
    icon: 'size-5.5',
    title: 'text-[15px] leading-[21px]',
    description: 'max-w-65 leading-[19px]',
    button: 'sm',
  },
  screen: {
    box: 'px-8 py-12',
    iconBox: 'size-13 rounded-card',
    icon: 'size-6',
    title: 'text-[16px] leading-[23px]',
    description: 'max-w-90 leading-5',
    button: 'md',
  },
} as const;

export type EmptyStateProps = {
  /** Only the redesign tells a region from a whole screen. */
  size?: keyof typeof REDESIGN_SIZES;
  tone?: keyof typeof TONES;
  icon: LucideIcon;
  title: ReactNode;
  description: ReactNode;
  /** A small line under the action, such as an error code. */
  meta?: ReactNode;
  action?: {
    label: ReactNode;
    onClick: () => void;
    variant?: 'primary' | 'secondary' | 'dark';
  };
  className?: string;
};

// F05 "Trạng thái của một vùng dữ liệu": C-Feedback.dc.html:120-127, 170-172.
export function EmptyState({
  size = 'region',
  tone = 'brand',
  icon: Icon,
  title,
  description,
  meta,
  action,
  className,
}: EmptyStateProps) {
  if (useRedesign()) {
    const look = REDESIGN_SIZES[size];

    return (
      <div
        className={cn(
          'flex flex-col items-center justify-center gap-2.5 rounded-card border border-border bg-surface text-center text-text shadow-card',
          look.box,
          className,
        )}
      >
        <span
          className={cn(
            'flex flex-none items-center justify-center',
            look.iconBox,
            REDESIGN_TONES[tone],
          )}
        >
          <Icon aria-hidden="true" className={look.icon} strokeWidth={2} />
        </span>
        <h2 className={cn('font-semibold', look.title)}>{title}</h2>
        <p className={cn('text-small text-text-muted', look.description)}>
          {description}
        </p>
        {action ? (
          <Button
            variant={action.variant ?? 'primary'}
            size={look.button}
            onClick={action.onClick}
          >
            {action.label}
          </Button>
        ) : null}
        {meta ? (
          <p className="text-overline tracking-normal text-text-muted">
            {meta}
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <div
      className={cn(
        // 340px minimum height: C-Feedback.dc.html:120.
        'flex min-h-[340px] flex-col items-center justify-center gap-3.5 rounded-xl bg-card px-6 py-8 text-center',
        className,
      )}
    >
      <span
        className={cn(
          'flex size-24 items-center justify-center rounded-full',
          TONES[tone],
        )}
      >
        <span className="flex size-14 items-center justify-center rounded-full bg-card">
          {/* 26px: C-Feedback.dc.html:122. */}
          <Icon aria-hidden="true" className="size-6.5" strokeWidth={2} />
        </span>
      </span>
      {/* -0.02em: C-Feedback.dc.html:124. */}
      <h2 className="text-h3 font-bold tracking-[-0.02em]">{title}</h2>
      <p className="text-body-sm text-ink-500">{description}</p>
      {action ? (
        <Button
          variant={action.variant ?? 'primary'}
          onClick={action.onClick}
          // F05 draws a 44px button here, not an F02 size (C-Feedback:126).
          className="mt-1 h-11 px-5 font-bold"
        >
          {action.label}
        </Button>
      ) : null}
      {meta ? (
        // 11px: C-Feedback.dc.html:127.
        <p className="text-[11px] font-semibold text-ink-500">{meta}</p>
      ) : null}
    </div>
  );
}
