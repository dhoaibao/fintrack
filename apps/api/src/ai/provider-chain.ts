/**
 * The fallback chain of a parse (ADR-021): the profiles in order, until one
 * gives a result, within one limit of time for all of them.
 */
import type { AiCallOutcome, ParsedTx } from '@fintrack/shared';
import type { ProviderAnswer } from './llm-adapter.js';

/** What the whole chain may take. The browser waits longer for a parse. */
export const CHAIN_LIMIT_MS = 45_000;

/** How a profile's turn ended, also when nothing could be sent to it. */
export type LinkAnswer =
  | ProviderAnswer
  | {
      outcome: 'key_unreadable' | 'refused_address';
      httpStatus: null;
      latencyMs: 0;
    };

export interface ChainResult<Profile> {
  /** The profile that gave a result, with it; null when none did. */
  success: { profile: Profile; items: ParsedTx[] } | null;
  /** Whether the first profile gave no result; null when none was tried. */
  firstFailed: boolean | null;
  /** Each profile that had its turn, in order, and how the turn ended. */
  tried: {
    profile: Profile;
    outcome: AiCallOutcome;
    httpStatus: number | null;
  }[];
}

export async function runChain<Profile extends { timeoutMs: number }>(
  profiles: readonly Profile[],
  {
    ask,
    keep,
    now = () => performance.now(),
  }: {
    ask: (profile: Profile, timeoutMs: number) => Promise<LinkAnswer>;
    /** Keeps the answer as the last call of the profile. */
    keep: (profile: Profile, answer: LinkAnswer) => Promise<void>;
    now?: () => number;
  },
): Promise<ChainResult<Profile>> {
  const endsAt = now() + CHAIN_LIMIT_MS;
  let firstFailed: boolean | null = null;
  const tried: ChainResult<Profile>['tried'] = [];
  for (const profile of profiles) {
    // A timer takes whole milliseconds.
    const left = Math.floor(endsAt - now());
    if (left < 1) break;
    const timeoutMs = Math.min(profile.timeoutMs, left);
    const answer = await ask(profile, timeoutMs);
    firstFailed ??= answer.outcome !== 'success';
    tried.push({
      profile,
      outcome: answer.outcome,
      httpStatus: answer.httpStatus,
    });
    // A timeout in less than the profile's own limit says nothing about it, and
    // the settings screen would say that it did not answer within that limit.
    if (answer.outcome !== 'timeout' || timeoutMs === profile.timeoutMs) {
      await keep(profile, answer);
    }
    if (answer.outcome === 'success') {
      return { success: { profile, items: answer.items }, firstFailed, tried };
    }
  }
  return { success: null, firstFailed, tried };
}
