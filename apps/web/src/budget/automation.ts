import type { BudgetAutomation } from '@fintrack/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useState } from 'react';
import { ApiRequestError, fetchBudgetAutomation } from '../lib/api.js';
import { budgetQueryKey } from './queries.js';

/** Under the budget's key, so a read of the plan again reads this too. */
export function automationQueryKey(workspaceId: string) {
  return [...budgetQueryKey(workspaceId), 'automation'] as const;
}

export function useAutomationQuery(workspaceId: string) {
  return useQuery({
    queryKey: automationQueryKey(workspaceId),
    queryFn: ({ signal }) => fetchBudgetAutomation(workspaceId, { signal }),
    // The planning run sets the income and a period close makes the offer.
    staleTime: 0,
  });
}

/**
 * Runs one write of a rule. The answer is shown at once. A switch moves the
 * plan's revision, so the plan is read again; a move of money also changes the
 * wallets and the transactions, so everything of the workspace is (ADR-040).
 */
export function useAutomationWrite(
  workspaceId: string,
  userId: string | null,
  conflictMessage: string,
  fallbackMessage: string,
) {
  const queryClient = useQueryClient();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = useCallback(
    async (
      work: () => Promise<BudgetAutomation>,
      options: { movesMoney?: boolean } = {},
    ): Promise<boolean> => {
      setPending(true);
      setError(null);
      let done = false;
      try {
        queryClient.setQueryData(automationQueryKey(workspaceId), await work());
        done = true;
      } catch (cause) {
        setError(
          cause instanceof ApiRequestError
            ? cause.status === 409
              ? conflictMessage
              : cause.userMessage
            : fallbackMessage,
        );
      }
      // Also after a failure, which often means that it changed elsewhere.
      await queryClient.invalidateQueries({
        queryKey: budgetQueryKey(workspaceId),
      });
      if (options.movesMoney && userId) {
        await queryClient.invalidateQueries({
          queryKey: ['user', userId, 'workspaces', workspaceId],
        });
      }
      setPending(false);
      return done;
    },
    [queryClient, workspaceId, userId, conflictMessage, fallbackMessage],
  );

  return { run, pending, error, clearError: () => setError(null) };
}
