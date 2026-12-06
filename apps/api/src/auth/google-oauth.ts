import { APIError, createAuthMiddleware } from 'better-auth/api';
import {
  google,
  verifyGoogleIdToken,
  type GoogleOptions,
} from 'better-auth/social-providers';

type GoogleTokens = Parameters<ReturnType<typeof google>['getUserInfo']>[0];

export function googleOptions(
  clientId: string,
  clientSecret: string,
): GoogleOptions {
  const provider = google({ clientId, clientSecret });
  return {
    clientId,
    clientSecret,
    disableIdTokenSignIn: true,
    includeGrantedScopes: false,
    accessType: 'online',
    async getUserInfo({ idToken, expectedIdTokenNonce }: GoogleTokens) {
      if (!idToken) return null;
      // In the pinned release the stock Google code flow decodes the JWT;
      // verify it before trusting claims that can link a financial account.
      const claims = await verifyGoogleIdToken({
        token: idToken,
        audience: clientId,
        nonce: expectedIdTokenNonce,
      });
      const email = claims?.email;
      if (
        typeof email !== 'string' ||
        !email ||
        typeof claims?.sub !== 'string' ||
        !claims.sub ||
        claims.email_verified !== true ||
        !(
          email.toLowerCase().endsWith('@gmail.com') ||
          (typeof claims.hd === 'string' && claims.hd.trim())
        )
      ) {
        return null;
      }
      const profile = await provider.getUserInfo({ idToken });
      if (!profile) return null;
      return {
        user: {
          email,
          emailVerified: true,
          name: typeof claims.name === 'string' ? claims.name : email,
        },
        data: profile.data,
      };
    },
  };
}

export function googleSignInOrigin(trustedOrigins: string[]) {
  return createAuthMiddleware(async (context) => {
    const body = context.body as { provider?: unknown } | undefined;
    if (context.path !== '/sign-in/social' || body?.provider !== 'google')
      return;

    // Better Auth checks submitted callback URLs, but a cookie-less request can
    // otherwise start OAuth even with an untrusted Origin header.
    const origin = context.headers?.get('origin');
    if (!origin || !trustedOrigins.includes(origin)) {
      throw new APIError('FORBIDDEN');
    }
  });
}

export function googleCallbackErrors(
  authOrigin: string,
  trustedOrigins: string[],
) {
  return createAuthMiddleware(async (context) => {
    if (
      context.path !== '/callback/:id' ||
      context.params?.id !== 'google' ||
      context.method !== 'GET' ||
      context.context.newSession
    ) {
      return;
    }
    const location = context.context.responseHeaders?.get('location');
    if (!location) return;

    // Keep the auth form that initiated the request, but never echo a
    // provider error code or description into the app URL.
    const destination = new URL(location, authOrigin);
    const origin = trustedOrigins.includes(destination.origin)
      ? destination.origin
      : authOrigin;
    const path = destination.pathname === '/sign-up' ? '/sign-up' : '/sign-in';
    context.context.responseHeaders?.set(
      'location',
      new URL(`${path}?google=failed`, origin).href,
    );
  });
}
