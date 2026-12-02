import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type pg from 'pg';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { PG_POOL } from '../../src/database/tokens.js';
import type { BudgetWriteService } from '../../src/budget/budget-write.service.js';
import type { DebtService } from '../../src/debt/debt.service.js';
import type { NotificationCenterService } from '../../src/notification/notification-center.service.js';
import type { GoalService } from '../../src/goal/goal.service.js';
import type { RecurringRuleService } from '../../src/transaction/recurring-rule.service.js';
import {
  PLANNING_QUEUE,
  PlanningRunService,
} from '../../src/worker/planning-run.service.js';
import { QueueService } from '../../src/worker/queue.service.js';
import { WorkerModule } from '../../src/worker/worker.module.js';

const apiRoot = fileURLToPath(new URL('../../', import.meta.url));

function startWorkerProcess(env: NodeJS.ProcessEnv) {
  // A spawned worker has no spy on the sender, so it gets no email settings.
  const withoutEmail = { ...env };
  delete withoutEmail.BREVO_API_KEY;
  delete withoutEmail.EMAIL_FROM;
  const child = spawn(process.execPath, ['dist/worker.js'], {
    cwd: apiRoot,
    env: withoutEmail,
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

  it.each([
    [null, true],
    ['a-job-id', false],
  ])(
    'says when the start-up run is skipped (send answers %s)',
    async (jobId, skipped) => {
      const boss = {
        createQueue: vi.fn(),
        schedule: vi.fn(),
        work: vi.fn(),
        send: vi.fn().mockResolvedValue(jobId),
      };
      const logged = vi
        .spyOn(Logger.prototype, 'log')
        .mockImplementation(() => {});

      try {
        await new PlanningRunService(
          { boss } as unknown as QueueService,
          {} as BudgetWriteService,
          {} as RecurringRuleService,
          {} as GoalService,
          {} as DebtService,
          { emailEnabled: true } as NotificationCenterService,
        ).onApplicationBootstrap();

        const lines = logged.mock.calls.map((call) => String(call[0]));
        expect(
          lines.includes(
            'the start-up run was skipped: a run is already queued or active',
          ),
        ).toBe(skipped);
      } finally {
        logged.mockRestore();
      }
    },
  );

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
        // It starts without email settings, and says so (AC-6).
        expect(worker.output()).toContain(
          'email is off: BREVO_API_KEY or EMAIL_FROM is missing or invalid',
        );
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
