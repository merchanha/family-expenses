import type { Prisma } from '@prisma/client';
import type { NotificationType } from '@tandem/shared';

/**
 * Notifications the caller may see (decision #23): my household, addressed to everyone or to me,
 * minus the types my preferences hide (#27).
 */
export function visibleNotificationsWhere(
  householdId: string,
  userId: string,
  hiddenTypes: readonly NotificationType[],
): Prisma.NotificationWhereInput {
  return {
    householdId,
    OR: [{ userId: null }, { userId }],
    ...(hiddenTypes.length > 0 ? { type: { notIn: [...hiddenTypes] } } : {}),
  };
}

/** Not yet read by me (#22). */
export const unreadByWhere = (userId: string): Prisma.NotificationWhereInput => ({ reads: { none: { userId } } });
