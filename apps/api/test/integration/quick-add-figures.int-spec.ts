import { quickAddFiguresSchema } from '@fintrack/shared';
import type { INestApplication } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { QuickAddService } from '../../src/ai/quick-add.service.js';
import { aiParses, type AiParseStatus } from '../../src/ai/ai.schema.js';
import { AppModule } from '../../src/app.module.js';
import { createApp } from '../../src/bootstrap.js';
import { DB } from '../../src/database/tokens.js';
import type { Db } from '../../src/database/types.js';
import { workspaces } from '../../src/workspace/workspace.schema.js';
import { createIpAllocator, signUpAndSignIn } from './support/auth-session.js';
import { fakeModel } from './support/fake-model.js';

interface Recorded {
  at: string;
  latencyMs: number;
  status?: AiParseStatus;
  /** For a parse that was saved. */
  correct?: boolean;
  firstFailed?: boolean | null;
}

const empty = {
  parses: 0,
  saved: 0,
  correctFirstTry: 0,
  averageLatencyMs: null,
  firstProviderFailed: 0,
};

const monthInHoChiMinh = (date: Date) =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
  }).format(date);

describe('Monthly figures of quick add', () => {
  // A range that no other file uses: the rate limit counts in the database,
  // which the files share.
  const uniqueIp = createIpAllocator('198.19.1', 10);
  let app: INestApplication;
  let db: Db;
  let service: QuickAddService;

  beforeAll(async () => {
    app = await createApp(AppModule, { logger: false });
    await app.init();
    db = app.get<Db>(DB);
    service = app.get(QuickAddService);
  });

  afterAll(async () => {
    vi.restoreAllMocks();
    await app.close();
  });

  async function member() {
    const { agent, user } = await signUpAndSignIn({
      app,
      db,
      name: 'Figures',
      ip: uniqueIp(),
    });
    const res = await agent.get('/api/workspaces').expect(200);
    const workspaceId = res.body.workspaces[0].id as string;
    await db
      .update(workspaces)
      .set({ timezone: 'Asia/Ho_Chi_Minh' })
      .where(eq(workspaces.id, workspaceId));

    const record = (...parses: Recorded[]) =>
      db.insert(aiParses).values(
        parses.map(({ at, status = 'parsed', ...parse }) => ({
          workspaceId,
          createdBy: user.id,
          inputText: 'cf 35k',
          status,
          latencyMs: parse.latencyMs,
          firstProviderFailed: parse.firstFailed ?? null,
          result: [],
          savedItems: status === 'parsed' ? null : [],
          correctFirstTry:
            status === 'parsed' ? null : (parse.correct ?? false),
          createdAt: new Date(at),
        })),
      );

    return { agent, workspaceId, record };
  }

  it('counts the calendar month of the workspace timezone at both edges (AC-1)', async () => {
    const { workspaceId, record } = await member();
    // November begins and ends seven hours before it does in UTC. Each latency
    // is a different bit, so an average says which parses it covers.
    await record(
      { at: '2026-10-31T16:59:59.999Z', latencyMs: 1 },
      { at: '2026-10-31T17:00:00.000Z', latencyMs: 2 },
      { at: '2026-11-30T16:59:59.999Z', latencyMs: 4 },
      { at: '2026-11-30T17:00:00.000Z', latencyMs: 8 },
    );
    const at = (now: string) => service.figures(workspaceId, new Date(now));

    await expect(at('2026-11-15T03:00:00Z')).resolves.toEqual({
      ...empty,
      month: '2026-11',
      parses: 2,
      averageLatencyMs: 3,
    });
    // The first instant of November there, while it is still October in UTC.
    await expect(at('2026-10-31T17:00:00.000Z')).resolves.toMatchObject({
      month: '2026-11',
      parses: 2,
      averageLatencyMs: 3,
    });
    // The last instant of October there.
    await expect(at('2026-10-31T16:59:59.999Z')).resolves.toMatchObject({
      month: '2026-10',
      parses: 1,
      averageLatencyMs: 1,
    });
    await expect(at('2026-11-30T17:00:00.000Z')).resolves.toMatchObject({
      month: '2026-12',
      parses: 1,
      averageLatencyMs: 8,
    });
  });

  it('counts saves, undone ones too, and averages over every parse (AC-2)', async () => {
    const { workspaceId, record } = await member();
    const at = '2026-11-10T03:00:00Z';
    await record(
      // With no profile tried, and never saved.
      { at, latencyMs: 10 },
      { at, latencyMs: 100, status: 'saved', correct: true, firstFailed: true },
      { at, latencyMs: 1000, status: 'saved', firstFailed: false },
      { at, latencyMs: 5, status: 'undone', correct: true },
      { at, latencyMs: 8, status: 'undone', firstFailed: true },
    );

    await expect(
      service.figures(workspaceId, new Date('2026-11-15T03:00:00Z')),
    ).resolves.toEqual({
      month: '2026-11',
      parses: 5,
      saved: 4,
      correctFirstTry: 2,
      // 1123 / 5 is 224.6.
      averageLatencyMs: 225,
      firstProviderFailed: 2,
    });
  });

  it('gives zeros and no average for a month without parses (AC-2)', async () => {
    const { workspaceId, record } = await member();
    await record({
      at: '2026-10-10T03:00:00Z',
      latencyMs: 50,
      status: 'saved',
      correct: true,
      firstFailed: true,
    });

    await expect(
      service.figures(workspaceId, new Date('2026-11-15T03:00:00Z')),
    ).resolves.toEqual({ ...empty, month: '2026-11' });
  });

  it('counts only the parses of its own workspace (AC-3)', async () => {
    const own = await member();
    const other = await member();
    const at = '2026-11-10T03:00:00Z';
    await own.record({ at, latencyMs: 20 });
    await other.record(
      { at, latencyMs: 900, status: 'saved', correct: true, firstFailed: true },
      { at, latencyMs: 900 },
    );

    await expect(
      service.figures(own.workspaceId, new Date('2026-11-15T03:00:00Z')),
    ).resolves.toEqual({
      ...empty,
      month: '2026-11',
      parses: 1,
      averageLatencyMs: 20,
    });
  });

  it('answers a member for the month that it is now', async () => {
    const { agent, workspaceId } = await member();
    const path = `/api/workspaces/${workspaceId}/quick-add/parses`;
    fakeModel(app);
    const before = monthInHoChiMinh(new Date());
    await agent.post(path).send({ text: 'cf 35k' }).expect(201);

    const res = await agent.get(`${path}/figures`).expect(200);

    const figures = quickAddFiguresSchema.strict().parse(res.body);
    expect(figures).toMatchObject({
      parses: 1,
      saved: 0,
      correctFirstTry: 0,
      firstProviderFailed: 0,
    });
    expect(figures.averageLatencyMs).not.toBeNull();
    expect([before, monthInHoChiMinh(new Date())]).toContain(figures.month);
  });
});
