/** The words of the S02 state in which every provider failed (ADR-023). */
import type { QuickAddAttempt } from '@fintrack/shared';
import { describeStatus, joinNames } from '../ai-providers/copy.js';

/** The title names the one that was asked first, and the rest is named after. */
export function describeFallback(attempts: readonly QuickAddAttempt[]): {
  title: string;
  text: string;
} {
  const [first, ...others] = attempts as [
    QuickAddAttempt,
    ...QuickAddAttempt[],
  ];
  const { name, outcome, httpStatus } = first;
  const title =
    outcome === 'timeout'
      ? `${name} không phản hồi`
      : outcome === 'http_error' && httpStatus !== null
        ? `${name} trả về lỗi ${httpStatus}`
        : `${name}: ${describeStatus({ outcome, httpStatus, latencyMs: 0 }).label}`;
  const then =
    others.length > 0
      ? `Đã thử ${joinNames(others.map((other) => other.name))} rồi dùng bộ quy tắc có sẵn.`
      : 'Đã dùng bộ quy tắc có sẵn.';
  return { title, text: `${then} Kết quả có thể kém chính xác hơn.` };
}

/** The chain that the next parse asks, in words (ADR-054); null while unread. */
export function chainLine(
  providers: readonly { name: string; enabled: boolean }[] | undefined,
): string | null {
  if (!providers) return null;
  const [first, second] = providers.filter(({ enabled }) => enabled);
  if (!first) return 'Đang dùng bộ quy tắc';
  return `${first.name} · dự phòng: ${second?.name ?? 'bộ quy tắc'}`;
}
