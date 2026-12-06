import { Module } from '@nestjs/common';
import { AuthModule as BetterAuthModule } from '@thallesp/nestjs-better-auth';
import { loadAuthEnv } from '../config/env.js';
import { DB } from '../database/tokens.js';
import type { Db } from '../database/types.js';
import {
  EMAIL_SENDER,
  type EmailSender,
} from '../notification/email-sender.js';
import { NotificationModule } from '../notification/notification.module.js';
import { WorkspaceModule } from '../workspace/workspace.module.js';
import { WorkspaceService } from '../workspace/workspace.service.js';
import { AuthConfigController } from './auth-config.controller.js';
import { createAuth } from './auth.js';

@Module({
  controllers: [AuthConfigController],
  imports: [
    BetterAuthModule.forRootAsync({
      imports: [NotificationModule, WorkspaceModule],
      inject: [DB, WorkspaceService, EMAIL_SENDER],
      useFactory: (
        db: Db,
        workspaceService: WorkspaceService,
        emailSender: EmailSender,
      ) => ({
        auth: createAuth({
          db,
          env: loadAuthEnv(),
          emailSender,
          workspaceService,
        }),
        disableTrustedOriginsCors: true,
      }),
    }),
  ],
})
export class AuthModule {}
