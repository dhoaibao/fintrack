import type { ApiErrorCode, ApiErrorDetail } from '@fintrack/shared';

/**
 * An expected failure. `message` and `details` are sent to the client, so they
 * must hold no secrets and no echo of what the user typed. For a 5xx status
 * neither is sent.
 */
export class AppError extends Error {
  constructor(
    readonly code: ApiErrorCode,
    readonly status: number,
    message: string,
    readonly details?: ApiErrorDetail[],
  ) {
    super(message);
    this.name = 'AppError';
  }
}
