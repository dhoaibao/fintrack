/** The chain of providers in words, for the head of S02 (ADR-054). */
import type { Language } from '@fintrack/shared';
import { CHAIN_COPY } from './copy.js';

/**
 * The profiles that the next parse asks; null while the list is unread, and
 * when none is enabled.
 */
export function chainLine(
  providers: readonly { name: string; enabled: boolean }[] | undefined,
  language: Language = 'vi',
): string | null {
  const [first, second] = providers?.filter(({ enabled }) => enabled) ?? [];
  if (!first) return null;
  return second
    ? CHAIN_COPY[language].chain(first.name, second.name)
    : first.name;
}
