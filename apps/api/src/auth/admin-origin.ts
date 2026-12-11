import type { BetterAuthPlugin } from 'better-auth';
import { APIError, createAuthMiddleware } from 'better-auth/api';

/** All that the admin app asks of the auth routes (ADR-089). */
const SERVED_TO_ADMIN_APP = ['/sign-in/email', '/sign-out', '/get-session'];

/** The routes that mail a link, and so could point one at the admin app. */
const MAILS_A_LINK = [
  '/sign-up/email',
  '/request-password-reset',
  '/send-verification-email',
];

/**
 * ADMIN_ORIGIN is trusted so that the admin app can sign in. This keeps that
 * trust from reaching further: nothing else is served to it, and no mailed link
 * leads to it.
 */
export function adminOriginLimits(
  adminOrigin: string | null,
  authOrigin: string,
) {
  /** Whether `url`, which may be relative to the main app, is the admin's. */
  const isAdminUrl = (url: unknown) =>
    typeof url === 'string' &&
    URL.canParse(url, authOrigin) &&
    new URL(url, authOrigin).origin === adminOrigin;

  return {
    id: 'admin-origin-limits',
    hooks: {
      before: [
        {
          matcher: () => adminOrigin !== null,
          handler: createAuthMiddleware(async (context) => {
            const fromAdminApp = context.headers?.get('origin') === adminOrigin;
            if (fromAdminApp && !SERVED_TO_ADMIN_APP.includes(context.path)) {
              throw new APIError('FORBIDDEN');
            }
            if (!MAILS_A_LINK.includes(context.path)) return;
            const body = context.body as
              { callbackURL?: unknown; redirectTo?: unknown } | undefined;
            if (isAdminUrl(body?.callbackURL) || isAdminUrl(body?.redirectTo)) {
              throw new APIError('FORBIDDEN');
            }
          }),
        },
      ],
    },
  } satisfies BetterAuthPlugin;
}
