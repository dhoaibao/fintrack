import { Logger } from '@nestjs/common';
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { describeForLog } from '../common/errors/describe-for-log.js';
import type { AuthEnv } from '../config/env.js';
import type { Db } from '../database/types.js';
import type { EmailSender } from '../notification/email-sender.js';
import { buildVerificationEmail } from '../notification/verification-email.js';
import type { WorkspaceService } from '../workspace/workspace.service.js';
import {
  accounts,
  rateLimits,
  sessions,
  users,
  verifications,
} from './auth.schema.js';

export interface CreateAuthDependencies {
  db: Db;
  env: AuthEnv;
  emailSender: EmailSender;
  workspaceService: WorkspaceService;
}

export function createAuth({
  db,
  env,
  emailSender,
  workspaceService,
}: CreateAuthDependencies) {
  const logger = new Logger('Auth');

  const trustedOrigins = Array.from(
    new Set([env.BETTER_AUTH_URL, ...env.TRUSTED_ORIGINS]),
  );

  return betterAuth({
    baseURL: env.BETTER_AUTH_URL,
    basePath: '/api/auth',
    secret: env.BETTER_AUTH_SECRET,
    trustedOrigins,
    database: drizzleAdapter(db, {
      provider: 'pg',
      usePlural: true,
      camelCase: false,
      schema: {
        users,
        sessions,
        accounts,
        verifications,
        rateLimits,
      },
    }),
    emailAndPassword: {
      enabled: true,
      requireEmailVerification: true,
    },
    emailVerification: {
      sendOnSignUp: true,
      autoSignInAfterVerification: true,
      sendVerificationEmail: async ({ user, url }) => {
        try {
          await emailSender.send(buildVerificationEmail(user.email, url));
        } catch (error) {
          logger.error(describeForLog(error));
        }
      },
    },
    rateLimit: {
      enabled: true,
      storage: 'database',
      customRules: {
        '/ok': false,
      },
    },
    advanced: {
      disableOriginCheck: false,
      database: {
        generateId: 'uuid',
      },
      ipAddress: {
        ipAddressHeaders: ['x-forwarded-for'],
      },
    },
    databaseHooks: {
      user: {
        create: {
          after: async (user) => {
            try {
              await workspaceService.ensurePersonalWorkspace(user.id);
            } catch (error) {
              logger.error(describeForLog(error));
            }
          },
        },
      },
    },
  });
}

export type AuthInstance = ReturnType<typeof createAuth>;
