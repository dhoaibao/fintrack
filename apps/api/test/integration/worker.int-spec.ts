import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { NestFactory } from '@nestjs/core';
import type pg from 'pg';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { PG_POOL } from '../../src/database/tokens.js';
import { PLANNING_QUEUE } from '../../src/worker/planning-run.service.js';
import { QueueService } from '../../src/worker/queue.service.js';
import { WorkerModule } from '../../src/worker/worker.module.js';

const apiRoot = fileURLToPath(new URL('../../', import.meta.url));

function startWorkerProcess(env: NodeJS.ProcessEnv) {
  const child = spawn(process.execPath, ['dist/worker.js'], {
    cwd: apiRoot,
    env,
  });
  let output = '';
  const collect = (chunk: Buffer) => {
    output += chunk.toString();
  };
  child.stdout.on('data', collect);
  child.stderr.on('data', collect);

  return {
    child,
    exited: once(child, 'exit') as Promise<
      [number | null, NodeJS.Signals | null]
    >,
    output: () => output,
  };
}

describe('worker', () => {
  beforeAll(() => {
    if (!process.env.DATABASE_URL) {
      throw new Error('Set DATABASE_URL to run the integration tests');
    }
  });

  it('connects pg-boss, schedules the planning run every hour, and closes', async () => {
    const app = await NestFactory.createApplicationContext(WorkerModule, {
      logger: false,
      abortOnError: false,
    });
    const { boss } = app.get(QueueService);

    try {
      expect(await boss.isInstalled()).toBe(true);
      const queues = await boss.getQueues();
      // One run at a time, and a failed one waits for the next.
      expect(
        queues.filter((queue) => !queue.name.startsWith('__pgboss__')),
      ).toMatchObject([
        { name: PLANNING_QUEUE, policy: 'exclusive', retryLimit: 0 },
      ]);
      expect(await boss.getSchedules()).toMatchObject([
        { name: PLANNING_QUEUE, cron: '0 * * * *', timezone: 'UTC' },
      ]);
    } finally {
      await app.close();
    }
  });

  it('stops pg-boss before it ends the database pool', async () => {
    const app = await NestFactory.createApplicationContext(WorkerModule, {
      logger: false,
      abortOnError: false,
    });
    const { boss } = app.get(QueueService);
    const pool = app.get<pg.Pool>(PG_POOL);
    const events: string[] = [];
    const stop = boss.stop.bind(boss);
    vi.spyOn(boss, 'stop').mockImplementation(async (options) => {
      await stop(options);
      events.push('pg-boss stopped');
    });
    const end = pool.end.bind(pool);
    vi.spyOn(pool, 'end').mockImplementation(() => {
      events.push('pool ending');
      return end();
    });

    await app.close();

    expect(events).toEqual(['pg-boss stopped', 'pool ending']);
  });

  it.each(['SIGINT', 'SIGTERM'] as const)(
    'stops pg-boss and exits on %s',
    async (signal) => {
      const worker = startWorkerProcess(process.env);

      try {
        // The last line of the start-up: shutdown hooks come right after it.
        await expect
          .poll(worker.output, { timeout: 20_000 })
          .toContain('planning run scheduled every hour');
        worker.child.kill(signal);
        const [code, exitSignal] = await worker.exited;

        expect(worker.output()).toContain('pg-boss stopped');
        // Nest re-raises the signal once the shutdown hooks have finished.
        expect(exitSignal ?? code).toBe(signal);
      } finally {
        worker.child.kill('SIGKILL');
      }
    },
  );

  it('fails fast when DATABASE_URL names no database', async () => {
    const url = new URL(process.env.DATABASE_URL ?? '');
    url.pathname = '';
    const worker = startWorkerProcess({
      ...process.env,
      DATABASE_URL: url.href,
    });

    try {
      const [code] = await worker.exited;

      expect(code).not.toBe(0);
      expect(worker.output()).toContain('ends with a database name');
      expect(worker.output()).not.toContain('pg-boss started');
    } finally {
      worker.child.kill('SIGKILL');
    }
  });

  it('fails fast without DATABASE_URL', async () => {
    const env = { ...process.env };
    delete env.DATABASE_URL;
    const worker = startWorkerProcess(env);

    const [code] = await worker.exited;

    expect(code).not.toBe(0);
    expect(worker.output()).toContain('DATABASE_URL is required');
  });
});
