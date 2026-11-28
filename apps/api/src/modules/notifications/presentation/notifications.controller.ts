import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Put, Query } from '@nestjs/common';
import {
  listNotificationsQuerySchema,
  updateNotificationPreferencesSchema,
  z,
  type ListNotificationsQuery as ListNotificationsInput,
  type MarkAllNotificationsReadResponse,
  type NotificationListResponse,
  type NotificationPreferences,
  type UnreadNotificationCountResponse,
  type UpdateNotificationPreferencesInput,
} from '@tandem/shared';
import type { HouseholdContext } from '../../../common/auth/auth-context';
import { CurrentHousehold } from '../../../common/auth/auth.decorators';
import { ZodValidationPipe } from '../../../common/zod-validation.pipe';
import { GetNotificationPreferencesUseCase } from '../application/get-notification-preferences.use-case';
import { ListNotificationsQuery } from '../application/list-notifications.query';
import { MarkAllNotificationsReadUseCase } from '../application/mark-all-notifications-read.use-case';
import { MarkNotificationReadUseCase } from '../application/mark-notification-read.use-case';
import { UnreadNotificationCountQuery } from '../application/unread-notification-count.query';
import { UpdateNotificationPreferencesUseCase } from '../application/update-notification-preferences.use-case';

const idParamSchema = z.string().min(1).max(64);

@Controller('notifications')
export class NotificationsController {
  constructor(
    private readonly listNotifications: ListNotificationsQuery,
    private readonly unreadCount: UnreadNotificationCountQuery,
    private readonly markRead: MarkNotificationReadUseCase,
    private readonly markAllRead: MarkAllNotificationsReadUseCase,
    private readonly getPreferences: GetNotificationPreferencesUseCase,
    private readonly updatePreferences: UpdateNotificationPreferencesUseCase,
  ) {}

  @Get()
  list(
    @CurrentHousehold() ctx: HouseholdContext,
    @Query(new ZodValidationPipe(listNotificationsQuerySchema)) query: ListNotificationsInput,
  ): Promise<NotificationListResponse> {
    return this.listNotifications.execute(ctx, query);
  }

  @Get('unread-count')
  count(@CurrentHousehold() ctx: HouseholdContext): Promise<UnreadNotificationCountResponse> {
    return this.unreadCount.execute(ctx);
  }

  @Post('read-all')
  @HttpCode(HttpStatus.OK)
  async readAll(@CurrentHousehold() ctx: HouseholdContext): Promise<MarkAllNotificationsReadResponse> {
    return { updated: await this.markAllRead.execute(ctx) };
  }

  @Get('preferences')
  preferences(@CurrentHousehold() ctx: HouseholdContext): Promise<NotificationPreferences> {
    return this.getPreferences.execute(ctx);
  }

  @Put('preferences')
  savePreferences(
    @CurrentHousehold() ctx: HouseholdContext,
    @Body(new ZodValidationPipe(updateNotificationPreferencesSchema)) body: UpdateNotificationPreferencesInput,
  ): Promise<NotificationPreferences> {
    return this.updatePreferences.execute(ctx, body);
  }

  @Post(':id/read')
  @HttpCode(HttpStatus.NO_CONTENT)
  async read(
    @CurrentHousehold() ctx: HouseholdContext,
    @Param('id', new ZodValidationPipe(idParamSchema)) id: string,
  ): Promise<void> {
    await this.markRead.execute(ctx, id);
  }
}
