import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useState } from 'react';
import { fetchRecurringRules } from '../lib/api.js';

export function recurringRulesQueryKey(userId: string, workspaceId: string) {
  return [
    'user',
    userId,
    'workspaces',
    workspaceId,
    'recurring-rules',
  ] as const;
}

export function useRecurringRulesQuery(userId: string, workspaceId: string) {
  return useQuery({
    queryKey: recurringRulesQueryKey(userId, workspaceId),
    queryFn: ({ signal }) => fetchRecurringRules(workspaceId, { signal }),
  });
}

export type RuleWriteOutcome = { ok: true } | { ok: false; cause: unknown };

/**
 * Runs a write of one opening of the form, whose controls wait while it is
 * pending, and then reads the list again, also after a failure: a refusal often
 * means the rule changed elsewhere. A sheet closed by its cross does not stop a
 * second form; the API locks the rule's row.
 */
export function useRuleWrite(userId: string, workspaceId: string) {
  const queryClient = useQueryClient();
  const [pending, setPending] = useState(false);

  const run = useCallback(
    async (work: () => Promise<unknown>): Promise<RuleWriteOutcome> => {
      setPending(true);
      let outcome: RuleWriteOutcome;
      try {
        await work();
        outcome = { ok: true };
      } catch (cause) {
        outcome = { ok: false, cause };
      }
      await queryClient.invalidateQueries({
        queryKey: recurringRulesQueryKey(userId, workspaceId),
      });
      setPending(false);
      return outcome;
    },
    [queryClient, userId, workspaceId],
  );

  return { run, pending };
}
