import {
  DEFAULT_LANGUAGE,
  LANGUAGES,
  languageSchema,
  type Language,
} from '@fintrack/shared';
import { Logger } from '@nestjs/common';
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { getOAuthState } from 'better-auth/api';
import { admin } from 'better-auth/plugins';
import { eq } from 'drizzle-orm';
import { describeForLog } from '../common/errors/describe-for-log.js';
import type { AuthEnv } from '../config/env.js';
import type { Db } from '../database/types.js';
import type { EmailSender } from '../notification/email-sender.js';
import { buildPasswordResetEmail } from '../notification/password-reset-email.js';
import { buildVerificationEmail } from '../notification/verification-email.js';
import type { WorkspaceService } from '../workspace/workspace.service.js';
import { adminOriginLimits } from './admin-origin.js';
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

/** What a disabled user is told at sign-in; the web app shows the same. */
const BANNED_MESSAGE =
  'Tài khoản của bạn đã bị vô hiệu hóa. Vui lòng liên hệ quản trị viên.';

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

  const mainAppOrigins = Array.from(
    new Set([env.BETTER_AUTH_URL, ...env.TRUSTED_ORIGINS]),
  );
  // Google returns to BETTER_AUTH_URL, so the admin app cannot sign in with it:
  // the Google hooks take the main app's origins alone (ADR-089).
  const trustedOrigins = env.ADMIN_ORIGIN
    ? [...mainAppOrigins, env.ADMIN_ORIGIN]
    : mainAppOrigins;

  // For its columns and its refusal of a banned user's sessions only. Its HTTP
  // routes are all closed below: the admin routes are our own (ADR-089).
  const adminPlugin = admin({ bannedUserMessage: BANNED_MESSAGE });

  async function accountOf(userId: string) {
    const [row] = await db
      .select({ banned: users.banned, language: users.language })
      .from(users)
      .where(eq(users.id, userId));
    return row;
  }

  /** A disabled user is sent no email and gets no Google link (ADR-087). */
  async function isDisabled(userId: string): Promise<boolean> {
    return (await accountOf(userId))?.banned ?? false;
  }

  /**
   * The language of an email (ADR-090): the stored one, else the one Better
   * Auth holds for a user whose row is not there to read yet.
   */
  function emailLanguage(stored: Language | undefined, user: object): Language {
    const given = languageSchema.safeParse(
      stored ?? ('language' in user ? user.language : undefined),
    );
    return given.success ? given.data : DEFAULT_LANGUAGE;
  }

  return betterAuth({
    baseURL: env.BETTER_AUTH_URL,
    basePath: '/api/auth',
    secret: env.BETTER_AUTH_SECRET,
    trustedOrigins,
    disabledPaths: [
      '/link-social',
      '/unlink-account',
      // Taken from the plugin, so that an upgrade cannot leave a new one open.
      ...Object.values(adminPlugin.endpoints).map((endpoint) => endpoint.path),
    ],
    plugins: [
      adminPlugin,
      adminOriginLimits(env.ADMIN_ORIGIN, env.BETTER_AUTH_URL),
    ],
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
      before: googleSignInOrigin(mainAppOrigins),
      after: googleCallbackErrors(env.BETTER_AUTH_URL, mainAppOrigins),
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
    user: {
      additionalFields: {
        // Sent by an email sign-up and by update-user (ADR-090).
        language: {
          type: [...LANGUAGES],
          required: false,
          defaultValue: DEFAULT_LANGUAGE,
          input: true,
          validator: { input: languageSchema },
        },
      },
    },
    emailAndPassword: {
      enabled: true,
      requireEmailVerification: true,
      resetPasswordTokenExpiresIn: RESET_LINK_SECONDS,
      revokeSessionsOnPasswordReset: true,
      // The answer to a sign-up with a used address. Without the plugin's
      // fields it would differ from a new one and tell that the account exists.
      customSyntheticUser: ({ coreFields, additionalFields, id }) => ({
        ...coreFields,
        role: 'user',
        banned: false,
        banReason: null,
        banExpires: null,
        language: DEFAULT_LANGUAGE,
        ...additionalFields,
        id,
      }),
      // Not awaited: an unknown address sends nothing, so waiting for the send
      // would tell by the time of the answer which addresses have an account.
      sendResetPassword: ({ user, url }) => {
        void (async () => {
          try {
            // Checked here, after the answer, so that it says nothing.
            const account = await accountOf(user.id);
            if (account?.banned) return;
            await emailSender.send(
              buildPasswordResetEmail(
                user.email,
                url,
                env.BETTER_AUTH_URL,
                undefined,
                emailLanguage(account?.language, user),
              ),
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
          const account = await accountOf(user.id);
          if (account?.banned) return;
          await emailSender.send(
            buildVerificationEmail(
              user.email,
              url,
              env.BETTER_AUTH_URL,
              undefined,
              emailLanguage(account?.language, user),
            ),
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
            // Better Auth's own hook does abort on false; the report in
            // docs/references is about the Nest module's wrapper.
            if (await isDisabled(account.userId)) return false;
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
          // A Google sign-up has no body of its own: the language it was
          // started with comes back in the OAuth state. That part of the state
          // is the client's, so only a known language is taken from it.
          before: async (user, context) => {
            if (!context) return;
            const state = await getOAuthState();
            const chosen = languageSchema.safeParse(state?.['language']);
            if (!chosen.success) return;
            return { data: { ...user, language: chosen.data } };
          },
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
