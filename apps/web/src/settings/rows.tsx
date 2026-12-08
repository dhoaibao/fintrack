/** The rows of the pages "Cài đặt" and "Tài khoản" (ADR-084). */
import { cn } from '@fintrack/ui';
import { Link } from '@tanstack/react-router';
import { ChevronRight, type LucideIcon } from 'lucide-react';
import type { AI_PROVIDERS_PATH } from '../ai-providers/path.js';
import type { NOTIFICATION_SETTINGS_PATH } from '../notifications/path.js';
import type { WALLETS_PATH } from '../wallets/path.js';
import type { SETTINGS_PATH } from './path.js';

export const FOCUS = 'outline-hidden focus-visible:shadow-halo-button';
export const ROW = 'flex min-h-14 items-center gap-3 px-4 py-2.5';

export function RowFace({
  icon: Icon,
  title,
  line,
}: {
  icon: LucideIcon;
  title: string;
  line?: string;
}) {
  return (
    <>
      <span
        aria-hidden="true"
        className="flex size-9 flex-none items-center justify-center rounded-icon bg-primary-soft text-primary"
      >
        <Icon className="size-[17px]" strokeWidth={2} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-body font-semibold text-text">{title}</span>
        {line ? (
          <span className="text-caption font-medium text-text-muted">
            {line}
          </span>
        ) : null}
      </span>
    </>
  );
}

export function LinkRow({
  to,
  icon,
  title,
  line,
}: {
  to:
    | typeof AI_PROVIDERS_PATH
    | typeof NOTIFICATION_SETTINGS_PATH
    | typeof SETTINGS_PATH
    | typeof WALLETS_PATH;
  icon: LucideIcon;
  title: string;
  line?: string;
}) {
  return (
    <li>
      <Link
        to={to}
        search={{}}
        className={cn(ROW, 'text-left hover:bg-surface-2', FOCUS)}
      >
        <RowFace icon={icon} title={title} line={line} />
        <ChevronRight
          aria-hidden="true"
          className="size-4 flex-none text-text-muted"
          strokeWidth={2}
        />
      </Link>
    </li>
  );
}
