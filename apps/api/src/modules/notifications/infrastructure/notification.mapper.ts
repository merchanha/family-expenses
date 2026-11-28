import type { Notification as NotificationRow } from '@prisma/client';
import { notificationSchema, type Notification } from '@tandem/shared';

/** Row → response. Parsed with the shared schema so stored metadata always leaves typed. */
export function toNotificationResponse(row: NotificationRow, isRead: boolean): Notification {
  return notificationSchema.parse({
    id: row.id,
    type: row.type,
    title: row.title,
    description: row.description,
    metadata: row.metadata ?? null,
    isRead,
    createdAt: row.createdAt.toISOString(),
  });
}
