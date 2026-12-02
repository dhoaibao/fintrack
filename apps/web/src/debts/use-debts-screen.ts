import { useActiveWorkspace } from '../lib/workspace.js';
import { useDebtsQuery } from './queries.js';

/** The workspace and its debts, for both screens. */
export function useDebtsScreen() {
  const workspace = useActiveWorkspace();
  const { userId, workspaceId } = workspace;
  const debts = useDebtsQuery(userId, workspaceId);

  return {
    userId,
    workspaceId,
    view: debts.data,
    failed: !debts.data && (debts.isError || workspace.isError),
    retry: () => {
      void workspace.refetch();
      if (workspaceId) void debts.refetch();
    },
    /** Undefined until the workspace is read. */
    role: workspace.workspace?.role,
    isOwner: workspace.workspace?.role === 'owner',
    timezone: workspace.timezone,
  };
}
