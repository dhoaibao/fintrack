import { idSchema } from '@fintrack/shared';
import { is, sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { PgTransaction } from 'drizzle-orm/pg-core';
import pg from 'pg';
import type { Db, Tx } from '../database/types.js';

/**
 * Runs `work` as one repeatable-read snapshot of the workspace, so everything it
 * reads is one committed version. A budget view has to be one version: a plan,
 * its buckets, its mapping and the spending they are compared with cannot come
 * from two.
 *
 * This mirrors `runInWorkspace` (database/workspace-scope.ts) and adds no new
 * rule: it checks out the connection itself, keeps the pool's error listener on
 * it, and sends BEGIN inside the try so a failed BEGIN still releases the slot.
 * Drizzle 0.45.4 sends BEGIN before its own `try`, which would leak the slot.
 */
export async function runInReadSnapshot<T>(
  db: Db,
  workspaceId: string,
  work: (tx: Tx) => Promise<T>,
): Promise<T> {
  if (is(db, PgTransaction)) {
    throw new Error('runInReadSnapshot cannot run inside a transaction');
  }
  const id = idSchema.parse(workspaceId);

  let connectionFailed = false;
  const onConnectionError = () => {
    connectionFailed = true;
  };
  const client = await connectListening(poolOf(db), onConnectionError);

  let workError: { value: unknown } | undefined;
  let transactionFailed = false;
  try {
    return await drizzle(client).transaction(
      async (tx) => {
        await tx.execute(
          sql`select set_config('app.workspace_id', ${id}, true)`,
        );
        try {
          return await work(tx);
        } catch (error) {
          workError = { value: error };
          throw error;
        }
      },
      { isolationLevel: 'repeatable read' },
    );
  } catch (error) {
    transactionFailed =
      workError === undefined || !Object.is(workError.value, error);
    throw error;
  } finally {
    client.off('error', onConnectionError);
    client.release(connectionFailed || transactionFailed);
  }
}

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
  const { $client } = db as Db & { $client?: unknown };
  if (!($client instanceof pg.Pool)) {
    throw new Error('runInReadSnapshot needs a database backed by a pg pool');
  }
  return $client;
}
