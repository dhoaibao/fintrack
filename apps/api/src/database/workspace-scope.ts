import { idSchema } from '@fintrack/shared';
import { is, sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { PgTransaction } from 'drizzle-orm/pg-core';
import pg from 'pg';
import type { Db, Tx } from './types.js';

/**
 * Runs `work` in a transaction with `app.workspace_id` set for that transaction
 * only, which is what row-level security policies will read. It does not scope
 * queries: until those policies exist, each query still filters by workspace.
 *
 * It cannot be nested. A nested transaction is a savepoint, and releasing it
 * would leave the outer work running under the inner workspace.
 *
 * It checks out the connection itself instead of leaving that to Drizzle.
 * Drizzle 0.45.4 sends BEGIN before its `try`, so a failed BEGIN never releases
 * the connection. And pg-pool stops listening for 'error' while a connection is
 * checked out, so a dropped one would crash the process.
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

  let connectionFailed = false;
  const onConnectionError = () => {
    connectionFailed = true;
  };
  const client = await connectListening(poolOf(db), onConnectionError);

  // Wrapped, so that a thrown `undefined` still counts.
  let workError: { value: unknown } | undefined;
  let transactionFailed = false;
  try {
    // No options, like the instance in `DatabaseModule`. An option added there
    // must be added here too.
    return await drizzle(client).transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.workspace_id', ${id}, true)`);
      try {
        return await work(tx);
      } catch (error) {
        workError = { value: error };
        throw error;
      }
    });
  } catch (error) {
    // Only the work's own error means that the rollback succeeded. Any other
    // comes from the transaction itself and leaves the session unknown.
    // `Object.is`, so that a thrown NaN still matches itself.
    transactionFailed =
      workError === undefined || !Object.is(workError.value, error);
    throw error;
  } finally {
    client.off('error', onConnectionError);
    // A truthy argument makes the pool destroy the connection.
    client.release(connectionFailed || transactionFailed);
  }
}

/**
 * Checks out a connection that already has an 'error' listener. It has to be
 * added inside the callback: pg-pool has just removed its own, and an error read
 * together with the ready message is emitted before awaiting code resumes.
 */
function connectListening(
  pool: pg.Pool,
  onError: () => void,
): Promise<pg.PoolClient> {
  return new Promise((resolve, reject) => {
    pool.connect((error, client) => {
      if (!client) {
        reject(error ?? new Error('The pool returned no connection'));
        return;
      }
      client.on('error', onError);
      resolve(client);
    });
  });
}

function poolOf(db: Db): pg.Pool {
  // `drizzle()` always sets `$client`, which the type of `Db` leaves out.
  const { $client } = db as Db & { $client?: unknown };
  if (!($client instanceof pg.Pool)) {
    throw new Error('runInWorkspace needs a database backed by a pg pool');
  }
  return $client;
}
