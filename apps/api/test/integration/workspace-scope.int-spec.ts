import { randomUUID } from 'node:crypto';
import { NestFactory } from '@nestjs/core';
import { sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { AppModule } from '../../src/app.module.js';
import { DB } from '../../src/database/tokens.js';
import type { Db, Tx } from '../../src/database/types.js';
import { runInWorkspace } from '../../src/database/workspace-scope.js';

describe('runInWorkspace', () => {
  let pool: pg.Pool;
  let db: Db;

  beforeAll(() => {
    // One connection, so every query below runs on the same session.
    pool = new pg.Pool({ connectionString: inject('testDatabaseUrl'), max: 1 });
    db = drizzle(pool);
  });

  afterAll(() => pool.end());

  async function readSetting(executor: Db | Tx) {
    const result = await executor.execute(
      sql`select current_setting('app.workspace_id', true) as id,
                 pg_backend_pid() as pid`,
    );
    return result.rows[0] as { id: string | null; pid: number };
  }

  it('sets the workspace inside the transaction only', async () => {
    const workspaceId = randomUUID();

    const inside = await runInWorkspace(db, workspaceId, readSetting);
    const after = await readSetting(db);

    expect(inside.id).toBe(workspaceId);
    expect(after).toEqual({ id: '', pid: inside.pid });
  });

  it('clears the workspace when the work fails', async () => {
    const failure = new Error('stop');

    await expect(
      runInWorkspace(db, randomUUID(), () => Promise.reject(failure)),
    ).rejects.toBe(failure);

    expect((await readSetting(db)).id).toBe('');
  });

  it('rejects an id that is not a UUID before running the work', async () => {
    let ran = false;

    await expect(
      runInWorkspace(db, "x', true); --", () => {
        ran = true;
        return Promise.resolve();
      }),
    ).rejects.toThrow();

    expect(ran).toBe(false);
  });

  it('refuses to nest, so the outer workspace stays in place', async () => {
    const outerId = randomUUID();

    const afterNested = await runInWorkspace(db, outerId, async (tx) => {
      await expect(
        runInWorkspace(tx, randomUUID(), readSetting),
      ).rejects.toThrow('cannot run inside a transaction');
      return readSetting(tx);
    });

    expect(afterNested.id).toBe(outerId);
  });

  it('works with the database that the app provides', async () => {
    const app = await NestFactory.createApplicationContext(AppModule, {
      logger: false,
      abortOnError: false,
    });
    const workspaceId = randomUUID();

    try {
      const inside = await runInWorkspace(
        app.get<Db>(DB),
        workspaceId,
        readSetting,
      );

      expect(inside.id).toBe(workspaceId);
    } finally {
      await app.close();
    }
  });
});
