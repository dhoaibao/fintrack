import { idSchema } from '@fintrack/shared';
import { is, sql } from 'drizzle-orm';
import { PgTransaction } from 'drizzle-orm/pg-core';
import type { Db, Tx } from './types.js';

/**
 * Runs `work` in a transaction with `app.workspace_id` set for that transaction
 * only, which is what row-level security policies will read. It does not scope
 * queries: until those policies exist, each query still filters by workspace.
 *
 * It cannot be nested. A nested transaction is a savepoint, and releasing it
 * would leave the outer work running under the inner workspace.
 */
export async function runInWorkspace<T>(
  db: Db,
  workspaceId: string,
  work: (tx: Tx) => Promise<T>,
): Promise<T> {
  // The type of `db` also accepts a transaction, so this is checked here.
  if (is(db, PgTransaction)) {
    throw new Error('runInWorkspace cannot run inside a transaction');
  }
  const id = idSchema.parse(workspaceId);
  return db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.workspace_id', ${id}, true)`);
    return work(tx);
  });
}
