import { Module } from '@nestjs/common';
import { AlertEvaluator } from './application/alert-evaluator';
import { GetNotificationPreferencesUseCase } from './application/get-notification-preferences.use-case';
import { ListNotificationsQuery } from './application/list-notifications.query';
import { MarkAllNotificationsReadUseCase } from './application/mark-all-notifications-read.use-case';
import { MarkNotificationReadUseCase } from './application/mark-notification-read.use-case';
import { NotificationAlertEvaluator } from './application/notification-alert-evaluator';
import { UnreadNotificationCountQuery } from './application/unread-notification-count.query';
import { UpdateNotificationPreferencesUseCase } from './application/update-notification-preferences.use-case';
import { AlertFactsReader, NotificationPreferenceRepository, NotificationRepository } from './domain/notification.repository';
import { PrismaAlertFactsReader } from './infrastructure/prisma-alert-facts.reader';
import { PrismaNotificationPreferenceRepository } from './infrastructure/prisma-notification-preference.repository';
import { PrismaNotificationRepository } from './infrastructure/prisma-notification.repository';
import { NotificationsController } from './presentation/notifications.controller';

/** Exports only AlertEvaluator: transactions and budgets call it after their writes (decision #26). */
@Module({
  controllers: [NotificationsController],
  providers: [
    { provide: NotificationRepository, useClass: PrismaNotificationRepository },
    { provide: NotificationPreferenceRepository, useClass: PrismaNotificationPreferenceRepository },
    { provide: AlertFactsReader, useClass: PrismaAlertFactsReader },
    { provide: AlertEvaluator, useClass: NotificationAlertEvaluator },
    ListNotificationsQuery,
    UnreadNotificationCountQuery,
    MarkNotificationReadUseCase,
    MarkAllNotificationsReadUseCase,
    GetNotificationPreferencesUseCase,
    UpdateNotificationPreferencesUseCase,
  ],
  exports: [AlertEvaluator],
})
export class NotificationsModule {}
