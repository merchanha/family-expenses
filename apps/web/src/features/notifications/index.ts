// Public API of the notifications feature. The /notifications route page is lazy-loaded from its module in app/routes.tsx.
export { relativeTime } from '@/features/notifications/domain/notification-display';
export { notificationKeys } from '@/features/notifications/application/notification-keys';
export { useUnreadCount } from '@/features/notifications/application/use-unread-count';
export { NotificationsBell } from '@/features/notifications/presentation/components/notifications-bell';
export { UnreadBadge } from '@/features/notifications/presentation/components/unread-badge';
