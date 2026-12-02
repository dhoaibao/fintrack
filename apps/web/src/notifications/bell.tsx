/** The bell of the shell (ADR-038, ADR-047). */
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
  band = false,
}: {
  unread: number;
  onClick: () => void;
  /** On the header band of a phone. */
  band?: boolean;
}) {
  return (
    <button
      type="button"
      aria-label={NOTIFICATION_COPY.bell(unread)}
      onClick={onClick}
      className={cn(
        'relative flex size-11 shrink-0 cursor-pointer items-center justify-center outline-hidden hover:brightness-[0.94] focus-visible:shadow-halo-button dark:hover:brightness-[1.08]',
        band
          ? 'rounded-[12px] bg-band-fill text-on-band'
          : 'rounded-control border border-border bg-surface text-text md:size-9.5',
      )}
    >
      <Bell
        aria-hidden="true"
        className={band ? 'size-[19px]' : 'size-[17px]'}
        strokeWidth={2}
      />
      {unread > 0 ? (
        // A 7px dot with a ring of the ground behind it.
        <span
          aria-hidden="true"
          className={cn(
            'absolute size-[7px] rounded-full bg-warning',
            band
              ? 'top-[11px] right-3 shadow-[0_0_0_2px_var(--band)]'
              : 'top-2.5 right-[11px] shadow-[0_0_0_2px_var(--surface)] md:top-2 md:right-[9px]',
          )}
        />
      ) : null}
    </button>
  );
}
