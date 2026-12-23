import { randomUUID } from 'node:crypto';
import { NestFactory } from '@nestjs/core';
import { DrizzleQueryError, sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { AppModule } from '../../src/app.module.js';
import { DB } from '../../src/database/tokens.js';
import type { Db, Tx } from '../../src/database/types.js';
import { runInWorkspace } from '../../src/database/workspace-scope.js';
import { testDatabaseUrl } from './support/test-database-url.js';

describe('runInWorkspace', () => {
  let pool: pg.Pool;
  let db: Db;

  beforeAll(() => {
    // One connection, so every query below runs on the same session.
    pool = new pg.Pool({ connectionString: testDatabaseUrl(), max: 1 });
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

  describe('connection handling', () => {
    const pools: pg.Pool[] = [];

    // Each test has its own pool, so a lost connection cannot affect another.
    function createSingleConnection() {
      const ownPool = new pg.Pool({
        connectionString: testDatabaseUrl(),
        max: 1,
        connectionTimeoutMillis: 1000,
      });
      // As in DatabaseModule: the pool reports errors of idle connections.
      ownPool.on('error', () => {});
      pools.push(ownPool);
      return { pool: ownPool, db: drizzle(ownPool) };
    }

    // Ending a pool waits for its checked-out connections, so a leak would hang.
    afterAll(async () => {
      await Promise.all(
        pools
          .filter((each) => each.totalCount === each.idleCount)
          .map((each) => each.end()),
      );
    });

    it('gives the connection back when BEGIN fails', async () => {
      const { pool, db } = createSingleConnection();
      const beginFailure = new Error('begin failed');
      let querySpy: { mock: { calls: unknown[][] } } | undefined;
      pool.once('acquire', (client) => {
        querySpy = vi
          .spyOn(client, 'query')
          .mockImplementationOnce((() =>
            Promise.reject(beginFailure)) as never);
      });
      const work = vi.fn(() => Promise.resolve());

      const error: unknown = await runInWorkspace(db, randomUUID(), work).catch(
        (caught: unknown) => caught,
      );

      expect(querySpy?.mock.calls[0]?.[0]).toMatchObject({ text: 'begin' });
      expect(error).toBeInstanceOf(DrizzleQueryError);
      expect((error as DrizzleQueryError).cause).toBe(beginFailure);
      expect(work).not.toHaveBeenCalled();
      await expect(
        runInWorkspace(db, randomUUID(), () => Promise.resolve('next')),
      ).resolves.toBe('next');
    });

    it('survives a connection that drops during the work', async () => {
      const { pool, db } = createSingleConnection();
      // Only 'end' is watched: an 'error' listener would hide the crash.
      let connectionEnded: Promise<void> | undefined;
      pool.once('acquire', (client) => {
        connectionEnded = new Promise((resolve) => client.once('end', resolve));
      });
      const admin = new pg.Client({
        connectionString: testDatabaseUrl(),
      });
      await admin.connect();
      let brokenPid: number | undefined;
      let queryError: unknown;

      try {
        const error: unknown = await runInWorkspace(
          db,
          randomUUID(),
          async (tx) => {
            brokenPid = (await readSetting(tx)).pid;
            await admin.query('select pg_terminate_backend($1)', [brokenPid]);
            await connectionEnded;
            await tx.execute(sql`select 1`).catch((caught: unknown) => {
              queryError = caught;
              throw caught;
            });
          },
        ).catch((caught: unknown) => caught);

        expect(queryError).toBeInstanceOf(DrizzleQueryError);
        // The ROLLBACK fails too, so its error is the one that escapes.
        expect(error).toBeInstanceOf(DrizzleQueryError);
      } finally {
        await admin.end();
      }

      const next = await runInWorkspace(db, randomUUID(), readSetting);
      expect(next.pid).not.toBe(brokenPid);
    });

    it('listens as soon as the pool hands over the connection', async () => {
      const { pool, db } = createSingleConnection();
      // A tick runs after pg-pool's callback but before awaiting code resumes.
      // A fatal error read together with the ready message arrives that early.
      pool.once('acquire', (client) => {
        process.nextTick(() => client.emit('error', new Error('dropped')));
      });

      const during = await runInWorkspace(db, randomUUID(), readSetting);

      // The error was seen, so the connection was not kept.
      const next = await runInWorkspace(db, randomUUID(), readSetting);
      expect(next.pid).not.toBe(during.pid);
    });

    it('reuses the connection after the work succeeds or fails', async () => {
      const { db } = createSingleConnection();
      const first = await runInWorkspace(db, randomUUID(), readSetting);

      for (const failure of [new Error('stop'), undefined]) {
        await expect(
          // A rejection that is not an Error must come through unchanged too.
          runInWorkspace(db, randomUUID(), () => Promise.reject(failure)),
        ).rejects.toBe(failure);

        expect(await readSetting(db)).toEqual({ id: '', pid: first.pid });
      }
    });

    it('recognizes any value the work throws as its own', async () => {
      const { db } = createSingleConnection();
      const first = await runInWorkspace(db, randomUUID(), readSetting);

      // NaN never equals itself with `===`.
      for (const thrown of [Number.NaN, null]) {
        await expect(
          // Thrown synchronously, before the work returns a promise.
          runInWorkspace(db, randomUUID(), () => {
            throw thrown;
          }),
        ).rejects.toBe(thrown);

        expect(await readSetting(db)).toEqual({ id: '', pid: first.pid });
      }
    });

    it('takes no connection for a bad id or a nested call', async () => {
      const { pool, db } = createSingleConnection();
      const acquired = vi.fn();
      pool.on('acquire', acquired);

      await expect(
        runInWorkspace(db, 'not-a-uuid', readSetting),
      ).rejects.toThrow();
      expect(acquired).not.toHaveBeenCalled();

      await runInWorkspace(db, randomUUID(), async (tx) => {
        await expect(
          runInWorkspace(tx, randomUUID(), readSetting),
        ).rejects.toThrow('cannot run inside a transaction');
      });
      expect(acquired).toHaveBeenCalledTimes(1);
    });
  });
});
