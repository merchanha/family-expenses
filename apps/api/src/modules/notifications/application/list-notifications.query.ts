import { BadRequestException, Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { ApiErrorCode, type ListNotificationsQuery as ListNotificationsInput, type NotificationListResponse } from '@tandem/shared';
import type { HouseholdContext } from '../../../common/auth/auth-context';
import { PrismaService } from '../../../prisma/prisma.service';
import { DEFAULT_NOTIFICATION_PREFERENCES, hiddenNotificationTypes } from '../domain/notification-preferences';
import { decodeNotificationCursor, encodeNotificationCursor, type NotificationCursor } from '../infrastructure/notification-cursor';
import { unreadByWhere, visibleNotificationsWhere } from '../infrastructure/notification-visibility';
import { toNotificationResponse } from '../infrastructure/notification.mapper';

/**
 * GET /notifications — what I can see (#23) minus the types I turned off (#27), with the server-side
 * filter, newest first (createdAt desc, id desc) and keyset pagination (#28). isRead is mine (#22).
 */
@Injectable()
export class ListNotificationsQuery {
  constructor(private readonly prisma: PrismaService) {}

  async execute(ctx: HouseholdContext, input: ListNotificationsInput): Promise<NotificationListResponse> {
    const cursor = input.cursor !== undefined ? decodeNotificationCursor(input.cursor) : null;
    if (input.cursor !== undefined && !cursor) {
      throw new BadRequestException({ message: 'Invalid cursor', error: ApiErrorCode.INVALID_CURSOR });
    }
    const prefs = (await this.prisma.notificationPreference.findUnique({ where: { userId: ctx.userId } })) ?? DEFAULT_NOTIFICATION_PREFERENCES;
    const and: Prisma.NotificationWhereInput[] = [visibleNotificationsWhere(ctx.householdId, ctx.userId, hiddenNotificationTypes(prefs))];
    if (input.filter === 'UNREAD') and.push(unreadByWhere(ctx.userId));
    else if (input.filter !== 'ALL') and.push({ type: input.filter });
    if (cursor) and.push(afterCursor(cursor));

    const rows = await this.prisma.notification.findMany({
      where: { AND: and },
      include: { reads: { where: { userId: ctx.userId }, select: { userId: true } } },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: input.limit + 1,
    });
    const page = rows.slice(0, input.limit);
    const last = page[page.length - 1];
    return {
      items: page.map(({ reads, ...row }) => toNotificationResponse(row, reads.length > 0)),
      nextCursor: rows.length > input.limit && last ? encodeNotificationCursor({ createdAt: last.createdAt, id: last.id }) : null,
    };
  }
}

/** Rows strictly after the cursor in (createdAt desc, id desc) order. */
function afterCursor(c: NotificationCursor): Prisma.NotificationWhereInput {
  return { OR: [{ createdAt: { lt: c.createdAt } }, { createdAt: c.createdAt, id: { lt: c.id } }] };
}
