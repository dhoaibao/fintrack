import type { AiCallOutcome, ParsedTx } from '@fintrack/shared';
import { describe, expect, it } from 'vitest';
import { CHAIN_LIMIT_MS, runChain, type LinkAnswer } from './provider-chain.js';

const items = [{ merchant: 'cf' } as ParsedTx];

const answer = (outcome: AiCallOutcome, latencyMs = 10): LinkAnswer =>
  (outcome === 'success'
    ? { outcome, httpStatus: 200, latencyMs, items }
    : { outcome, httpStatus: null, latencyMs }) as LinkAnswer;

const profile = (name: string, timeoutMs = 15_000) => ({ name, timeoutMs });

/**
 * Runs the chain on a clock that only the calls move: each one takes the time
 * that its turn says, or all that it was given for a timeout.
 */
async function run(
  profiles: { name: string; timeoutMs: number }[],
  turns: (AiCallOutcome | { outcome: AiCallOutcome; tookMs: number })[],
) {
  // Not zero, and not whole, as a real clock is.
  let clock = 1000.5;
  const asked: [string, number][] = [];
  const kept: [string, AiCallOutcome][] = [];
  const result = await runChain(profiles, {
    now: () => clock,
    ask: async ({ name }, timeoutMs) => {
      const turn = turns[asked.length]!;
      asked.push([name, timeoutMs]);
      const { outcome, tookMs } =
        typeof turn === 'string'
          ? { outcome: turn, tookMs: turn === 'timeout' ? timeoutMs : 10 }
          : turn;
      clock += tookMs;
      return answer(outcome, tookMs);
    },
    keep: async ({ name }, { outcome }) => {
      kept.push([name, outcome]);
    },
  });
  return { result, asked, kept };
}

describe('runChain', () => {
  it('stops at the first result', async () => {
    const [first, second] = [profile('a'), profile('b')];

    const { result, asked, kept } = await run([first, second], ['success']);

    expect(result).toEqual({
      success: { profile: first, items },
      firstFailed: false,
      tried: [{ profile: first, outcome: 'success', httpStatus: 200 }],
    });
    expect(asked).toEqual([['a', 15_000]]);
    expect(kept).toEqual([['a', 'success']]);
  });

  it.each<AiCallOutcome>([
    'http_error',
    'timeout',
    'refused_address',
    'schema_mismatch',
    'network_error',
    'key_unreadable',
  ])('goes on after %s, and says that the first failed', async (outcome) => {
    const [first, second] = [profile('a'), profile('b')];

    const { result, kept } = await run([first, second], [outcome, 'success']);

    expect(result).toEqual({
      success: { profile: second, items },
      firstFailed: true,
      tried: [
        { profile: first, outcome, httpStatus: null },
        { profile: second, outcome: 'success', httpStatus: 200 },
      ],
    });
    expect(kept).toEqual([
      ['a', outcome],
      ['b', 'success'],
    ]);
  });

  it('gives no result when every profile fails', async () => {
    const { result } = await run(
      [profile('a'), profile('b')],
      ['http_error', 'schema_mismatch'],
    );

    expect(result).toMatchObject({ success: null, firstFailed: true });
    expect(result.tried.map(({ outcome }) => outcome)).toEqual([
      'http_error',
      'schema_mismatch',
    ]);
  });

  it('tries nothing without a profile, and says so', async () => {
    const { result, asked } = await run([], []);

    expect(result).toEqual({ success: null, firstFailed: null, tried: [] });
    expect(asked).toEqual([]);
  });

  it('gives each profile what is left of the limit, and stops without any', async () => {
    const profiles = ['a', 'b', 'c', 'd', 'e'].map((n) => profile(n, 30_000));

    const { result, asked, kept } = await run(profiles, ['timeout', 'timeout']);

    expect(CHAIN_LIMIT_MS).toBe(45_000);
    expect(asked).toEqual([
      ['a', 30_000],
      ['b', 15_000],
    ]);
    expect(result).toMatchObject({ success: null, firstFailed: true });
    // Both had their turn, and only these two.
    expect(result.tried.map(({ profile }) => profile.name)).toEqual(['a', 'b']);
    // The second had less than its own limit: its timeout is not kept.
    expect(kept).toEqual([['a', 'timeout']]);
  });

  it('keeps a timeout that took the whole limit of the profile', async () => {
    const { kept } = await run(
      [profile('a'), profile('b'), profile('c')],
      ['timeout', 'timeout', 'timeout'],
    );

    // 15 s three times is the whole limit, and none was cut short.
    expect(kept).toEqual([
      ['a', 'timeout'],
      ['b', 'timeout'],
      ['c', 'timeout'],
    ]);
  });

  it.each<AiCallOutcome>(['success', 'http_error'])(
    'keeps %s from a profile that had less than its limit',
    async (outcome) => {
      const { kept, asked } = await run(
        [profile('a', 30_000), profile('b', 30_000)],
        [{ outcome: 'http_error', tookMs: 25_000 }, outcome],
      );

      expect(asked[1]).toEqual(['b', 20_000]);
      expect(kept[1]).toEqual(['b', outcome]);
    },
  );

  it('gives whole milliseconds, and nothing for less than one', async () => {
    const { asked } = await run(
      [profile('a', 30_000), profile('b', 30_000), profile('c', 30_000)],
      [
        { outcome: 'http_error', tookMs: 30_000 },
        { outcome: 'http_error', tookMs: 14_999.4 },
      ],
    );

    expect(asked).toEqual([
      ['a', 30_000],
      ['b', 15_000],
    ]);
  });
});
