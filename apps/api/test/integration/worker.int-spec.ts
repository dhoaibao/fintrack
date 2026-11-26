import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { NestFactory } from '@nestjs/core';
import { beforeAll, describe, expect, it } from 'vitest';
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

  it('connects pg-boss, registers no jobs, and closes', async () => {
    const app = await NestFactory.createApplicationContext(WorkerModule, {
      logger: false,
      abortOnError: false,
    });
    const { boss } = app.get(QueueService);

    try {
      expect(await boss.isInstalled()).toBe(true);
      const queues = await boss.getQueues();
      expect(
        queues.filter((queue) => !queue.name.startsWith('__pgboss__')),
      ).toEqual([]);
      expect(await boss.getSchedules()).toEqual([]);
    } finally {
      await app.close();
    }
  });

  it.each(['SIGINT', 'SIGTERM'] as const)(
    'stops pg-boss and exits on %s',
    async (signal) => {
      const worker = startWorkerProcess(process.env);

      try {
        await expect
          .poll(worker.output, { timeout: 20_000 })
          .toContain('pg-boss started');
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
