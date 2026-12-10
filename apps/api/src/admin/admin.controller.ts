import {
  adminDisableUserInputSchema,
  adminUserListQuerySchema,
  adminUserListSchema,
  adminUserSchema,
  type AdminDisableUserInput,
  type AdminUserListQuery,
} from '@fintrack/shared';
import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { z } from 'zod';
import type { AdminAction } from './admin-rules.js';
import { AdminUsersService } from './admin-users.service.js';
import { AdminGuard } from './admin.guard.js';

// Never @OptionalAuth, @AllowAnonymous, or a role decorator of the auth
// package here (docs/references/better-auth-nestjs.md).
@Controller('admin/users')
@UseGuards(AdminGuard)
export class AdminController {
  constructor(private readonly adminUsers: AdminUsersService) {}

  @Get()
  async list(
    @Query({ schema: adminUserListQuerySchema }) query: AdminUserListQuery,
  ) {
    return z.encode(adminUserListSchema, await this.adminUsers.list(query));
  }

  @Get(':userId')
  async get(@Param('userId') userId: string) {
    return z.encode(adminUserSchema, await this.adminUsers.get(userId));
  }

  @Post(':userId/disable')
  @HttpCode(HttpStatus.OK)
  disable(
    @Session() session: UserSession,
    @Param('userId') userId: string,
    @Body({ schema: adminDisableUserInputSchema }) body: AdminDisableUserInput,
  ) {
    return this.act('disable', session, userId, body.reason);
  }

  @Post(':userId/enable')
  @HttpCode(HttpStatus.OK)
  enable(@Session() session: UserSession, @Param('userId') userId: string) {
    return this.act('enable', session, userId);
  }

  @Post(':userId/sign-out-all')
  @HttpCode(HttpStatus.OK)
  signOutAll(@Session() session: UserSession, @Param('userId') userId: string) {
    return this.act('sign-out-all', session, userId);
  }

  @Post(':userId/grant-admin')
  @HttpCode(HttpStatus.OK)
  grantAdmin(@Session() session: UserSession, @Param('userId') userId: string) {
    return this.act('grant-admin', session, userId);
  }

  @Post(':userId/revoke-admin')
  @HttpCode(HttpStatus.OK)
  revokeAdmin(
    @Session() session: UserSession,
    @Param('userId') userId: string,
  ) {
    return this.act('revoke-admin', session, userId);
  }

  /** Answers the account as it is after the action. */
  private async act(
    action: AdminAction,
    session: UserSession,
    userId: string,
    reason: string | null = null,
  ) {
    await this.adminUsers.act(action, session.user.id, userId, reason);
    return z.encode(adminUserSchema, await this.adminUsers.get(userId));
  }
}
