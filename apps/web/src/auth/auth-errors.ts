import type { Language } from '@fintrack/shared';
import { languageInEffect } from '../lib/language-in-effect.js';
import { AUTH_COPY } from './copy.js';

export interface AuthClientError {
  code?: string;
  message?: string;
  status?: number;
}

export function mapAuthErrorMessage(
  error: AuthClientError | null | undefined,
  language: Language = languageInEffect(),
): string {
  const { fallback, codes } = AUTH_COPY[language].errors;
  if (!error) {
    return fallback;
  }
  if (error.status === 429) {
    return codes.TOO_MANY_REQUESTS;
  }
  if (error.code && Object.hasOwn(codes, error.code)) {
    return codes[error.code as keyof typeof codes];
  }
  return fallback;
}

export function getVerifyEmailCallbackUrl(): string {
  return `${window.location.origin}/verify-email`;
}

export function getResetPasswordCallbackUrl(): string {
  return `${window.location.origin}/reset-password`;
}
