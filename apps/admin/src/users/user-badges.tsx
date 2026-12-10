import { cn } from '@fintrack/ui';
import type { AdminUser } from '@fintrack/shared';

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
  return <Badge tone="neutral">Quản trị viên</Badge>;
}

/** A disabled account says only that, whether or not it was verified. */
export function StatusBadge({
  user,
}: {
  user: Pick<AdminUser, 'disabled' | 'emailVerified'>;
}) {
  if (user.disabled) return <Badge tone="warning">Đã vô hiệu hóa</Badge>;
  if (!user.emailVerified) {
    return <Badge tone="neutral">Chưa xác thực email</Badge>;
  }
  return <Badge tone="success">Đang hoạt động</Badge>;
}
