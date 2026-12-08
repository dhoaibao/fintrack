import { Logger } from '@nestjs/common';
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { describeForLog } from '../common/errors/describe-for-log.js';
import type { AuthEnv } from '../config/env.js';
import type { Db } from '../database/types.js';
import type { EmailSender } from '../notification/email-sender.js';
import { buildPasswordResetEmail } from '../notification/password-reset-email.js';
import { buildVerificationEmail } from '../notification/verification-email.js';
import type { WorkspaceService } from '../workspace/workspace.service.js';
import {
  accounts,
  rateLimits,
  sessions,
  users,
  verifications,
} from './auth.schema.js';
import {
  googleCallbackErrors,
  googleOptions,
  googleSignInOrigin,
} from './google-oauth.js';

/** How long the link of a password reset lives. */
const RESET_LINK_SECONDS = 30 * 60;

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
    disabledPaths: ['/link-social', '/unlink-account'],
    socialProviders: env.google
      ? { google: googleOptions(env.google.clientId, env.google.clientSecret) }
      : {},
    account: {
      updateAccountOnSignIn: false,
      accountLinking: {
        enabled: true,
        requireLocalEmailVerified: true,
        trustedProviders: [],
      },
    },
    hooks: {
      before: googleSignInOrigin(trustedOrigins),
      after: googleCallbackErrors(env.BETTER_AUTH_URL, trustedOrigins),
    },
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
      resetPasswordTokenExpiresIn: RESET_LINK_SECONDS,
      revokeSessionsOnPasswordReset: true,
      // Not awaited: an unknown address sends nothing, so waiting for the send
      // would tell by the time of the answer which addresses have an account.
      sendResetPassword: ({ user, url }) => {
        void (async () => {
          try {
            await emailSender.send(
              buildPasswordResetEmail(user.email, url, env.BETTER_AUTH_URL),
            );
          } catch (error) {
            // Described without its message, which could quote the link.
            logger.error(describeForLog(error));
          }
        })();
        return Promise.resolve();
      },
    },
    emailVerification: {
      sendOnSignUp: true,
      autoSignInAfterVerification: true,
      sendVerificationEmail: async ({ user, url }) => {
        try {
          await emailSender.send(
            buildVerificationEmail(user.email, url, env.BETTER_AUTH_URL),
          );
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
        // Set here, so that the limit does not hang on a default of the library.
        '/request-password-reset': { window: 60, max: 3 },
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
      account: {
        create: {
          before: async (account) => {
            if (account.providerId !== 'google') return;
            // The Google identity is sufficient; FinTrack never calls Google APIs.
            return {
              data: {
                ...account,
                accessToken: null,
                refreshToken: null,
                idToken: null,
                accessTokenExpiresAt: null,
                refreshTokenExpiresAt: null,
              },
            };
          },
        },
      },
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
