import { useQuery, useQueryClient } from '@tanstack/react-query';
import { fetchAiProviders, fetchQuickAddFigures } from '../lib/api.js';
import { authClient } from '../lib/auth-client.js';

// Under "user", which signing out clears with the rest.
export const aiProvidersKey = (userId: string, workspaceId: string) =>
  ['user', userId, 'workspaces', workspaceId, 'ai-providers'] as const;

/** The profiles of the workspace, in the order of the fallback chain. */
export function useAiProvidersQuery(workspaceId: string | null) {
  const { data: session } = authClient.useSession();
  const userId = session?.user?.id ?? null;
  return useQuery({
    queryKey:
      userId && workspaceId
        ? aiProvidersKey(userId, workspaceId)
        : ['ai-providers', 'idle'],
    queryFn: ({ signal }) => fetchAiProviders(workspaceId!, { signal }),
    enabled: userId !== null && workspaceId !== null,
  });
}

const aiFiguresKey = (userId: string, workspaceId: string) =>
  ['user', userId, 'workspaces', workspaceId, 'ai-figures'] as const;

/** The parses of this month, as numbers. */
export function useAiFiguresQuery(workspaceId: string | null) {
  const { data: session } = authClient.useSession();
  const userId = session?.user?.id ?? null;
  return useQuery({
    queryKey:
      userId && workspaceId
        ? aiFiguresKey(userId, workspaceId)
        : ['ai-figures', 'idle'],
    queryFn: ({ signal }) => fetchQuickAddFigures(workspaceId!, { signal }),
    enabled: userId !== null && workspaceId !== null,
  });
}

/**
 * For whatever records or saves a parse, which changes the figures, also while
 * they stay on the screen behind it.
 */
export function useRefreshAiFigures(workspaceId: string | null) {
  const queryClient = useQueryClient();
  const { data: session } = authClient.useSession();
  const userId = session?.user?.id ?? null;
  return () => {
    if (!userId || !workspaceId) return;
    void queryClient.invalidateQueries({
      queryKey: aiFiguresKey(userId, workspaceId),
    });
  };
}
