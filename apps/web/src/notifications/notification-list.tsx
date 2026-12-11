/** The list behind the bell (ADR-038), as its boards draw it (ADR-055). */
import type { Notification, NotificationList as List } from '@fintrack/shared';
import { Button, Chip, cn, Skeleton, useCopy, useLanguage } from '@fintrack/ui';
import { useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { Bell, CreditCard, PieChart, SlidersHorizontal } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { DEBT_DETAIL_PATH } from '../debts/path.js';
import { markNotificationsRead } from '../lib/api.js';
import { getTodayIsoDate, toFormDateTimeParts } from '../lib/date.js';
import { useOverlayPhone } from '../shell/form-overlay.js';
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
  const copy = useCopy(NOTIFICATION_COPY);
  const queryClient = useQueryClient();
  const query = useNotificationsQuery(userId, workspaceId);
  const phone = useOverlayPhone();
  const [onlyUnread, setOnlyUnread] = useState(false);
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
  // The marks of this opening; the chips count and filter the loaded rows.
  const markedRows = rows?.filter((row) => marked.has(row.id)) ?? [];
  const shown = onlyUnread ? markedRows : rows;
  const today = getTodayIsoDate(timezone);

  return (
    <div className="flex min-h-0 flex-col gap-4">
      <div
        role="group"
        aria-label={copy.filters}
        // Room for the 44px touch areas of a phone, which a sheet would cut.
        className="flex shrink-0 items-center gap-1.5 max-md:pt-1.25"
      >
        <Chip
          selected={!onlyUnread}
          count={rows?.length}
          disabled={!rows}
          onClick={() => setOnlyUnread(false)}
        >
          {copy.all}
        </Chip>
        <Chip
          selected={onlyUnread}
          count={rows ? markedRows.length : undefined}
          disabled={markedRows.length === 0}
          onClick={() => setOnlyUnread(true)}
        >
          {copy.unread}
        </Chip>
      </div>
      {!shown ? (
        query.isError && !query.isFetching ? (
          <div className="flex flex-col items-center gap-3 py-6 text-center">
            <p role="alert" className="text-body font-semibold text-text">
              {copy.loadError}
            </p>
            <Button
              variant="secondary"
              onClick={() => void openRead()}
              className="max-md:h-11"
            >
              {copy.retry}
            </Button>
          </div>
        ) : (
          <div
            role="status"
            aria-label={copy.loading}
            className="flex flex-col"
          >
            {[0, 1, 2].map((row) => (
              <div
                key={row}
                aria-hidden="true"
                className="flex gap-3 border-t border-border py-3.5 first:border-t-0"
              >
                <Skeleton className="size-9 shrink-0 rounded-icon" />
                <div className="flex flex-1 flex-col gap-2">
                  <Skeleton className="h-3.5 w-3/5 rounded-full" />
                  <Skeleton className="h-3 w-4/5 rounded-full" />
                  <Skeleton className="h-3 w-1/4 rounded-full" />
                </div>
              </div>
            ))}
          </div>
        )
      ) : shown.length === 0 ? (
        <div className="flex flex-col items-center gap-2.5 px-4 py-8 text-center">
          <span
            aria-hidden="true"
            className="flex size-13 items-center justify-center rounded-card bg-primary-soft text-primary"
          >
            <Bell className="size-6" strokeWidth={2} />
          </span>
          <h3 className="text-[16px] leading-[23px] font-semibold text-text">
            {copy.empty}
          </h3>
          <p className="max-w-90 text-small leading-5 text-text-muted">
            {copy.emptyLine}
          </p>
        </div>
      ) : (
        <ul
          aria-label={copy.title}
          // A sheet scrolls itself; a dialog keeps its head and end in place.
          className={cn(!phone && 'max-h-[50dvh] overflow-y-auto')}
        >
          {shown.map((row) => (
            <Row
              key={row.id}
              row={row}
              unread={marked.has(row.id)}
              timezone={timezone}
              today={today}
              onLeave={onLeave}
            />
          ))}
        </ul>
      )}
      <div
        className={cn(
          'flex shrink-0',
          !phone && 'border-t border-border pt-4 dark:border-border-strong',
        )}
      >
        <Link
          to={NOTIFICATION_SETTINGS_PATH}
          onClick={onLeave}
          className={cn(
            'inline-flex items-center justify-center gap-2 rounded-control border font-semibold outline-hidden focus-visible:shadow-halo-button',
            phone
              ? 'h-11 w-full border-border bg-surface px-4.5 text-body text-text'
              : 'h-9.5 border-transparent px-3.5 text-small text-text-2 hover:bg-surface-2',
          )}
        >
          {copy.settings}
          <SlidersHorizontal
            aria-hidden="true"
            className="size-4"
            strokeWidth={2.2}
          />
        </Link>
      </div>
    </div>
  );
}

const ROW =
  'flex items-start gap-3 rounded-icon-sm py-3.5 outline-hidden focus-visible:shadow-halo-button';

function Row({
  row,
  unread,
  timezone,
  today,
  onLeave,
}: {
  row: Notification;
  unread: boolean;
  timezone: string;
  today: string;
  onLeave: () => void;
}) {
  const copy = useCopy(NOTIFICATION_COPY);
  const language = useLanguage();
  const { payload } = row;
  const words = rowWords(payload, language);
  const when = toFormDateTimeParts(row.createdAt, timezone);
  const Icon = payload.type === 'jar_alert' ? PieChart : CreditCard;
  const content = (
    <>
      <span
        aria-hidden="true"
        className={cn(
          'flex size-9 shrink-0 items-center justify-center rounded-icon',
          unread ? 'bg-warning-soft text-warning' : 'bg-surface-2 text-text-2',
        )}
      >
        <Icon className="size-[17px]" strokeWidth={2} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span
          className={cn(
            'text-body [overflow-wrap:anywhere] text-text',
            unread ? 'font-bold' : 'font-semibold',
          )}
        >
          {words.title}
        </span>
        <span className="text-small leading-[19px] [overflow-wrap:anywhere] text-text-2">
          {words.text}
        </span>
        <span className="text-caption font-medium text-text-muted">
          {whenText(when.date, when.time, today, language)}
        </span>
      </span>
      {unread ? (
        <span className="mt-1.5 size-2 shrink-0 rounded-full bg-primary">
          <span className="sr-only">{copy.unread}</span>
        </span>
      ) : null}
    </>
  );

  return (
    <li className="border-t border-border first:border-t-0">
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
