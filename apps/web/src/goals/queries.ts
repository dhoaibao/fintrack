import type { GoalsView } from '@fintrack/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useState } from 'react';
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
 * Runs one write. A write answers with the new goals, which are shown at once;
 * then everything of the workspace that money or a wallet can change is read
 * again, also after a failure, which often means it changed elsewhere.
 */
export function useGoalWrite(userId: string, workspaceId: string) {
  const queryClient = useQueryClient();
  const [pending, setPending] = useState(false);

  const run = useCallback(
    async (
      work: () => Promise<GoalsView | void>,
    ): Promise<GoalWriteOutcome> => {
      setPending(true);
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
      setPending(false);
      return outcome;
    },
    [queryClient, userId, workspaceId],
  );

  return { run, pending };
}
