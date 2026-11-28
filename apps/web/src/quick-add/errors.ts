import { ApiRequestError } from '../lib/api.js';

export function describeQuickAddError(cause: unknown): string {
  if (cause instanceof ApiRequestError) return cause.userMessage;
  // `fetch` rejects with a TypeError when no answer came back, and with a
  // TimeoutError when it gave up waiting for one.
  if (
    cause instanceof TypeError ||
    (cause instanceof DOMException && cause.name === 'TimeoutError')
  ) {
    return 'Không kết nối được. Kiểm tra mạng rồi thử lại.';
  }
  return 'Đã xảy ra lỗi. Vui lòng thử lại.';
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

export const UNKNOWN_SAVE =
  'Chưa rõ đã lưu hay chưa. Bấm Lưu để thử lại, sẽ không bị lưu trùng.';
