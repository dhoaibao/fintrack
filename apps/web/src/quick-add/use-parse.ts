import { parseQuickAddInputSchema } from '@fintrack/shared';
import { useEffect, useRef, useState } from 'react';
import { parseQuickAdd } from '../lib/api.js';
import { toDraft, type DraftItem } from './draft.js';
import { describeQuickAddError } from './errors.js';

export interface ParsedSentence {
  id: string;
  /** The sentence that was parsed. */
  text: string;
  drafts: DraftItem[];
  elapsedMs: number;
}

/**
 * Sends a sentence to be parsed, only when asked to. A newer request replaces
 * an older one, whose answer is then ignored. The last result stays until a new
 * one arrives, so a failure loses no edit.
 */
export function useParse(
  workspaceId: string | null,
  initial: ParsedSentence | null = null,
) {
  const [result, setResult] = useState<ParsedSentence | null>(initial);
  const [parsing, setParsing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const request = useRef<AbortController | null>(null);

  useEffect(() => () => request.current?.abort(), []);

  async function parse(text: string): Promise<boolean> {
    if (!workspaceId || text.trim() === '') return false;
    const input = parseQuickAddInputSchema.safeParse({ text });
    if (!input.success) {
      setError('Mỗi lần nhập tối đa 500 ký tự và 20 khoản.');
      return false;
    }

    request.current?.abort();
    const current = new AbortController();
    request.current = current;
    setParsing(true);
    setError(null);
    const startedAt = performance.now();
    try {
      const response = await parseQuickAdd(workspaceId, input.data.text, {
        signal: current.signal,
      });
      if (request.current !== current) return false;
      setResult({
        id: response.id,
        text: input.data.text,
        drafts: response.items.map(toDraft),
        elapsedMs: performance.now() - startedAt,
      });
      setParsing(false);
      return true;
    } catch (cause) {
      if (request.current !== current) return false;
      setError(describeQuickAddError(cause));
      setParsing(false);
      return false;
    }
  }

  /** Drops a request that is on its way: its answer changes nothing. */
  function cancel() {
    request.current?.abort();
    request.current = null;
    setParsing(false);
  }

  return { result, setResult, parsing, error, setError, parse, cancel };
}
