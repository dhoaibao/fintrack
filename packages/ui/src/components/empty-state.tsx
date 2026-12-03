import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '../lib/cn.js';
import { Button } from './button.js';

const TONES = {
  brand: 'bg-primary-soft text-primary',
  neutral: 'bg-surface-2 text-text-2',
  danger: 'bg-danger-soft text-danger',
};

const SIZES = {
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
  /** A region of a screen, or a whole screen. */
  size?: keyof typeof SIZES;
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

// docs/DESIGN.md, "Empty states".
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
  const look = SIZES[size];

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
          TONES[tone],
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
        <p className="text-overline tracking-normal text-text-muted">{meta}</p>
      ) : null}
    </div>
  );
}
