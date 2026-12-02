/** The bell of the shell (ADR-038, ADR-047). */
import { Bell } from 'lucide-react';
import { useState } from 'react';
import { DebtOverlay as Overlay } from '../debts/debt-overlay.js';
import { useActiveWorkspace } from '../lib/workspace.js';
import { useIsMobileViewport } from '../transactions/transaction-detail.js';
import { NOTIFICATION_COPY } from './copy.js';
import { NotificationList } from './notification-list.js';
import { useNotificationsQuery } from './queries.js';

/**
 * The list behind the bell of the shell.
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
}: {
  unread: number;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={NOTIFICATION_COPY.bell(unread)}
      onClick={onClick}
      className="relative flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-control border border-border bg-surface text-text outline-hidden hover:brightness-[0.94] focus-visible:shadow-halo-button md:size-9.5 dark:hover:brightness-[1.08]"
    >
      <Bell aria-hidden="true" className="size-[17px]" strokeWidth={2} />
      {unread > 0 ? (
        // A 7px dot with a ring of the button's ground.
        <span
          aria-hidden="true"
          className="absolute top-2.5 right-[11px] size-[7px] rounded-full bg-warning shadow-[0_0_0_2px_var(--surface)] md:top-2 md:right-[9px]"
        />
      ) : null}
    </button>
  );
}
