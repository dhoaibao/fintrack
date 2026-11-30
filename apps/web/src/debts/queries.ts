import { useQuery } from '@tanstack/react-query';
import { fetchDebts } from '../lib/api.js';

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
