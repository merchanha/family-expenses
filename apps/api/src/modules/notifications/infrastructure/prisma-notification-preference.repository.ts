import { Injectable } from '@nestjs/common';
import type { NotificationPreferences } from '@tandem/shared';
import { PrismaService } from '../../../prisma/prisma.service';
import { NotificationPreferenceRepository } from '../domain/notification.repository';

const select = { budgetAlerts: true, spendingIncreaseAlerts: true, goalAlerts: true } as const;

@Injectable()
export class PrismaNotificationPreferenceRepository extends NotificationPreferenceRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  find(userId: string): Promise<NotificationPreferences | null> {
    return this.prisma.notificationPreference.findUnique({ where: { userId }, select });
  }

  save(userId: string, prefs: NotificationPreferences): Promise<NotificationPreferences> {
    return this.prisma.notificationPreference.upsert({
      where: { userId },
      create: { userId, ...prefs },
      update: prefs,
      select,
    });
  }
}
