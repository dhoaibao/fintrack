import type { BudgetView } from '@fintrack/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useState } from 'react';
import { ApiRequestError, fetchBudget } from '../lib/api.js';
import { languageInEffect } from '../lib/language-in-effect.js';
import { BUDGET_COPY } from './copy.js';

export function budgetQueryKey(workspaceId: string) {
  return ['workspaces', workspaceId, 'budget'] as const;
}

export function useBudgetQuery(workspaceId: string | undefined) {
  return useQuery({
    queryKey: budgetQueryKey(workspaceId ?? ''),
    queryFn: ({ signal }) => fetchBudget(workspaceId!, { signal }),
    enabled: Boolean(workspaceId),
  });
}

/**
 * Runs one budget write. The view it returns is the plan of the open period,
 * so it is kept under that key; a write that answers another period asks for the
 * open one again instead, so history never replaces what is on screen.
 */
export function useBudgetWrite(workspaceId: string | undefined) {
  const queryClient = useQueryClient();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const run = useCallback(
    async (
      work: () => Promise<BudgetView>,
      options: { refreshCurrent?: boolean; notice?: string } = {},
    ) => {
      setPending(true);
      setError(null);
      setNotice(null);
      try {
        const next = await work();
        if (options.refreshCurrent) {
          await queryClient.invalidateQueries({
            queryKey: budgetQueryKey(workspaceId ?? ''),
          });
        } else {
          queryClient.setQueryData(budgetQueryKey(workspaceId ?? ''), next);
        }
        if (options.notice) setNotice(options.notice);
        return next;
      } catch (cause) {
        setError(
          cause instanceof ApiRequestError
            ? cause.userMessage
            : BUDGET_COPY[languageInEffect()].saveError,
        );
        return null;
      } finally {
        setPending(false);
      }
    },
    [queryClient, workspaceId],
  );

  return {
    run,
    pending,
    error,
    notice,
    clearError: () => setError(null),
  };
}

export type BudgetWrite = ReturnType<typeof useBudgetWrite>;
