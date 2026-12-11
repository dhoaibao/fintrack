import { ApiRequestError } from '../lib/api.js';
import { languageInEffect } from '../lib/language-in-effect.js';
import { ERRORS_COPY } from './copy.js';

export function describeQuickAddError(cause: unknown): string {
  if (cause instanceof ApiRequestError) return cause.userMessage;
  // `fetch` rejects with a TypeError when no answer came back, and with a
  // TimeoutError when it gave up waiting for one.
  if (
    cause instanceof TypeError ||
    (cause instanceof DOMException && cause.name === 'TimeoutError')
  ) {
    return ERRORS_COPY[languageInEffect()].offline;
  }
  return ERRORS_COPY[languageInEffect()].failed;
}

/**
 * Whether a failed save may still have saved. Without an answer, or with a
 * server error, nobody knows. Once that is so, a later refusal settles it only
 * if it says that the parse is not saved: the API reports a saved parse as a
 * conflict before it looks for anything else that is wrong.
 */
export function saveMayHaveHappened(
  cause: unknown,
  alreadyUnknown: boolean,
): boolean {
  const status = cause instanceof ApiRequestError ? cause.status : null;
  if (alreadyUnknown) return status !== 400 && status !== 404;
  return status === null || status >= 500;
}

/** What follows the error of a save that may still have happened. */
export function unknownSaveText(): string {
  return ERRORS_COPY[languageInEffect()].unknownSave;
}
