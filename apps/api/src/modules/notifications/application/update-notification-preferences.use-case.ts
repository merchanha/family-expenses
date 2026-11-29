import { Injectable } from '@nestjs/common';
import type { NotificationPreferences, UpdateNotificationPreferencesInput } from '@tandem/shared';
import type { HouseholdContext } from '../../../common/auth/auth-context';
import { NotificationPreferenceRepository } from '../domain/notification.repository';

/** PUT /notifications/preferences — per user; hides types, never stops creation (#27). */
@Injectable()
export class UpdateNotificationPreferencesUseCase {
  constructor(private readonly preferences: NotificationPreferenceRepository) {}

  execute(ctx: HouseholdContext, input: UpdateNotificationPreferencesInput): Promise<NotificationPreferences> {
    return this.preferences.save(ctx.userId, {
      budgetAlerts: input.budgetAlerts,
      spendingIncreaseAlerts: input.spendingIncreaseAlerts,
      goalAlerts: input.goalAlerts,
    });
  }
}
