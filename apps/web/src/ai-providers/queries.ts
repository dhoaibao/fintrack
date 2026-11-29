import { useQuery } from '@tanstack/react-query';
import { fetchAiProviders } from '../lib/api.js';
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
