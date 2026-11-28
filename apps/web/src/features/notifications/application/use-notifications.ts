import { keepPreviousData, useInfiniteQuery } from '@tanstack/react-query';
import type { NotificationFilter } from '@tandem/shared';
import { notificationKeys } from '@/features/notifications/application/notification-keys';
import { listNotifications } from '@/features/notifications/infrastructure/notifications-api';

/** The notifications list for a filter, 20 per page with "Load more" (PO #30). */
export function useNotifications(filter: NotificationFilter) {
  return useInfiniteQuery({
    queryKey: notificationKeys.list(filter),
    queryFn: ({ pageParam }) => listNotifications(filter, pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    placeholderData: keepPreviousData,
  });
}
