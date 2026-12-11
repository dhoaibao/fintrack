import type { Language } from '@fintrack/shared';
import { AUTH_COPY } from './copy.js';

// The sign-in part of apps/web/src/auth/auth-errors.ts, with the same words.
export interface AuthClientError {
  code?: string;
  message?: string;
  status?: number;
}

export function mapAuthErrorMessage(
  error: AuthClientError | null | undefined,
  language: Language = 'vi',
): string {
  const { fallback, tooMany, codes } = AUTH_COPY[language].errors;
  if (error?.status === 429 || error?.code === 'TOO_MANY_REQUESTS') {
    return tooMany;
  }
  return error?.code && Object.hasOwn(codes, error.code)
    ? codes[error.code as keyof typeof codes]
    : fallback;
}
