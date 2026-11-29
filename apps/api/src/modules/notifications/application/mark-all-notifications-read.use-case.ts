import { Injectable } from '@nestjs/common';
import type { HouseholdContext } from '../../../common/auth/auth-context';
import { Clock } from '../../../common/clock';
import { DEFAULT_NOTIFICATION_PREFERENCES, hiddenNotificationTypes } from '../domain/notification-preferences';
import { NotificationPreferenceRepository, NotificationRepository } from '../domain/notification.repository';

/**
 * POST /notifications/read-all — marks every notification visible to me (#23) and not hidden by my
 * preferences (#27), created up to now, as read for me only. Returns how many changed.
 */
@Injectable()
export class MarkAllNotificationsReadUseCase {
  constructor(
    private readonly notifications: NotificationRepository,
    private readonly preferences: NotificationPreferenceRepository,
    private readonly clock: Clock,
  ) {}

  async execute(ctx: HouseholdContext): Promise<number> {
    const prefs = (await this.preferences.find(ctx.userId)) ?? DEFAULT_NOTIFICATION_PREFERENCES;
    return this.notifications.markAllRead(ctx.householdId, ctx.userId, hiddenNotificationTypes(prefs), this.clock.now());
  }
}
