import { ApiRequestError } from '../lib/api.js';
import { describeQuickAddError } from '../quick-add/errors.js';
import { BASE_URL_DROPPED, GONE, STALE_LIST } from './copy.js';

export function isGone(cause: unknown): boolean {
  return cause instanceof ApiRequestError && cause.status === 404;
}

/** The fields that the API refused, never with what it said about them. */
export function refusedFields(cause: unknown): string[] {
  return cause instanceof ApiRequestError && cause.code === 'VALIDATION_FAILED'
    ? cause.details.map((detail) => String(detail.path[0]))
    : [];
}

/**
 * Why a change or a test of a saved profile failed, when no form is open to show
 * it. Turning a profile on or off sends its stored address, which the operator
 * may have taken off the allowed list.
 */
export function describeRowError(cause: unknown, name: string): string {
  if (isGone(cause)) return GONE;
  if (refusedFields(cause).includes('baseUrl')) {
    return `${name}: ${BASE_URL_DROPPED}`;
  }
  return describeQuickAddError(cause);
}

/** A new order is refused when the profiles are no longer the same. */
export function describeOrderError(cause: unknown): string {
  const status = cause instanceof ApiRequestError ? cause.status : null;
  return status === 400 || status === 404 || status === 409
    ? STALE_LIST
    : describeQuickAddError(cause);
}
