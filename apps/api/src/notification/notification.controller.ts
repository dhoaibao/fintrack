import {
  notificationListSchema,
  notificationSettingsSchema,
  notificationTypeSchema,
  updateNotificationSettingInputSchema,
  type UpdateNotificationSettingInput,
} from '@fintrack/shared';
import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Param,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { z } from 'zod';
import { WorkspaceGuard } from '../workspace/workspace.guard.js';
import { NotificationCenterService } from './notification-center.service.js';

/** Every member reads and switches their own, and nobody else's (ADR-038). */
@Controller('workspaces/:workspaceId')
@UseGuards(WorkspaceGuard)
export class NotificationController {
  constructor(private readonly center: NotificationCenterService) {}

  @Get('notifications')
  async list(
    @Session() session: UserSession,
    @Param('workspaceId') workspaceId: string,
  ) {
    return z.encode(
      notificationListSchema,
      await this.center.list(workspaceId, session.user.id),
    );
  }

  @Post('notifications/read')
  @HttpCode(HttpStatus.OK)
  async read(
    @Session() session: UserSession,
    @Param('workspaceId') workspaceId: string,
  ) {
    return z.encode(
      notificationListSchema,
      await this.center.markAllRead(workspaceId, session.user.id),
    );
  }

  @Get('notification-settings')
  async settings(
    @Session() session: UserSession,
    @Param('workspaceId') workspaceId: string,
  ) {
    return z.encode(
      notificationSettingsSchema,
      await this.center.settings(workspaceId, session.user.id),
    );
  }

  @Put('notification-settings/:type')
  async setSetting(
    @Session() session: UserSession,
    @Param('workspaceId') workspaceId: string,
    @Param('type') type: string,
    @Body({ schema: updateNotificationSettingInputSchema })
    body: UpdateNotificationSettingInput,
  ) {
    const known = notificationTypeSchema.safeParse(type);
    if (!known.success) throw new NotFoundException();
    return z.encode(
      notificationSettingsSchema,
      await this.center.setSetting(
        workspaceId,
        session.user.id,
        known.data,
        body,
      ),
    );
  }
}
