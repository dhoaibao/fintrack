import type { AiProvider } from '@fintrack/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { aiProvidersKey } from './queries.js';

export type WriteOutcome<T> =
  { ok: true; value: T } | { ok: false; cause: unknown };

/**
 * One change to the profiles at a time. The list is read again after each one,
 * whatever happened, because a change without an answer may have been made.
 */
export function useProviderWrites(userId: string, workspaceId: string) {
  const queryClient = useQueryClient();
  const queryKey = aiProvidersKey(userId, workspaceId);
  // The ref also covers a second press before the screen is drawn again.
  const writing = useRef(false);
  const [busy, setBusy] = useState(false);

  const reload = () => queryClient.invalidateQueries({ queryKey });

  /**
   * Puts a profile that the server saved into the list, so that the screen does
   * not go on from the old one when the list cannot be read again.
   */
  function keep(saved: AiProvider) {
    queryClient.setQueryData<AiProvider[]>(queryKey, (list) => {
      if (!list) return list;
      return list.some(({ id }) => id === saved.id)
        ? list.map((entry) => (entry.id === saved.id ? saved : entry))
        : // A new one ends the chain.
          [...list, saved];
    });
  }

  /** Null when another change is on its way, and nothing was done. */
  async function write<T>(
    change: () => Promise<T>,
  ): Promise<WriteOutcome<T> | null> {
    if (writing.current) return null;
    writing.current = true;
    setBusy(true);
    let outcome: WriteOutcome<T>;
    try {
      outcome = { ok: true, value: await change() };
    } catch (cause) {
      outcome = { ok: false, cause };
    }
    // This also drops a read that started before the change.
    await reload();
    writing.current = false;
    setBusy(false);
    return outcome;
  }

  return { busy, write, reload, keep, queryKey };
}

export type ProviderWrites = ReturnType<typeof useProviderWrites>;
