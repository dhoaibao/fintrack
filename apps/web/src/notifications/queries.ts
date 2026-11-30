import { useQuery } from '@tanstack/react-query';
import { fetchNotifications, fetchNotificationSettings } from '../lib/api.js';

/** The run that makes notifications is hourly, so this is often enough. */
const REFRESH_MS = 5 * 60_000;

const keyOf = (userId: string, workspaceId: string, what: string) =>
  ['user', userId, 'workspaces', workspaceId, what] as const;

export const notificationsQueryKey = (userId: string, workspaceId: string) =>
  keyOf(userId, workspaceId, 'notifications');

export const notificationSettingsQueryKey = (
  userId: string,
  workspaceId: string,
) => keyOf(userId, workspaceId, 'notification-settings');

export function useNotificationsQuery(
  userId: string | null,
  workspaceId: string | null,
) {
  return useQuery({
    queryKey:
      userId && workspaceId
        ? notificationsQueryKey(userId, workspaceId)
        : ['notifications', 'idle'],
    queryFn: ({ signal }) => fetchNotifications(workspaceId!, { signal }),
    enabled: userId !== null && workspaceId !== null,
    refetchInterval: REFRESH_MS,
    refetchOnWindowFocus: true,
  });
}

export function useNotificationSettingsQuery(
  userId: string | null,
  workspaceId: string | null,
) {
  return useQuery({
    queryKey:
      userId && workspaceId
        ? notificationSettingsQueryKey(userId, workspaceId)
        : ['notification-settings', 'idle'],
    queryFn: ({ signal }) =>
      fetchNotificationSettings(workspaceId!, { signal }),
    enabled: userId !== null && workspaceId !== null,
    // The same member may switch them on another device, and a change sends
    // both switches of a type, so a screen left open reads them again.
    staleTime: 0,
    refetchOnWindowFocus: true,
  });
}
