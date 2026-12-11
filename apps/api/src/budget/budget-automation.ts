/**
 * The arithmetic and the reads of the two automation rules (ADR-040). Money is
 * bigint throughout.
 */
import { MAX_VND_AMOUNT, type BudgetAutomation } from '@fintrack/shared';
import { and, desc, eq } from 'drizzle-orm';
import type { Db, Tx } from '../database/types.js';
import { budgetPeriodSnapshots } from './budget.schema.js';

/** The newest closed period with what it left, which may be 0 or below. */
export interface ClosedPeriod {
  periodStart: string;
  periodEnd: string;
  /** Frozen income less what was spent and set aside; never below 0. */
  leftover: bigint;
}

/** What the income left. A period that used up more than it left nothing. */
export function leftoverOf(income: bigint, used: bigint): bigint {
  return income > used ? income - used : 0n;
}

/**
 * The income that the split sets: what the salary categories added up to in the
 * period. Null when there is none, or when it could not be a plan income.
 */
export function splitIncomeOf(
  sums: ReadonlyMap<string, bigint>,
  salaryCategoryIds: readonly string[],
): bigint | null {
  const total = salaryCategoryIds.reduce(
    (sum, id) => sum + (sums.get(id) ?? 0n),
    0n,
  );
  return total > 0n && total <= MAX_VND_AMOUNT ? total : null;
}

/**
 * The offer of the leftover: the newest closed period, while its switch is on,
 * it left something, and it was not moved already.
 */
export function leftoverOffer(
  plan: { suggestLeftover: boolean; leftoverPeriodStart: string | null },
  closed: ClosedPeriod | null,
): NonNullable<BudgetAutomation['leftover']> | null {
  if (!plan.suggestLeftover || !closed || closed.leftover <= 0n) return null;
  if (
    plan.leftoverPeriodStart !== null &&
    plan.leftoverPeriodStart >= closed.periodStart
  ) {
    return null;
  }
  return {
    periodStart: closed.periodStart,
    periodEnd: closed.periodEnd,
    amount: closed.leftover,
  };
}

export async function newestClosedPeriod(
  reader: Db | Tx,
  workspaceId: string,
): Promise<ClosedPeriod | null> {
  const [row] = await reader
    .select({
      periodStart: budgetPeriodSnapshots.periodStart,
      periodEnd: budgetPeriodSnapshots.periodEnd,
      income: budgetPeriodSnapshots.income,
      snapshot: budgetPeriodSnapshots.snapshot,
    })
    .from(budgetPeriodSnapshots)
    .where(and(eq(budgetPeriodSnapshots.workspaceId, workspaceId)))
    .orderBy(desc(budgetPeriodSnapshots.periodStart))
    .limit(1);
  if (!row) return null;
  return {
    periodStart: row.periodStart,
    periodEnd: row.periodEnd,
    // What was set aside is saved already, so it is not offered again (ADR-095).
    leftover: leftoverOf(
      row.income,
      BigInt(row.snapshot.spentTotal) + BigInt(row.snapshot.setAside ?? '0'),
    ),
  };
}
