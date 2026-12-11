import { LANGUAGES } from '@fintrack/shared';
import { inferAdditionalFields } from 'better-auth/client/plugins';
import { createAuthClient } from 'better-auth/react';

export const authClient = createAuthClient({
  basePath: '/api/auth',
  // Types only: the user fields that the API declares (ADR-090).
  plugins: [
    inferAdditionalFields({
      user: { language: { type: [...LANGUAGES], required: false } },
    }),
  ],
});
