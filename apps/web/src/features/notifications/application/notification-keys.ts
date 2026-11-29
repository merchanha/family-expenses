import type { NotificationFilter } from '@tandem/shared';

/**
 * Root is `notifications` so transaction and budget mutations invalidate it by name
 * (invalidate-money-queries.ts, use-budget-mutations.ts).
 */
export const notificationKeys = {
  all: ['notifications'] as const,
  lists: () => [...notificationKeys.all, 'list'] as const,
  list: (filter: NotificationFilter) => [...notificationKeys.lists(), filter] as const,
  unreadCount: () => [...notificationKeys.all, 'unread-count'] as const,
  preferences: () => [...notificationKeys.all, 'preferences'] as const,
};
