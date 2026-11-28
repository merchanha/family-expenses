import { Injectable } from '@nestjs/common';
import type { NotificationType } from '@tandem/shared';
import { PrismaService } from '../../../prisma/prisma.service';
import { NotificationRepository, type NewHouseholdNotification } from '../domain/notification.repository';

@Injectable()
export class PrismaNotificationRepository extends NotificationRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async existingDedupeKeys(householdId: string, keys: readonly string[]): Promise<string[]> {
    if (keys.length === 0) return [];
    const rows = await this.prisma.notification.findMany({
      where: { householdId, dedupeKey: { in: [...keys] } },
      select: { dedupeKey: true },
    });
    return rows.flatMap((r) => (r.dedupeKey ? [r.dedupeKey] : []));
  }

  /** ON CONFLICT DO NOTHING on (householdId, dedupeKey): a concurrent duplicate is "already sent" (#26). */
  async create(n: NewHouseholdNotification): Promise<boolean> {
    const { count } = await this.prisma.notification.createMany({
      data: [
        {
          householdId: n.householdId,
          userId: null,
          type: n.type,
          title: n.title,
          description: n.description,
          metadata: n.metadata,
          dedupeKey: n.dedupeKey,
        },
      ],
      skipDuplicates: true,
    });
    return count === 1;
  }

  async isVisible(householdId: string, userId: string, notificationId: string): Promise<boolean> {
    const row = await this.prisma.notification.findFirst({
      where: { id: notificationId, householdId, OR: [{ userId: null }, { userId }] },
      select: { id: true },
    });
    return row !== null;
  }

  async markRead(notificationId: string, userId: string, at: Date): Promise<void> {
    await this.prisma.notificationRead.createMany({ data: [{ notificationId, userId, readAt: at }], skipDuplicates: true });
  }

  async markAllRead(householdId: string, userId: string, hiddenTypes: readonly NotificationType[], upTo: Date): Promise<number> {
    // One INSERT … SELECT; ON CONFLICT skips the ones I already read, so the count is "newly read".
    return this.prisma.$executeRaw`
      INSERT INTO "NotificationRead" ("notificationId", "userId", "readAt")
      SELECT n."id", ${userId}, ${upTo}
      FROM "Notification" n
      WHERE n."householdId" = ${householdId}
        AND (n."userId" IS NULL OR n."userId" = ${userId})
        AND n."createdAt" <= ${upTo}
        AND n."type"::text <> ALL(${[...hiddenTypes]}::text[])
      ON CONFLICT ("notificationId", "userId") DO NOTHING`;
  }
}
