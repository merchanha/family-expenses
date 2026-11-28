import { Injectable } from '@nestjs/common';
import type { HouseholdContext } from '../../../common/auth/auth-context';
import { Clock } from '../../../common/clock';
import { NotificationNotFoundError } from '../domain/notification.errors';
import { NotificationRepository } from '../domain/notification.repository';

/** POST /notifications/:id/read — per-user read state (decision #22), idempotent. */
@Injectable()
export class MarkNotificationReadUseCase {
  constructor(
    private readonly notifications: NotificationRepository,
    private readonly clock: Clock,
  ) {}

  async execute(ctx: HouseholdContext, notificationId: string): Promise<void> {
    if (!(await this.notifications.isVisible(ctx.householdId, ctx.userId, notificationId))) throw new NotificationNotFoundError();
    await this.notifications.markRead(notificationId, ctx.userId, this.clock.now());
  }
}
