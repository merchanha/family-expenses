import { useMutation, useQueryClient, type InfiniteData } from '@tanstack/react-query';
import type { NotificationListResponse, UnreadNotificationCountResponse } from '@tandem/shared';
import { notificationKeys } from '@/features/notifications/application/notification-keys';
import { markNotificationRead } from '@/features/notifications/infrastructure/notifications-api';

type ListData = InfiniteData<NotificationListResponse, string | null>;

/**
 * Marks one notification read. Optimistic (a trivial toggle, apps/web/CLAUDE.md §6): the dot and
 * the badge update at once, and the server state is refetched afterwards either way.
 */
export function useMarkNotificationRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => markNotificationRead(id),
    onMutate: async (id) => {
      await Promise.all([
        queryClient.cancelQueries({ queryKey: notificationKeys.lists() }),
        queryClient.cancelQueries({ queryKey: notificationKeys.unreadCount() }),
      ]);
      const lists = queryClient.getQueriesData<ListData>({ queryKey: notificationKeys.lists() });
      const count = queryClient.getQueryData<UnreadNotificationCountResponse>(notificationKeys.unreadCount());
      let wasUnread = false;
      queryClient.setQueriesData<ListData>({ queryKey: notificationKeys.lists() }, (data) =>
        data && {
          ...data,
          pages: data.pages.map((page) => ({
            ...page,
            items: page.items.map((n) => {
              if (n.id !== id || n.isRead) return n;
              wasUnread = true;
              return { ...n, isRead: true };
            }),
          })),
        },
      );
      if (count && wasUnread) {
        queryClient.setQueryData<UnreadNotificationCountResponse>(notificationKeys.unreadCount(), { count: Math.max(0, count.count - 1) });
      }
      return { lists, count };
    },
    onError: (_error, _id, context) => {
      context?.lists.forEach(([key, data]) => queryClient.setQueryData(key, data));
      if (context?.count) queryClient.setQueryData(notificationKeys.unreadCount(), context.count);
    },
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: notificationKeys.lists() }),
        queryClient.invalidateQueries({ queryKey: notificationKeys.unreadCount() }),
      ]),
  });
}
