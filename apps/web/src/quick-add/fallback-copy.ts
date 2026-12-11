/** The words of the S02 state in which every provider failed (ADR-023). */
import type { Language, QuickAddAttempt } from '@fintrack/shared';
import { describeStatus } from '../ai-providers/copy.js';
import { FALLBACK_COPY } from './copy.js';

/** The title names the one that was asked first, and the rest is named after. */
export function describeFallback(
  attempts: readonly QuickAddAttempt[],
  language: Language = 'vi',
): {
  title: string;
  text: string;
} {
  const copy = FALLBACK_COPY[language];
  const [first, ...others] = attempts as [
    QuickAddAttempt,
    ...QuickAddAttempt[],
  ];
  const { name, outcome, httpStatus } = first;
  const title =
    outcome === 'timeout'
      ? copy.noAnswer(name)
      : outcome === 'http_error' && httpStatus !== null
        ? copy.httpError(name, httpStatus)
        : `${name}: ${describeStatus({ outcome, httpStatus, latencyMs: 0 }).label}`;
  const then =
    others.length > 0
      ? copy.tried(
          new Intl.ListFormat(copy.listLocale).format(
            others.map((other) => other.name),
          ),
        )
      : copy.used;
  return { title, text: copy.text(then) };
}

/** The chain that the next parse asks, in words (ADR-054); null while unread. */
export function chainLine(
  providers: readonly { name: string; enabled: boolean }[] | undefined,
  language: Language = 'vi',
): string | null {
  if (!providers) return null;
  const copy = FALLBACK_COPY[language];
  const [first, second] = providers.filter(({ enabled }) => enabled);
  if (!first) return copy.usingRules;
  return copy.chain(first.name, second?.name ?? copy.rules);
}
