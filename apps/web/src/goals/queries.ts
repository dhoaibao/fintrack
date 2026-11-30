import { useQuery } from '@tanstack/react-query';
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
