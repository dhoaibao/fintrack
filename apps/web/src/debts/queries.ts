import type { DebtsView } from '@fintrack/shared';
import {
  useQuery,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query';
import { useCallback, useSyncExternalStore } from 'react';
import { fetchDebts, setDebtPlan } from '../lib/api.js';

export function debtsQueryKey(userId: string, workspaceId: string) {
  return ['user', userId, 'workspaces', workspaceId, 'debts'] as const;
}

export function useDebtsQuery(
  userId: string | null,
  workspaceId: string | null,
) {
  return useQuery({
    queryKey:
      userId && workspaceId
        ? debtsQueryKey(userId, workspaceId)
        : ['debts', 'idle'],
    queryFn: ({ signal }) => fetchDebts(workspaceId!, { signal }),
    enabled: userId !== null && workspaceId !== null,
    // The transactions screen changes what a debt owes.
    staleTime: 0,
  });
}

/**
 * The work of every write of the plan. The API takes both fields at once, so
 * the one that does not change is read from the server as the write is sent,
 * never from what a screen or a retry read earlier. Sends nothing when the
 * server already holds the change.
 */
export function planWrite(
  queryClient: QueryClient,
  userId: string,
  workspaceId: string,
  change: Partial<DebtsView['plan']>,
) {
  return async (): Promise<DebtsView> => {
    const current = await queryClient.fetchQuery({
      queryKey: debtsQueryKey(userId, workspaceId),
      queryFn: ({ signal }) => fetchDebts(workspaceId, { signal }),
      staleTime: 0,
    });
    const next = { ...current.plan, ...change };
    return next.strategy === current.plan.strategy &&
      next.extraAmount === current.plan.extraAmount
      ? current
      : setDebtPlan(workspaceId, next);
  };
}

export type DebtWriteOutcome = { ok: true } | { ok: false; cause: unknown };

/**
 * The workspaces with a debt write on its way. Both debt screens, and a retry
 * left behind by one that has closed, share it.
 */
interface InFlight {
  workspaces: Set<string>;
  listeners: Set<() => void>;
}

const inFlightOf = new WeakMap<QueryClient, InFlight>();

function inFlight(client: QueryClient): InFlight {
  let found = inFlightOf.get(client);
  if (!found) {
    found = { workspaces: new Set(), listeners: new Set() };
    inFlightOf.set(client, found);
  }
  return found;
}

function setRunning(state: InFlight, workspaceId: string, running: boolean) {
  if (running) state.workspaces.add(workspaceId);
  else state.workspaces.delete(workspaceId);
  state.listeners.forEach((listener) => listener());
}

/**
 * Runs one write at a time: a second call while one is on its way does nothing
 * and answers null, whichever control or screen made it. A write answers with
 * the new debts, which are shown at once; then everything of the workspace that
 * money or a wallet can change is read again, also after a failure, which often
 * means it changed elsewhere.
 */
export function useDebtWrite(userId: string, workspaceId: string) {
  const queryClient = useQueryClient();
  const state = inFlight(queryClient);
  const subscribe = useCallback(
    (listener: () => void) => {
      state.listeners.add(listener);
      return () => state.listeners.delete(listener);
    },
    [state],
  );
  const isRunning = useCallback(
    () => state.workspaces.has(workspaceId),
    [state, workspaceId],
  );
  const pending = useSyncExternalStore(subscribe, isRunning);

  const run = useCallback(
    async (
      work: () => Promise<DebtsView | void>,
    ): Promise<DebtWriteOutcome | null> => {
      if (state.workspaces.has(workspaceId)) return null;
      setRunning(state, workspaceId, true);
      let outcome: DebtWriteOutcome;
      try {
        const view = await work();
        if (view) {
          queryClient.setQueryData(debtsQueryKey(userId, workspaceId), view);
        }
        outcome = { ok: true };
      } catch (cause) {
        outcome = { ok: false, cause };
      }
      await queryClient.invalidateQueries({
        queryKey: ['user', userId, 'workspaces', workspaceId],
      });
      setRunning(state, workspaceId, false);
      return outcome;
    },
    [queryClient, state, userId, workspaceId],
  );

  return { run, pending, isRunning };
}
