import {
  parseQuickAddInputSchema,
  type QuickAddAttempt,
} from '@fintrack/shared';
import { useCopy } from '@fintrack/ui';
import { useEffect, useRef, useState } from 'react';
import { useRefreshAiFigures } from '../ai-providers/queries.js';
import { parseQuickAdd } from '../lib/api.js';
import { QUICK_ADD_COPY } from './copy.js';
import { toDraft, type DraftItem } from './draft.js';
import { describeQuickAddError } from './errors.js';

/**
 * How long a parse waits before it counts as unanswered: more than the 45
 * seconds that the server gives its providers (ADR-021).
 */
const PARSE_TIMEOUT_MS = 60_000;

export interface ParsedSentence {
  id: string;
  /** The sentence that was parsed. */
  text: string;
  drafts: DraftItem[];
  elapsedMs: number;
  /** The profile that read the sentence; null for the rule engine. */
  providerName: string | null;
  /**
   * The profiles tried, when every one failed and the rule engine's result
   * stands in; null otherwise, and once the user has taken that result.
   */
  fallback: QuickAddAttempt[] | null;
}

/**
 * Sends a sentence to be parsed, only when asked to. One parse runs at a time:
 * callers check `isWaiting` first. A call that comes all the same replaces the
 * one on its way, whose answer is then ignored. The last result stays until a
 * new one arrives, so a failure loses no edit.
 */
export function useParse(
  workspaceId: string | null,
  initial: ParsedSentence | null = null,
) {
  const [result, setResult] = useState<ParsedSentence | null>(initial);
  const [parsing, setParsing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const request = useRef<AbortController | null>(null);
  // Whether an answer is on its way, readable before the screen is drawn again.
  const waiting = useRef(false);
  const refreshFigures = useRefreshAiFigures(workspaceId);
  const copy = useCopy(QUICK_ADD_COPY);

  useEffect(() => () => request.current?.abort(), []);

  /** Null when the sentence got no result, or a newer request replaced it. */
  async function parse(text: string): Promise<ParsedSentence | null> {
    if (!workspaceId || text.trim() === '') return null;
    const input = parseQuickAddInputSchema.safeParse({ text });
    if (!input.success) {
      setError(copy.overLimit);
      return null;
    }

    request.current?.abort();
    const current = new AbortController();
    request.current = current;
    waiting.current = true;
    setParsing(true);
    setError(null);
    const startedAt = performance.now();
    const timeout = setTimeout(
      () => current.abort(new DOMException('Timed out', 'TimeoutError')),
      PARSE_TIMEOUT_MS,
    );
    try {
      const response = await parseQuickAdd(workspaceId, input.data.text, {
        signal: current.signal,
      });
      if (request.current !== current) return null;
      const parsed = {
        id: response.id,
        text: input.data.text,
        drafts: response.items.map(toDraft),
        elapsedMs: performance.now() - startedAt,
        providerName: response.provider?.name ?? null,
        fallback:
          response.provider === null && response.attempts.length > 0
            ? response.attempts
            : null,
      };
      waiting.current = false;
      setResult(parsed);
      setParsing(false);
      return parsed;
    } catch (cause) {
      if (request.current !== current) return null;
      waiting.current = false;
      // A request that gave up says so, whatever `fetch` rejected with.
      setError(
        describeQuickAddError(
          current.signal.aborted ? current.signal.reason : cause,
        ),
      );
      setParsing(false);
      return null;
    } finally {
      clearTimeout(timeout);
      // Whatever the answer: the server records a parse before it sends one.
      refreshFigures();
    }
  }

  /** Drops a request that is on its way: its answer changes nothing. */
  function cancel() {
    request.current?.abort();
    request.current = null;
    waiting.current = false;
    setParsing(false);
  }

  const isWaiting = () => waiting.current;

  return {
    result,
    setResult,
    parsing,
    isWaiting,
    error,
    setError,
    parse,
    cancel,
  };
}
