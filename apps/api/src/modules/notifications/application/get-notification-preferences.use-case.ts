import { Injectable } from '@nestjs/common';
import type { NotificationPreferences } from '@tandem/shared';
import type { HouseholdContext } from '../../../common/auth/auth-context';
import { DEFAULT_NOTIFICATION_PREFERENCES } from '../domain/notification-preferences';
import { NotificationPreferenceRepository } from '../domain/notification.repository';

/** GET /notifications/preferences — the caller's switches; defaults when never saved (#27). */
@Injectable()
export class GetNotificationPreferencesUseCase {
  constructor(private readonly preferences: NotificationPreferenceRepository) {}

  async execute(ctx: HouseholdContext): Promise<NotificationPreferences> {
    return (await this.preferences.find(ctx.userId)) ?? DEFAULT_NOTIFICATION_PREFERENCES;
  }
}
