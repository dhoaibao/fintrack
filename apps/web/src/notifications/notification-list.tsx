/** The list behind the bell. No artboard draws it (ADR-038). */
import type { Notification, NotificationList as List } from '@fintrack/shared';
import { Button, cn, Skeleton } from '@fintrack/ui';
import { useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { CreditCard, PieChart, Settings } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { DEBT_DETAIL_PATH } from '../debts/path.js';
import { markNotificationsRead } from '../lib/api.js';
import { toFormDateTimeParts } from '../lib/date.js';
import { NOTIFICATION_COPY, rowWords, whenText } from './copy.js';
import { NOTIFICATION_SETTINGS_PATH } from './path.js';
import { notificationsQueryKey, useNotificationsQuery } from './queries.js';

function unreadIds(list: List | undefined): Set<string> {
  return new Set(
    (list?.notifications ?? []).filter((row) => !row.read).map((row) => row.id),
  );
}

export function NotificationList({
  userId,
  workspaceId,
  timezone,
  onLeave,
}: {
  userId: string;
  workspaceId: string;
  timezone: string;
  /** A row or the settings link was followed. */
  onLeave: () => void;
}) {
  const queryClient = useQueryClient();
  const query = useNotificationsQuery(userId, workspaceId);
  const { refetch } = query;
  // What was unread when the list opened keeps its mark until it closes. The
  // rows already read from the server carry theirs from the first moment.
  const [marked, setMarked] = useState<ReadonlySet<string>>(() =>
    unreadIds(query.data),
  );

  /** Reads the list afresh, then marks all of it read with one request. */
  const openRead = useCallback(async () => {
    const { data } = await refetch();
    if (!data) return;
    setMarked((before) => new Set([...before, ...unreadIds(data)]));
    if (data.unread === 0) return;
    try {
      const after = await markNotificationsRead(workspaceId);
      queryClient.setQueryData(
        notificationsQueryKey(userId, workspaceId),
        after,
      );
    } catch {
      // They stay unread, and the next opening marks them.
    }
  }, [queryClient, refetch, userId, workspaceId]);

  const opened = useRef(false);
  useEffect(() => {
    if (opened.current) return;
    opened.current = true;
    void openRead();
  }, [openRead]);

  const rows = query.data?.notifications;

  return (
    <div className="flex min-h-0 flex-col gap-3">
      {!rows ? (
        query.isError && !query.isFetching ? (
          <div className="flex flex-col items-start gap-3">
            <p role="alert" className="text-body-sm font-semibold">
              {NOTIFICATION_COPY.loadError}
            </p>
            <Button
              variant="secondary"
              onClick={() => void openRead()}
              className="h-11"
            >
              {NOTIFICATION_COPY.retry}
            </Button>
          </div>
        ) : (
          <div role="status" aria-label={NOTIFICATION_COPY.loading}>
            <Skeleton className="h-40 w-full rounded-md" />
          </div>
        )
      ) : rows.length === 0 ? (
        <p className="py-4 text-center text-body-sm text-ink-500">
          {NOTIFICATION_COPY.empty}
        </p>
      ) : (
        <ul
          aria-label={NOTIFICATION_COPY.title}
          className="max-h-[60dvh] overflow-y-auto"
        >
          {rows.map((row) => (
            <Row
              key={row.id}
              row={row}
              unread={marked.has(row.id)}
              timezone={timezone}
              onLeave={onLeave}
            />
          ))}
        </ul>
      )}
      <Link
        to={NOTIFICATION_SETTINGS_PATH}
        onClick={onLeave}
        className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-secondary px-4 text-body-sm font-bold text-secondary-foreground outline-hidden hover:bg-ink-300 focus-visible:shadow-button-ring"
      >
        <Settings aria-hidden="true" className="size-4" strokeWidth={2.2} />
        {NOTIFICATION_COPY.settings}
      </Link>
    </div>
  );
}

const ROW =
  'flex items-start gap-3 rounded-md py-3 outline-hidden focus-visible:shadow-button-ring';

function Row({
  row,
  unread,
  timezone,
  onLeave,
}: {
  row: Notification;
  unread: boolean;
  timezone: string;
  onLeave: () => void;
}) {
  const { payload } = row;
  const words = rowWords(payload);
  const when = toFormDateTimeParts(row.createdAt, timezone);
  const Icon = payload.type === 'jar_alert' ? PieChart : CreditCard;
  const content = (
    <>
      <span
        className={cn(
          'flex size-10 shrink-0 items-center justify-center rounded-full',
          payload.type === 'jar_alert'
            ? 'bg-warning-bg text-warning-fg'
            : 'bg-tint-peach-bg text-tint-peach-fg',
        )}
      >
        <Icon aria-hidden="true" className="size-4.5" strokeWidth={2} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-body-sm font-semibold break-words">
          {words.title}
        </span>
        <span className="text-small text-ink-600">{words.text}</span>
        <span className="text-caption font-medium text-ink-500">
          {whenText(when.date, when.time)}
        </span>
      </span>
      {unread ? (
        <span className="mt-1.5 size-[9px] shrink-0 rounded-full bg-brand-600">
          <span className="sr-only">{NOTIFICATION_COPY.unread}</span>
        </span>
      ) : null}
    </>
  );

  return (
    <li className="border-b-2 border-ink-100 last:border-b-0">
      {payload.type === 'jar_alert' ? (
        <Link to="/budget" onClick={onLeave} className={ROW}>
          {content}
        </Link>
      ) : (
        <Link
          to={DEBT_DETAIL_PATH}
          params={{ debtId: payload.debtId }}
          onClick={onLeave}
          className={ROW}
        >
          {content}
        </Link>
      )}
    </li>
  );
}
