/** The bell of the shell (ADR-038, ADR-047). */
import { cn, useCopy } from '@fintrack/ui';
import { Bell } from 'lucide-react';
import { useState } from 'react';
import { useActiveWorkspace } from '../lib/workspace.js';
import { FormOverlay } from '../shell/form-overlay.js';
import { NOTIFICATION_COPY } from './copy.js';
import { NotificationList } from './notification-list.js';
import { useNotificationsQuery } from './queries.js';

/**
 * The list behind the bell of the shell.
 */
export function useNotificationCenter() {
  const { userId, workspaceId, timezone } = useActiveWorkspace();
  const unread = useNotificationsQuery(userId, workspaceId).data?.unread ?? 0;
  const [open, setOpen] = useState(false);
  const copy = useCopy(NOTIFICATION_COPY);

  const overlay = (
    <FormOverlay
      open={open}
      onOpenChange={setOpen}
      title={copy.title}
      hint={copy.description}
      description={copy.description}
    >
      {userId && workspaceId ? (
        <NotificationList
          userId={userId}
          workspaceId={workspaceId}
          timezone={timezone}
          onLeave={() => setOpen(false)}
        />
      ) : null}
    </FormOverlay>
  );

  return { unread, open: () => setOpen(true), overlay };
}

/**
 * Where a bell stands: a phone header, the band of the phone overview, the
 * sidebar row, or the rail (ADR-084).
 */
export type BellLook = 'header' | 'band' | 'sidebar' | 'rail';

const LOOKS: Record<BellLook, { button: string; icon: string; dot: string }> = {
  header: {
    button:
      'size-11 rounded-control border border-border bg-surface text-text hover:brightness-[0.94] md:size-9.5 dark:hover:brightness-[1.08]',
    icon: 'size-[17px]',
    dot: 'top-2.5 right-[11px] shadow-[0_0_0_2px_var(--surface)] md:top-2 md:right-[9px]',
  },
  band: {
    button:
      'size-11 rounded-[12px] bg-band-fill text-on-band hover:brightness-[0.94] dark:hover:brightness-[1.08]',
    icon: 'size-[19px]',
    dot: 'top-[11px] right-3 shadow-[0_0_0_2px_var(--band)]',
  },
  sidebar: {
    button:
      'size-9 rounded-control border border-border bg-surface text-text hover:bg-surface-2',
    icon: 'size-[17px]',
    dot: 'top-2 right-2 shadow-[0_0_0_2px_var(--surface)]',
  },
  // The look of the rail's entries.
  rail: {
    button: 'h-10 w-11 rounded-control text-text-2 hover:bg-surface-2',
    icon: 'size-[19px]',
    dot: 'top-2 right-3 shadow-[0_0_0_2px_var(--surface)]',
  },
};

export function BellButton({
  unread,
  onClick,
  look = 'header',
}: {
  unread: number;
  onClick: () => void;
  look?: BellLook;
}) {
  const copy = useCopy(NOTIFICATION_COPY);
  const name = copy.bell(unread);
  const { button, icon, dot } = LOOKS[look];
  return (
    <button
      type="button"
      aria-label={name}
      // The rail shows no name beside its icons.
      title={look === 'rail' ? name : undefined}
      onClick={onClick}
      className={cn(
        'relative flex shrink-0 cursor-pointer items-center justify-center outline-hidden focus-visible:shadow-halo-button',
        button,
      )}
    >
      <Bell aria-hidden="true" className={icon} strokeWidth={2} />
      {unread > 0 ? (
        // A 7px dot with a ring of the ground behind it.
        <span
          aria-hidden="true"
          className={cn('absolute size-[7px] rounded-full bg-warning', dot)}
        />
      ) : null}
    </button>
  );
}
