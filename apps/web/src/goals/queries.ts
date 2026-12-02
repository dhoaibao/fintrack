import type { GoalsView } from '@fintrack/shared';
import {
  useQuery,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query';
import { useCallback, useSyncExternalStore } from 'react';
import { fetchGoals } from '../lib/api.js';

export function goalsQueryKey(userId: string, workspaceId: string) {
  return ['user', userId, 'workspaces', workspaceId, 'goals'] as const;
}

export function useGoalsQuery(
  userId: string | null,
  workspaceId: string | null,
) {
  return useQuery({
    queryKey:
      userId && workspaceId
        ? goalsQueryKey(userId, workspaceId)
        : ['goals', 'idle'],
    queryFn: ({ signal }) => fetchGoals(workspaceId!, { signal }),
    enabled: userId !== null && workspaceId !== null,
    // The worker and the transactions screen change what a goal holds.
    staleTime: 0,
  });
}

export type GoalWriteOutcome = { ok: true } | { ok: false; cause: unknown };

/**
 * The workspaces with a goal write on its way. Every goal form and one-click
 * change, and a retry left behind by one that has closed, share it.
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
 * the new goals, which are shown at once; then everything of the workspace that
 * money or a wallet can change is read again, also after a failure, which often
 * means it changed elsewhere.
 */
export function useGoalWrite(userId: string, workspaceId: string) {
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
      work: () => Promise<GoalsView | void>,
    ): Promise<GoalWriteOutcome | null> => {
      if (state.workspaces.has(workspaceId)) return null;
      setRunning(state, workspaceId, true);
      let outcome: GoalWriteOutcome;
      try {
        const view = await work();
        if (view) {
          queryClient.setQueryData(goalsQueryKey(userId, workspaceId), view);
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
