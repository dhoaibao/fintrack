import { useActiveWorkspace, useWalletsQuery } from '../lib/workspace.js';
import { useGoalsQuery } from './queries.js';

/** The workspace, its goals, and the names of its wallets, for both screens. */
export function useGoalsScreen() {
  const workspace = useActiveWorkspace();
  const { userId, workspaceId } = workspace;
  const goals = useGoalsQuery(userId, workspaceId);
  // A wallet name only labels a line, so the screens do not wait for it.
  const wallets = useWalletsQuery(workspaceId);
  const names = new Map(
    (wallets.data ?? []).map((wallet) => [wallet.id, wallet.name]),
  );

  return {
    userId,
    workspaceId,
    view: goals.data,
    failed: !goals.data && (goals.isError || workspace.isError),
    retry: () => {
      void workspace.refetch();
      if (workspaceId) {
        void goals.refetch();
        void wallets.refetch();
      }
    },
    /** Undefined until the workspace is read. */
    role: workspace.workspace?.role,
    isOwner: workspace.workspace?.role === 'owner',
    timezone: workspace.timezone,
    walletsFailed: wallets.isError && wallets.data === undefined,
    retryWallets: () => void wallets.refetch(),
    // A dash for a wallet that cannot be named, once the names are read.
    walletName: (id: string) =>
      names.get(id) ?? (wallets.isPending ? undefined : '—'),
  };
}
