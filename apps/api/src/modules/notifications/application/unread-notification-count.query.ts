import { Injectable } from '@nestjs/common';
import type { UnreadNotificationCountResponse } from '@tandem/shared';
import type { HouseholdContext } from '../../../common/auth/auth-context';
import { PrismaService } from '../../../prisma/prisma.service';
import { DEFAULT_NOTIFICATION_PREFERENCES, hiddenNotificationTypes } from '../domain/notification-preferences';
import { unreadByWhere, visibleNotificationsWhere } from '../infrastructure/notification-visibility';

/** GET /notifications/unread-count — unread for me, excluding the types I turned off (#22, #27). */
@Injectable()
export class UnreadNotificationCountQuery {
  constructor(private readonly prisma: PrismaService) {}

  async execute(ctx: HouseholdContext): Promise<UnreadNotificationCountResponse> {
    const prefs = (await this.prisma.notificationPreference.findUnique({ where: { userId: ctx.userId } })) ?? DEFAULT_NOTIFICATION_PREFERENCES;
    const count = await this.prisma.notification.count({
      where: { AND: [visibleNotificationsWhere(ctx.householdId, ctx.userId, hiddenNotificationTypes(prefs)), unreadByWhere(ctx.userId)] },
    });
    return { count };
  }
}
