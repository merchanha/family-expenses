import {
  markAllNotificationsReadResponseSchema,
  notificationListResponseSchema,
  notificationPreferencesSchema,
  unreadNotificationCountResponseSchema,
  type MarkAllNotificationsReadResponse,
  type NotificationFilter,
  type NotificationListResponse,
  type NotificationPreferences,
  type UnreadNotificationCountResponse,
  type UpdateNotificationPreferencesInput,
} from '@tandem/shared';
import { api } from '@/lib/api';

/** Page size for the notifications center (PO #30). */
export const NOTIFICATIONS_PAGE_SIZE = 20;

/** GET /notifications — newest first, cursor-paginated, filtered on the server (PO #28). */
export function listNotifications(filter: NotificationFilter, cursor: string | null): Promise<NotificationListResponse> {
  return api.get('/notifications', {
    schema: notificationListResponseSchema,
    query: { filter, limit: NOTIFICATIONS_PAGE_SIZE, ...(cursor ? { cursor } : {}) },
  });
}

export function getUnreadCount(): Promise<UnreadNotificationCountResponse> {
  return api.get('/notifications/unread-count', { schema: unreadNotificationCountResponseSchema });
}

/** POST /notifications/:id/read — idempotent, 204. */
export function markNotificationRead(id: string): Promise<void> {
  return api.post(`/notifications/${encodeURIComponent(id)}/read`);
}

export function markAllNotificationsRead(): Promise<MarkAllNotificationsReadResponse> {
  return api.post('/notifications/read-all', undefined, { schema: markAllNotificationsReadResponseSchema });
}

export function getAlertPreferences(): Promise<NotificationPreferences> {
  return api.get('/notifications/preferences', { schema: notificationPreferencesSchema });
}

export function updateAlertPreferences(input: UpdateNotificationPreferencesInput): Promise<NotificationPreferences> {
  return api.put('/notifications/preferences', input, { schema: notificationPreferencesSchema });
}
