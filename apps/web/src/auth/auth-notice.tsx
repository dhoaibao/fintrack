/** The callout of the auth screens, and the links under their forms. */
import { cn } from '@fintrack/ui';
import { Link } from '@tanstack/react-router';
import { Check, CircleAlert, MailCheck } from 'lucide-react';
import type { ReactNode } from 'react';

const TONES = {
  danger: {
    box: 'border-danger/30 bg-danger-soft',
    tile: 'size-7.5 rounded-icon-sm text-danger',
    Icon: CircleAlert,
  },
  primary: {
    box: 'border-primary/30 bg-primary-soft',
    tile: 'size-8 rounded-control text-primary',
    Icon: MailCheck,
  },
  success: {
    box: 'border-success/30 bg-success-soft',
    tile: 'size-8 rounded-control text-success',
    Icon: Check,
  },
} as const;

export function AuthNotice({
  tone,
  title,
  alert = false,
  action,
  children,
}: {
  tone: keyof typeof TONES;
  title: string;
  /** A failure, which a screen reader hears at once. */
  alert?: boolean;
  /** A control under the message; it is no part of what an alert reads. */
  action?: ReactNode;
  children?: ReactNode;
}) {
  const { box, tile, Icon } = TONES[tone];
  return (
    <div
      className={cn(
        'flex items-start gap-3 rounded-notice border px-4 py-3.5',
        box,
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          'flex flex-none items-center justify-center bg-surface',
          tile,
        )}
      >
        <Icon className="size-4" strokeWidth={2} />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <div
          role={alert ? 'alert' : undefined}
          className="flex flex-col gap-0.5"
        >
          <p className="text-body font-semibold [overflow-wrap:anywhere] text-text">
            {title}
          </p>
          {children}
        </div>
        {action}
      </div>
    </div>
  );
}

export function NoticeText({ children }: { children: ReactNode }) {
  return (
    <p className="text-small leading-[19px] [overflow-wrap:anywhere] text-text-2">
      {children}
    </p>
  );
}

const LINK =
  'inline-flex min-h-11 items-center rounded-badge px-1.5 font-semibold text-primary outline-hidden hover:underline focus-visible:shadow-halo-button';

/** The look of the primary button; it leads to a screen. */
export function AuthPrimaryLink({
  to,
  children,
}: {
  to: '/sign-in' | '/forgot-password';
  children: ReactNode;
}) {
  return (
    <Link
      to={to}
      className="inline-flex h-11 w-full items-center justify-center rounded-control border border-primary bg-primary px-4.5 text-body font-semibold text-on-primary outline-hidden hover:brightness-[0.94] focus-visible:shadow-halo-button dark:hover:brightness-[1.08]"
    >
      {children}
    </Link>
  );
}

/** The way to the other screen, under a form. */
export function AuthSwitch({
  question,
  to,
  children,
}: {
  question?: string;
  to: '/sign-in' | '/sign-up';
  children: ReactNode;
}) {
  return (
    <p className="flex flex-wrap items-center justify-center gap-x-1 text-center text-body text-text-muted">
      {question ? <span>{question}</span> : null}
      <Link to={to} className={LINK}>
        {children}
      </Link>
    </p>
  );
}
