/** The bell of the shell: C-Shell and S-Overview (ADR-038). */
import { cn } from '@fintrack/ui';
import { Bell } from 'lucide-react';
import { useState } from 'react';
import { DebtOverlay as Overlay } from '../debts/debt-overlay.js';
import { useActiveWorkspace } from '../lib/workspace.js';
import { useIsMobileViewport } from '../transactions/transaction-detail.js';
import { NOTIFICATION_COPY } from './copy.js';
import { NotificationList } from './notification-list.js';
import { useNotificationsQuery } from './queries.js';

/**
 * One list for both headers of the shell, which each draw a button for it.
 */
export function useNotificationCenter() {
  const { userId, workspaceId, timezone } = useActiveWorkspace();
  const unread = useNotificationsQuery(userId, workspaceId).data?.unread ?? 0;
  const phone = useIsMobileViewport();
  const [open, setOpen] = useState(false);

  const overlay = (
    <Overlay
      open={open}
      phone={phone}
      title={NOTIFICATION_COPY.title}
      description={NOTIFICATION_COPY.description}
      onClose={() => setOpen(false)}
    >
      {userId && workspaceId ? (
        <NotificationList
          userId={userId}
          workspaceId={workspaceId}
          timezone={timezone}
          onLeave={() => setOpen(false)}
        />
      ) : null}
    </Overlay>
  );

  return { unread, open: () => setOpen(true), overlay };
}

export function BellButton({
  unread,
  onClick,
  className,
}: {
  unread: number;
  onClick: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      aria-label={NOTIFICATION_COPY.bell(unread)}
      onClick={onClick}
      className={cn(
        'relative flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full bg-card text-ink-900 outline-hidden hover:bg-ink-100 focus-visible:shadow-button-ring',
        className,
      )}
    >
      <Bell aria-hidden="true" className="size-4.5" strokeWidth={2} />
      {unread > 0 ? (
        // C-Shell.dc.html:39: a 9px dot with a white ring.
        <span
          aria-hidden="true"
          className="absolute top-[9px] right-[10px] size-[9px] rounded-full bg-danger-solid shadow-[0_0_0_2px_var(--card)]"
        />
      ) : null}
    </button>
  );
}
