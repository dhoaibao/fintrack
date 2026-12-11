import { ApiRequestError } from '../lib/api.js';
import { describeQuickAddError } from '../quick-add/errors.js';
import { languageInEffect } from '../lib/language-in-effect.js';
import { NOTES } from './copy.js';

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
  const notes = NOTES[languageInEffect()];
  if (isGone(cause)) return notes.gone;
  if (refusedFields(cause).includes('baseUrl')) {
    return `${name}: ${notes.baseUrlDropped}`;
  }
  return describeQuickAddError(cause);
}

/** A new order is refused when the profiles are no longer the same. */
export function describeOrderError(cause: unknown): string {
  const status = cause instanceof ApiRequestError ? cause.status : null;
  return status === 400 || status === 404 || status === 409
    ? NOTES[languageInEffect()].staleList
    : describeQuickAddError(cause);
}
