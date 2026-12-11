import { cn, useCopy } from '@fintrack/ui';
import type { AdminUser } from '@fintrack/shared';
import { USERS_COPY } from './copy.js';

const TONES = {
  success: 'bg-success-soft text-success',
  warning: 'bg-warning-soft text-warning',
  neutral: 'bg-surface-2 text-text-2',
};

function Badge({
  tone,
  children,
}: {
  tone: keyof typeof TONES;
  children: string;
}) {
  return (
    <span
      className={cn(
        'inline-flex h-5.5 items-center rounded-badge px-2 text-caption font-semibold whitespace-nowrap',
        TONES[tone],
      )}
    >
      {children}
    </span>
  );
}

export function RoleBadge() {
  const copy = useCopy(USERS_COPY);
  return <Badge tone="neutral">{copy.admin}</Badge>;
}

/** A disabled account says only that, whether or not it was verified. */
export function StatusBadge({
  user,
}: {
  user: Pick<AdminUser, 'disabled' | 'emailVerified'>;
}) {
  const copy = useCopy(USERS_COPY);
  if (user.disabled) return <Badge tone="warning">{copy.disabled}</Badge>;
  if (!user.emailVerified) {
    return <Badge tone="neutral">{copy.unverified}</Badge>;
  }
  return <Badge tone="success">{copy.active}</Badge>;
}
