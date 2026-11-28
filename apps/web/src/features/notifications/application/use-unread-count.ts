import { useQuery } from '@tanstack/react-query';
import { notificationKeys } from '@/features/notifications/application/notification-keys';
import { getUnreadCount } from '@/features/notifications/infrastructure/notifications-api';

/** How often the badge checks for a partner's new alerts while the tab is visible (lead ruling, PO #30). */
export const UNREAD_COUNT_POLL_MS = 60_000;

/**
 * My unread count for the header bell and sidebar badge. Refreshes on window focus (default),
 * every 60 s while the tab is visible, and whenever a mutation invalidates `notifications`.
 */
export function useUnreadCount() {
  return useQuery({
    queryKey: notificationKeys.unreadCount(),
    queryFn: getUnreadCount,
    refetchInterval: UNREAD_COUNT_POLL_MS,
    refetchIntervalInBackground: false,
    select: (data) => data.count,
  });
}
