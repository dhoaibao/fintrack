import type { BudgetView } from '@fintrack/shared';
import { hashKey, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useRef, useState } from 'react';
import { ApiRequestError, fetchBudget } from '../lib/api.js';
import { languageInEffect } from '../lib/language-in-effect.js';
import { queryKeys, useActiveWorkspace } from '../lib/workspace.js';
import { BUDGET_COPY } from './copy.js';

/** The current month without `month`; an earlier one stands under its key. */
export function budgetQueryKey(
  workspaceId: string,
  month: string | null = null,
) {
  return [
    'workspaces',
    workspaceId,
    'budget',
    ...(month ? [month] : []),
  ] as const;
}

export function useBudgetQuery(
  workspaceId: string | undefined,
  month: string | null = null,
) {
  return useQuery({
    queryKey: budgetQueryKey(workspaceId ?? '', month),
    queryFn: ({ signal }) => fetchBudget(workspaceId!, { month, signal }),
    enabled: Boolean(workspaceId),
  });
}

/**
 * Runs one budget write of the month on the screen. The view it answers with is
 * that month, so it is kept under its key. A plan, its categories, and an income
 * that the next month may stand on count in other months too, so those are read
 * again, and so are the trend and the suggestions of the overview.
 */
export function useBudgetWrite(
  workspaceId: string | undefined,
  month: string | null = null,
) {
  const queryClient = useQueryClient();
  const { userId } = useActiveWorkspace();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = useCallback(
    async (
      work: () => Promise<BudgetView>,
      /** `keepError` leaves an earlier failure standing. */
      options: { keepError?: boolean } = {},
    ) => {
      setPending(true);
      if (!options.keepError) setError(null);
      try {
        const next = await work();
        const id = workspaceId ?? '';
        const queryKey = budgetQueryKey(id, month);
        // A read that began before the write would put the old month back.
        await queryClient.cancelQueries({ queryKey, exact: true });
        queryClient.setQueryData(queryKey, next);
        const written = hashKey(queryKey);
        void queryClient.invalidateQueries({
          queryKey: budgetQueryKey(id),
          predicate: (query) => query.queryHash !== written,
        });
        if (userId) {
          void queryClient.invalidateQueries({
            queryKey: queryKeys.overviewInsights(userId, id),
          });
        }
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
    [queryClient, workspaceId, month, userId],
  );

  return { run, pending, error, clearError: () => setError(null) };
}

export type BudgetWrite = ReturnType<typeof useBudgetWrite>;

/**
 * The choices of one card that each save at once. They are sent one after the
 * other, so the last answer is the newest, and each stands as chosen until its
 * own answer lands.
 */
export function useSavedChoices<T>(workspaceId: string, month: string | null) {
  const { run, error, clearError } = useBudgetWrite(workspaceId, month);
  const [waiting, setWaiting] = useState<ReadonlyMap<string, T>>(new Map());
  const queue = useRef<Promise<void>>(Promise.resolve());

  function choose(id: string, value: T, work: () => Promise<BudgetView>) {
    clearError();
    setWaiting((current) => new Map(current).set(id, value));
    queue.current = queue.current.then(async () => {
      await run(work, { keepError: true });
      setWaiting((current) => {
        // A newer choice of the same one still waits.
        if (current.get(id) !== value) return current;
        const next = new Map(current);
        next.delete(id);
        return next;
      });
    });
  }

  return { waiting, choose, error };
}
