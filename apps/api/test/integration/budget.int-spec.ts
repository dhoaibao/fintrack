import { randomUUID } from 'node:crypto';
import {
  apiErrorSchema,
  budgetPeriod,
  budgetViewSchema,
  type BudgetView,
} from '@fintrack/shared';
import type { INestApplication } from '@nestjs/common';
import { eq, sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../../src/app.module.js';
import { BudgetService } from '../../src/budget/budget.service.js';
import { CategoryService } from '../../src/category/category.service.js';
import type { GoalWalletsService } from '../../src/goal/goal-wallets.service.js';
import type { WalletService } from '../../src/wallet/wallet.service.js';
import { TransactionService } from '../../src/transaction/transaction.service.js';
import { WorkspaceAccessService } from '../../src/workspace/workspace-access.service.js';
import {
  budgetCategoryMappings,
  budgetStartDays,
} from '../../src/budget/budget.schema.js';
import { workspaceMembers } from '../../src/workspace/workspace.schema.js';
import { createApp } from '../../src/bootstrap.js';
import { categories } from '../../src/category/category.schema.js';
import { DB } from '../../src/database/tokens.js';
import type { Db } from '../../src/database/types.js';
import { createIpAllocator, signUpAndSignIn } from './support/auth-session.js';
import { testDatabaseUrl } from './support/test-database-url.js';

const DAY_MS = 86_400_000;

/** The day in the workspace timezone, which is how the budget counts days. */
function localToday(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(new Date());
}

function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS)
    .toISOString()
    .slice(0, 10);
}

function firstOfMonth(date: string): string {
  return `${date.slice(0, 7)}-01`;
}

describe('Budget API integration', () => {
  let app: INestApplication;
  let db: Db;
  const uniqueIp = createIpAllocator('203.0.113', 60);

  async function setupMember(name: string) {
    const { agent } = await signUpAndSignIn({ app, db, name, ip: uniqueIp() });
    const wsRes = await agent.get('/api/workspaces').expect(200);
    const workspaceId = wsRes.body.workspaces[0].id as string;

    const walletsRes = await agent
      .get(`/api/workspaces/${workspaceId}/wallets`)
      .expect(200);
    const cashWalletId = walletsRes.body.wallets[0].id as string;

    const catsRes = await agent
      .get(`/api/workspaces/${workspaceId}/categories`)
      .expect(200);
    const byName = new Map<string, string>(
      (catsRes.body.categories as { id: string; name: string }[]).map(
        (category) => [category.name, category.id],
      ),
    );
    const categoryId = (category: string): string => {
      const id = byName.get(category);
      if (!id) throw new Error(`No category ${category}`);
      return id;
    };

    return {
      agent,
      workspaceId,
      cashWalletId,
      base: `/api/workspaces/${workspaceId}/budget`,
      categoryId,
      salaryCategoryId: categoryId('Lương'),
    };
  }

  function view(body: unknown): BudgetView {
    return budgetViewSchema.parse(body);
  }

  function bucketIdOf(current: BudgetView, key: string): string {
    const bucket = current.buckets.find((item) => item.key === key);
    if (!bucket) throw new Error(`No bucket ${key}`);
    return bucket.id;
  }

  beforeAll(async () => {
    app = await createApp(AppModule, { logger: false });
    await app.init();
    db = app.get<Db>(DB);
  });

  afterAll(async () => {
    await app.close();
  });

  it('opens with no plan, offers the salary, and saves the six jars (AC-1, AC-3)', async () => {
    const m = await setupMember('An');
    const today = localToday();

    const empty = view((await m.agent.get(m.base).expect(200)).body);
    expect(empty.plan).toBeNull();
    expect(empty.buckets).toEqual([]);
    expect(empty.unmapped).toEqual([]);
    expect(empty.salarySuggestion).toBeNull();

    await m.agent
      .post(`/api/workspaces/${m.workspaceId}/transactions`)
      .send({
        kind: 'income',
        amount: '32000000',
        walletId: m.cashWalletId,
        categoryId: m.salaryCategoryId,
        occurredAt: `${today}T09:00:00+07:00`,
      })
      .expect(201);

    const suggested = view((await m.agent.get(m.base).expect(200)).body);
    expect(suggested.salarySuggestion).toMatchObject({
      amount: 32_000_000n,
      categoryId: m.salaryCategoryId,
    });

    const created = await m.agent
      .post(m.base)
      .send({ method: 'jars', income: '32000000', startDay: 25 })
      .expect(201);
    const plan = view(created.body);
    expect(plan.plan).toMatchObject({
      method: 'jars',
      status: 'active',
      income: 32_000_000n,
      startDay: 25,
    });
    expect(plan.buckets.map((bucket) => bucket.name)).toEqual([
      'Thiết yếu',
      'Tiết kiệm',
      'Giáo dục',
      'Hưởng thụ',
      'Tự do tài chính',
      'Cho đi',
    ]);
    expect(plan.buckets.map((bucket) => bucket.limit)).toEqual([
      17_600_000n,
      3_200_000n,
      3_200_000n,
      3_200_000n,
      3_200_000n,
      1_600_000n,
    ]);
    // A jar to set aside is shown without a pace.
    const saving = plan.buckets.find((bucket) => bucket.key === 'savings')!;
    expect(saving.status).toBeNull();
    expect(saving.expected).toBe(0n);

    // A reload keeps the plan.
    const reloaded = view((await m.agent.get(m.base).expect(200)).body);
    expect(reloaded.plan).toEqual(plan.plan);

    // The six jars must always share the whole income.
    const essentials = bucketIdOf(plan, 'essentials');
    const refused = await m.agent
      .patch(`${m.base}/buckets/${essentials}`)
      .send({ shareBps: 5000 })
      .expect(400);
    expect(apiErrorSchema.parse(refused.body).code).toBe('VALIDATION_FAILED');

    // An income that does not divide evenly still adds up, to the đồng.
    const odd = view(
      (await m.agent.patch(m.base).send({ income: '32000001' }).expect(200))
        .body,
    );
    expect(odd.buckets.reduce((sum, bucket) => sum + bucket.limit, 0n)).toBe(
      32_000_001n,
    );

    await m.agent
      .post(m.base)
      .send({ method: 'jars', income: '1000000', startDay: 1 })
      .expect(409);
  });

  it('keeps zero-based a draft until every đồng is placed (AC-3)', async () => {
    const m = await setupMember('Bình');

    const draft = view(
      (
        await m.agent
          .post(m.base)
          .send({ method: 'zero_based', income: '5000000', startDay: 1 })
          .expect(201)
      ).body,
    );
    expect(draft.plan).toMatchObject({ status: 'draft' });
    expect(draft.unassigned).toBe(5_000_000n);

    const partly = view(
      (
        await m.agent
          .post(`${m.base}/buckets`)
          .send({ name: 'Nhà cửa', limit: '2000000' })
          .expect(201)
      ).body,
    );
    expect(partly.plan).toMatchObject({ status: 'draft' });
    expect(partly.unassigned).toBe(3_000_000n);

    // More than the income cannot be assigned at all.
    await m.agent
      .post(`${m.base}/buckets`)
      .send({ name: 'Quá tay', limit: '4000000' })
      .expect(400);

    const whole = view(
      (
        await m.agent
          .post(`${m.base}/buckets`)
          .send({ name: 'Sinh hoạt', limit: '3000000' })
          .expect(201)
      ).body,
    );
    expect(whole.plan).toMatchObject({ status: 'active' });
    expect(whole.unassigned).toBe(0n);
  });

  /**
   * A plan whose open period began at least five days ago, with a start day to
   * move to whose period began shortly before it. With `earlier`, the plan also
   * holds the period before the open one, which setup alone cannot give it.
   */
  async function planToMove(name: string, earlier: boolean) {
    const m = await setupMember(name);
    const today = localToday();
    const startDay = Math.min(Number(addDays(today, -5).slice(8)), 28);
    await m.agent
      .post(m.base)
      .send({ method: 'jars', income: '10000000', startDay })
      .expect(201);
    const open = budgetPeriod(today, startDay);
    const previous = budgetPeriod(addDays(open.start, -1), startDay);
    if (earlier) {
      await db
        .update(budgetStartDays)
        .set({ effectiveFrom: previous.start })
        .where(eq(budgetStartDays.workspaceId, m.workspaceId));
    }
    const movedStart = [1, 2, 3, 4]
      .map((days) => addDays(open.start, -days))
      .find((day) => Number(day.slice(8)) <= 28)!;
    const newDay = Number(movedStart.slice(8));

    const periodAt = async (day: string) =>
      view(
        (await m.agent.get(m.base).query({ periodStart: day }).expect(200))
          .body,
      );
    const change = async (day: number) =>
      view(
        (
          await m.agent
            .post(`${m.base}/start-day`)
            .send({ startDay: day })
            .expect(200)
        ).body,
      );
    const switchMethod = () =>
      m.agent.patch(m.base).send({ method: 'fifty_thirty_twenty' });

    return {
      ...m,
      today,
      startDay,
      open,
      previous,
      movedStart,
      newDay,
      periodAt,
      change,
      switchMethod,
    };
  }

  it('moves the open period to the new start day at once (AC-1)', async () => {
    const m = await planToMove('Chi', true);

    const changed = await m.change(m.newDay);

    expect(changed.plan).toMatchObject({ startDay: m.newDay });
    expect(changed.period).toEqual(budgetPeriod(m.today, m.newDay));
    expect(changed.period.start).toBe(m.movedStart);
    expect((await m.periodAt(m.today)).period).toEqual(changed.period);
    const cut = await m.periodAt(addDays(m.movedStart, -1));
    expect(cut.period).toEqual({
      start: m.previous.start,
      end: addDays(m.movedStart, -1),
    });

    // The cut period has ended, so the plan waits for its close.
    await m.switchMethod().expect(409);
    await m.agent
      .post(`${m.base}/close`)
      .send({ periodStart: m.previous.start })
      .expect(200);
    await m.switchMethod().expect(200);

    // The first day of a period is within the days every month has.
    await m.agent
      .post(`${m.base}/start-day`)
      .send({ startDay: 29 })
      .expect(400);
  });

  it('keeps the open start when the period before is closed (AC-2)', async () => {
    const m = await planToMove('Lam', true);
    await m.agent
      .post(`${m.base}/close`)
      .send({ periodStart: m.previous.start })
      .expect(200);
    const frozen = await m.periodAt(m.previous.start);

    const changed = await m.change(m.newDay);

    expect(changed.plan).toMatchObject({ startDay: m.newDay });
    expect(changed.period).toEqual({
      start: m.open.start,
      end: budgetPeriod(m.today, m.newDay).end,
    });
    const after = await m.periodAt(m.previous.start);
    expect(after.period).toEqual(frozen.period);
    expect(after.closedAt).toEqual(frozen.closedAt);
  });

  it('moves the first period of a plan as a new setup would (AC-3)', async () => {
    const m = await planToMove('Mai', false);

    const changed = await m.change(m.newDay);

    expect(changed.period).toEqual(budgetPeriod(m.today, m.newDay));
    const before = await m.periodAt(addDays(changed.period.start, -1));
    expect(before.plan).toBeNull();
    expect(before.period.end).toBe(addDays(changed.period.start, -1));
    await m.switchMethod().expect(200);
  });

  it('drops a start day scheduled for later (AC-4)', async () => {
    const m = await planToMove('Nam', false);
    const [row] = await db
      .select()
      .from(budgetStartDays)
      .where(eq(budgetStartDays.workspaceId, m.workspaceId));
    const scheduledFrom = addDays(m.open.end, 1);
    const schedule = () =>
      db.insert(budgetStartDays).values({
        workspaceId: m.workspaceId,
        startDay: m.newDay,
        effectiveFrom: scheduledFrom,
        bridgingEnd: null,
        previousStartDay: m.startDay,
        confirmedBy: row!.confirmedBy,
      });
    const scheduled = async () =>
      (
        await db
          .select({ from: budgetStartDays.effectiveFrom })
          .from(budgetStartDays)
          .where(eq(budgetStartDays.workspaceId, m.workspaceId))
      ).filter((item) => item.from === scheduledFrom);

    await schedule();
    const same = await m.change(m.startDay);
    expect(same.period).toEqual(m.open);
    expect(same.plan).toMatchObject({ startDay: m.startDay });
    expect(await scheduled()).toEqual([]);

    await schedule();
    await m.change(m.newDay);
    expect(await scheduled()).toEqual([]);
  });

  it('counts each expense once per method mapping and shows unmapped ones apart (AC-4)', async () => {
    const m = await setupMember('Dũng');
    const today = localToday();
    const base = `/api/workspaces/${m.workspaceId}`;

    const bank = await m.agent
      .post(`${base}/wallets`)
      .send({ type: 'bank', name: 'Vietcombank', openingBalance: '5000000' })
      .expect(201);
    const bankId = bank.body.id as string;

    const plan = view(
      (
        await m.agent
          .post(m.base)
          .send({ method: 'jars', income: '10000000', startDay: 1 })
          .expect(201)
      ).body,
    );

    // A category that the defaults do not map.
    const [pet] = await db
      .insert(categories)
      .values({
        workspaceId: m.workspaceId,
        name: `Vật nuôi ${randomUUID().slice(0, 8)}`,
        kind: 'expense',
        icon: 'heart-pulse',
        colorToken: 'sky',
      })
      .returning({ id: categories.id });
    const petId = pet!.id;

    const expense = (amount: string, categoryId: string, extra = {}) =>
      m.agent.post(`${base}/transactions`).send({
        kind: 'expense',
        amount,
        walletId: m.cashWalletId,
        categoryId,
        occurredAt: `${today}T10:00:00+07:00`,
        ...extra,
      });

    await expense('200000', m.categoryId('Ăn uống')).expect(201);
    await expense('100000', petId).expect(201);
    // A split expense counts with the part the workspace paid.
    await expense('200000', m.categoryId('Ăn uống'), {
      split: { totalAmount: '600000', peopleCount: 3 },
    }).expect(201);
    // A transfer is not spending.
    await m.agent
      .post(`${base}/transactions`)
      .send({
        kind: 'transfer',
        amount: '500000',
        walletId: m.cashWalletId,
        toWalletId: bankId,
        occurredAt: `${today}T11:00:00+07:00`,
      })
      .expect(201);
    // A soft-deleted expense no longer counts.
    const deleted = await expense('300000', m.categoryId('Ăn uống')).expect(
      201,
    );
    await m.agent.delete(`${base}/transactions/${deleted.body.id}`).expect(204);

    const before = view((await m.agent.get(m.base).expect(200)).body);
    const essentialsBefore = before.buckets.find(
      (bucket) => bucket.id === bucketIdOf(plan, 'essentials'),
    )!;
    expect(essentialsBefore.spent).toBe(400_000n);
    expect(before.unmapped).toEqual([
      { categoryId: petId, name: expect.any(String), spent: 100_000n },
    ]);

    const transactionsBefore = await m.agent
      .get(`${base}/transactions`)
      .expect(200);
    const walletsBefore = await m.agent.get(`${base}/wallets`).expect(200);

    const switched = view(
      (
        await m.agent
          .patch(m.base)
          .send({ method: 'fifty_thirty_twenty' })
          .expect(200)
      ).body,
    );
    expect(switched.buckets.map((bucket) => bucket.name)).toEqual([
      'Nhu cầu',
      'Mong muốn',
      'Tiết kiệm và trả nợ',
    ]);
    // The same spending, regrouped under the new method.
    expect(switched.buckets.map((bucket) => bucket.spent)).toEqual([
      400_000n,
      0n,
      0n,
    ]);
    expect(switched.unmapped).toEqual(before.unmapped);
    expect(
      switched.buckets.reduce((sum, bucket) => sum + bucket.spent, 0n),
    ).toBe(400_000n);

    const back = view(
      (await m.agent.patch(m.base).send({ method: 'jars' }).expect(200)).body,
    );
    expect(
      back.buckets.find(
        (bucket) => bucket.id === bucketIdOf(plan, 'essentials'),
      )!.spent,
    ).toBe(400_000n);
    expect(back.unmapped).toEqual(before.unmapped);

    // The transactions and the wallets are untouched by a method change.
    expect(
      (await m.agent.get(`${base}/transactions`).expect(200)).body,
    ).toEqual(transactionsBefore.body);
    expect((await m.agent.get(`${base}/wallets`).expect(200)).body).toEqual(
      walletsBefore.body,
    );
  });

  it('covers an over-plan envelope from "Khác" in one write (AC-5)', async () => {
    const m = await setupMember('Em');
    const today = localToday();
    const base = `/api/workspaces/${m.workspaceId}`;

    const plan = view(
      (
        await m.agent
          .post(m.base)
          .send({ method: 'jars', income: '10000000', startDay: 1 })
          .expect(201)
      ).body,
    );
    const essentials = bucketIdOf(plan, 'essentials');

    const envelope = view(
      (
        await m.agent
          .post(`${m.base}/buckets`)
          .send({ name: 'Ăn uống nhỏ', parentId: essentials, limit: '1000000' })
          .expect(201)
      ).body,
    );
    const envelopeId = envelope.buckets.find(
      (bucket) => bucket.name === 'Ăn uống nhỏ',
    )!.id;

    const other = view(
      (
        await m.agent
          .post(`${m.base}/buckets`)
          .send({
            name: 'Khác',
            parentId: essentials,
            role: 'other',
            limit: '500000',
          })
          .expect(201)
      ).body,
    );
    const otherId = other.buckets.find(
      (bucket) => bucket.name === 'Khác' && bucket.parentId === essentials,
    )!.id;

    await m.agent
      .put(`${m.base}/mapping/${m.categoryId('Cà phê')}`)
      .send({ bucketId: envelopeId })
      .expect(200);
    await m.agent
      .put(`${m.base}/mapping/${m.categoryId('Khác')}`)
      .send({ bucketId: otherId })
      .expect(200);

    const expense = (amount: string, categoryId: string) =>
      m.agent
        .post(`${base}/transactions`)
        .send({
          kind: 'expense',
          amount,
          walletId: m.cashWalletId,
          categoryId,
          occurredAt: `${today}T10:00:00+07:00`,
        })
        .expect(201);

    await expense('1200000', m.categoryId('Cà phê'));
    await expense('100000', m.categoryId('Khác'));

    const over = view((await m.agent.get(m.base).expect(200)).body);
    const envelopeNow = over.buckets.find(
      (bucket) => bucket.id === envelopeId,
    )!;
    const otherNow = over.buckets.find((bucket) => bucket.id === otherId)!;
    expect(envelopeNow).toMatchObject({
      limit: 1_000_000n,
      spent: 1_200_000n,
      status: 'over_plan',
    });
    expect(otherNow).toMatchObject({ limit: 500_000n, spent: 100_000n });

    const transactionsBefore = await m.agent
      .get(`${base}/transactions`)
      .expect(200);
    const walletsBefore = await m.agent.get(`${base}/wallets`).expect(200);

    const cover = (body: Record<string, unknown>) =>
      m.agent.post(`${m.base}/cover`).send({
        sourceBucketId: otherId,
        periodStart: over.period.start,
        expectedRevision: over.plan!.revision,
        ...body,
      });

    // A request that names limits the plan no longer has writes nothing.
    await cover({
      bucketId: envelopeId,
      amount: '200000',
      expectedBucketLimit: '999000',
      expectedSourceLimit: '500000',
    }).expect(409);
    // Only the whole amount over plan is covered.
    await cover({
      bucketId: envelopeId,
      amount: '100000',
      expectedBucketLimit: '1000000',
      expectedSourceLimit: '500000',
    }).expect(409);

    // A "Khác" that cannot hold the cover is refused, and nothing moves.
    await m.agent
      .patch(`${m.base}/buckets/${otherId}`)
      .send({ limit: '150000', expectedLimit: '500000' })
      .expect(200);
    await cover({
      bucketId: envelopeId,
      amount: '200000',
      expectedBucketLimit: '1000000',
      expectedSourceLimit: '150000',
    }).expect(409);
    const untouched = view((await m.agent.get(m.base).expect(200)).body);
    expect(
      untouched.buckets.find((bucket) => bucket.id === envelopeId)!.limit,
    ).toBe(1_000_000n);
    expect(
      untouched.buckets.find((bucket) => bucket.id === otherId)!.limit,
    ).toBe(150_000n);

    await m.agent
      .patch(`${m.base}/buckets/${otherId}`)
      .send({ limit: '500000', expectedLimit: '150000' })
      .expect(200);

    // Every write moves the revision, so the offer names the plan it sees now.
    const ready = view((await m.agent.get(m.base).expect(200)).body);
    const covered = view(
      (
        await m.agent
          .post(`${m.base}/cover`)
          .send({
            bucketId: envelopeId,
            sourceBucketId: otherId,
            periodStart: ready.period.start,
            expectedRevision: ready.plan!.revision,
            amount: '200000',
            expectedBucketLimit: '1000000',
            expectedSourceLimit: '500000',
          })
          .expect(200)
      ).body,
    );
    const raised = covered.buckets.find((bucket) => bucket.id === envelopeId)!;
    const lowered = covered.buckets.find((bucket) => bucket.id === otherId)!;
    expect(raised.limit).toBe(1_200_000n);
    expect(lowered.limit).toBe(300_000n);
    // The two limits keep their total, and the jar keeps its own.
    expect(raised.limit + lowered.limit).toBe(1_500_000n);
    expect(
      covered.buckets.find((bucket) => bucket.id === essentials)!.limit,
    ).toBe(over.buckets.find((bucket) => bucket.id === essentials)!.limit);

    // Sending the same request again covers nothing twice.
    await cover({
      bucketId: envelopeId,
      amount: '200000',
      expectedBucketLimit: '1000000',
      expectedSourceLimit: '500000',
    }).expect(409);
    const after = view((await m.agent.get(m.base).expect(200)).body);
    expect(
      after.buckets.find((bucket) => bucket.id === envelopeId)!.limit,
    ).toBe(1_200_000n);
    expect(after.buckets.find((bucket) => bucket.id === otherId)!.limit).toBe(
      300_000n,
    );

    // A cover writes no transaction and moves no balance.
    expect(
      (await m.agent.get(`${base}/transactions`).expect(200)).body,
    ).toEqual(transactionsBefore.body);
    expect((await m.agent.get(`${base}/wallets`).expect(200)).body).toEqual(
      walletsBefore.body,
    );
  });

  it('keeps a closed period frozen (AC-8)', async () => {
    const m = await setupMember('Giang');
    const base = `/api/workspaces/${m.workspaceId}`;
    const today = localToday();
    const past = firstOfMonth(addDays(firstOfMonth(today), -1));
    const inPast = addDays(past, 3);

    const plan = view(
      (
        await m.agent
          .post(m.base)
          .send({ method: 'jars', income: '10000000', startDay: 1 })
          .expect(201)
      ).body,
    );

    const expense = (date: string) =>
      m.agent
        .post(`${base}/transactions`)
        .send({
          kind: 'expense',
          amount: '250000',
          walletId: m.cashWalletId,
          categoryId: m.categoryId('Ăn uống'),
          occurredAt: `${date}T10:00:00+07:00`,
        })
        .expect(201);
    await expense(inPast);

    // The plan began before the period that is closed, which it must have.
    await db
      .update(budgetStartDays)
      .set({ effectiveFrom: past })
      .where(eq(budgetStartDays.workspaceId, m.workspaceId));

    // A period that has not ended cannot be closed.
    await m.agent
      .post(`${m.base}/close`)
      .send({ periodStart: plan.period.start })
      .expect(409);

    const closeResponse = await m.agent
      .post(`${m.base}/close`)
      .send({ periodStart: past });
    expect(closeResponse.status, JSON.stringify(closeResponse.body)).toBe(200);
    const closed = view(closeResponse.body);
    expect(closed.closedAt).not.toBeNull();
    expect(closed.period.start).toBe(past);
    expect(closed.salarySuggestion).toBeNull();
    expect(
      closed.buckets.find(
        (bucket) => bucket.id === bucketIdOf(plan, 'essentials'),
      )!.spent,
    ).toBe(250_000n);

    const frozen = (
      await m.agent.get(m.base).query({ periodStart: past }).expect(200)
    ).body as Record<string, unknown>;
    expect(frozen).toEqual(
      (await m.agent.get(m.base).query({ periodStart: past }).expect(200)).body,
    );

    // A late transaction and a changed plan leave the image as it was.
    await expense(inPast);
    await m.agent
      .patch(m.base)
      .send({ method: 'fifty_thirty_twenty' })
      .expect(200);
    await m.agent
      .patch(`${m.base}/buckets/${bucketIdOf(plan, 'essentials')}`)
      .send({ shareBps: 5000 })
      .expect(400);
    const laterPlan = view((await m.agent.get(m.base).expect(200)).body);
    await m.agent
      .patch(`${m.base}/buckets/${laterPlan.buckets[0]!.id}`)
      .send({ limit: '1' })
      .expect(400);

    expect(
      (await m.agent.get(m.base).query({ periodStart: past }).expect(200)).body,
    ).toEqual(frozen);

    // Closing it again is refused, and no transfer is written.
    await m.agent
      .post(`${m.base}/close`)
      .send({ periodStart: past })
      .expect(409);
    const transactions = await m.agent
      .get(`${base}/transactions`)
      .query({ kind: 'transfer' })
      .expect(200);
    expect(transactions.body.days).toEqual([]);
  });

  it('refuses another workspace, an absent session, and cross references (AC-7)', async () => {
    const a = await setupMember('Hà');
    const b = await setupMember('Khoa');

    const plan = view(
      (
        await a.agent
          .post(a.base)
          .send({ method: 'jars', income: '10000000', startDay: 1 })
          .expect(201)
      ).body,
    );

    // No session at all.
    const anonymous = await request(app.getHttpServer())
      .get(a.base)
      .expect(401);
    expect(apiErrorSchema.parse(anonymous.body).code).toBe('UNAUTHORIZED');

    // A member of another workspace.
    const forbidden = await b.agent.get(a.base).expect(403);
    expect(apiErrorSchema.parse(forbidden.body).code).toBe('FORBIDDEN');

    await b.agent
      .post(b.base)
      .send({ method: 'jars', income: '1000000', startDay: 1 })
      .expect(201);

    // Another workspace's category and bucket are not references it may use,
    // even under its own workspace in the path.
    const mapping = await b.agent
      .put(`${b.base}/mapping/${a.categoryId('Ăn uống')}`)
      .send({ bucketId: null })
      .expect(400);
    expect(apiErrorSchema.parse(mapping.body).code).toBe('VALIDATION_FAILED');
    await b.agent
      .put(`${b.base}/mapping/${b.categoryId('Ăn uống')}`)
      .send({ bucketId: bucketIdOf(plan, 'essentials') })
      .expect(400);

    // The foreign keys still refuse a row that would join two workspaces.
    await expect(
      db.insert(budgetCategoryMappings).values({
        workspaceId: a.workspaceId,
        method: 'jars',
        categoryId: b.categoryId('Ăn uống'),
        bucketId: bucketIdOf(plan, 'essentials'),
      }),
    ).rejects.toMatchObject({ cause: { code: '23503' } });
  });

  it('edits every jar share in one write, so a redistribution is possible (AC-3)', async () => {
    const m = await setupMember('Linh');
    // An income that no share divides evenly, so rounding has to be exact.
    const plan = view(
      (
        await m.agent
          .post(m.base)
          .send({ method: 'jars', income: '1000001', startDay: 1 })
          .expect(201)
      ).body,
    );
    const shares = plan.buckets.map((bucket) => ({
      bucketId: bucket.id,
      shareBps: bucket.shareBps!,
    }));
    // A total that is not the whole income is refused, and nothing is written.
    await m.agent
      .put(`${m.base}/shares`)
      .send({ shares: shares.map((share) => ({ ...share, shareBps: 1000 })) })
      .expect(400);
    expect(
      view((await m.agent.get(m.base).expect(200)).body).buckets.map(
        (bucket) => bucket.shareBps,
      ),
    ).toEqual(plan.buckets.map((bucket) => bucket.shareBps));

    // 6000 + 1500 + 1000 + 1000 + 400 + 100 is the whole income.
    const distribution = [6000, 1500, 1000, 1000, 400, 100];
    const rebalanced = view(
      (
        await m.agent
          .put(`${m.base}/shares`)
          .send({
            shares: shares.map((share, index) => ({
              ...share,
              shareBps: distribution[index]!,
            })),
          })
          .expect(200)
      ).body,
    );
    expect(rebalanced.buckets.map((bucket) => bucket.shareBps)).toEqual(
      distribution,
    );
    expect(
      rebalanced.buckets.reduce((sum, bucket) => sum + bucket.limit, 0n),
    ).toBe(1_000_001n);

    // A method keeps the shares it was given when the plan comes back to it.
    await m.agent
      .patch(m.base)
      .send({ method: 'fifty_thirty_twenty' })
      .expect(200);
    const back = view(
      (await m.agent.patch(m.base).send({ method: 'jars' }).expect(200)).body,
    );
    expect(back.buckets.map((bucket) => bucket.shareBps)).toEqual(
      rebalanced.buckets.map((bucket) => bucket.shareBps),
    );
  });

  it('serializes budget writes, so two allocations cannot both pass (AC-3)', async () => {
    const m = await setupMember('Mai');
    await m.agent
      .post(m.base)
      .send({ method: 'zero_based', income: '100000', startDay: 1 })
      .expect(201);

    const [first, second] = await Promise.all([
      m.agent
        .post(`${m.base}/buckets`)
        .send({ name: 'Nhà', limit: '60000' })
        .then((response) => response.status),
      m.agent
        .post(`${m.base}/buckets`)
        .send({ name: 'Ăn', limit: '60000' })
        .then((response) => response.status),
    ]);
    expect([first, second].sort()).toEqual([201, 400]);

    const after = view((await m.agent.get(m.base).expect(200)).body);
    const assigned = after.buckets.reduce(
      (sum, bucket) => sum + bucket.limit,
      0n,
    );
    expect(assigned).toBeLessThanOrEqual(100_000n);
    expect(after.unassigned).toBe(100_000n - assigned);
  });

  it('keeps the periods before the first start day out of the open one (AC-2)', async () => {
    const m = await setupMember('Nam');
    const plan = view(
      (
        await m.agent
          .post(m.base)
          .send({ method: 'jars', income: '10000000', startDay: 25 })
          .expect(201)
      ).body,
    );

    const before = view(
      (
        await m.agent
          .get(m.base)
          .query({ periodStart: addDays(plan.period.start, -1) })
          .expect(200)
      ).body,
    );
    // No day is in two periods and none is missing.
    expect(before.period.end).toBe(addDays(plan.period.start, -1));
    expect(addDays(before.period.end, 1)).toBe(plan.period.start);
  });

  it('freezes a draft as a draft and holds the plan until a period is closed (AC-8, AC-3)', async () => {
    const m = await setupMember('Oanh');
    const today = localToday();
    const past = firstOfMonth(addDays(firstOfMonth(today), -1));

    // A zero-based plan with nothing assigned is a draft.
    const plan = view(
      (
        await m.agent
          .post(m.base)
          .send({ method: 'zero_based', income: '5000000', startDay: 1 })
          .expect(201)
      ).body,
    );
    expect(plan.plan).toMatchObject({ status: 'draft' });

    // The plan began before the period that is closed.
    await db
      .update(budgetStartDays)
      .set({ effectiveFrom: past })
      .where(eq(budgetStartDays.workspaceId, m.workspaceId));

    const closed = view(
      (
        await m.agent
          .post(`${m.base}/close`)
          .send({ periodStart: past })
          .expect(200)
      ).body,
    );
    // The image keeps the status the plan had, not an assumed active one.
    expect(closed.plan).toMatchObject({
      status: 'draft',
      method: 'zero_based',
    });
    expect(closed.period.start).toBe(past);

    // A plan whose first period began earlier may not change until that period
    // is closed, so a later method cannot leak into it.
    const other = await setupMember('Phúc');
    await other.agent
      .post(other.base)
      .send({ method: 'jars', income: '10000000', startDay: 1 })
      .expect(201);
    await db
      .update(budgetStartDays)
      .set({ effectiveFrom: past })
      .where(eq(budgetStartDays.workspaceId, other.workspaceId));

    await other.agent
      .patch(other.base)
      .send({ method: 'fifty_thirty_twenty' })
      .expect(409);
    await other.agent
      .post(`${other.base}/close`)
      .send({ periodStart: past })
      .expect(200);
    await other.agent
      .patch(other.base)
      .send({ method: 'fifty_thirty_twenty' })
      .expect(200);
  });

  it('binds a cover to its own source and period (AC-5)', async () => {
    const m = await setupMember('Quyên');
    const today = localToday();
    const base = `/api/workspaces/${m.workspaceId}`;

    const plan = view(
      (
        await m.agent
          .post(m.base)
          .send({ method: 'jars', income: '10000000', startDay: 1 })
          .expect(201)
      ).body,
    );
    const essentials = bucketIdOf(plan, 'essentials');

    const add = async (name: string, limit: string, role?: 'other') =>
      view(
        (
          await m.agent
            .post(`${m.base}/buckets`)
            .send({
              name,
              parentId: essentials,
              limit,
              ...(role === undefined ? {} : { role }),
            })
            .expect(201)
        ).body,
      );
    const withEnvelope = await add('Ăn uống nhỏ', '1000000');
    const envelopeId = withEnvelope.buckets.find(
      (bucket) => bucket.name === 'Ăn uống nhỏ',
    )!.id;
    const withOther = await add('Khác', '500000', 'other');
    const otherId = withOther.buckets.find(
      (bucket) => bucket.name === 'Khác' && bucket.parentId === essentials,
    )!.id;

    await m.agent
      .put(`${m.base}/mapping/${m.categoryId('Cà phê')}`)
      .send({ bucketId: envelopeId })
      .expect(200);
    await m.agent
      .put(`${m.base}/mapping/${m.categoryId('Khác')}`)
      .send({ bucketId: otherId })
      .expect(200);
    for (const [category, amount] of [
      ['Cà phê', '1200000'],
      ['Khác', '100000'],
    ] as const) {
      await m.agent
        .post(`${base}/transactions`)
        .send({
          kind: 'expense',
          amount,
          walletId: m.cashWalletId,
          categoryId: m.categoryId(category),
          occurredAt: `${today}T10:00:00+07:00`,
        })
        .expect(201);
    }

    const before = view((await m.agent.get(m.base).expect(200)).body);
    const body = {
      bucketId: envelopeId,
      sourceBucketId: otherId,
      periodStart: before.period.start,
      expectedRevision: before.plan!.revision,
      amount: '200000',
      expectedBucketLimit: '1000000',
      expectedSourceLimit: '500000',
    };
    // Another source, another period, and a missing source write nothing.
    await m.agent
      .post(`${m.base}/cover`)
      .send({ ...body, sourceBucketId: envelopeId })
      .expect(400);
    await m.agent
      .post(`${m.base}/cover`)
      .send({ ...body, periodStart: addDays(plan.period.start, -1) })
      .expect(409);
    await m.agent
      .post(`${m.base}/cover`)
      .send({ ...body, bucketId: otherId, sourceBucketId: otherId })
      .expect(400);

    const covered = view(
      (await m.agent.post(`${m.base}/cover`).send(body).expect(200)).body,
    );
    expect(
      covered.buckets.find((bucket) => bucket.id === envelopeId)!.limit,
    ).toBe(1_200_000n);
    expect(covered.buckets.find((bucket) => bucket.id === otherId)!.limit).toBe(
      300_000n,
    );
    // The same confirmation, sent again, is stale and writes nothing, also
    // after the two limits are put back the way they were.
    await m.agent.post(`${m.base}/cover`).send(body).expect(409);
    await m.agent
      .patch(`${m.base}/buckets/${envelopeId}`)
      .send({ limit: '1000000', expectedLimit: '1200000' })
      .expect(200);
    await m.agent
      .patch(`${m.base}/buckets/${otherId}`)
      .send({ limit: '500000', expectedLimit: '300000' })
      .expect(200);
    await m.agent.post(`${m.base}/cover`).send(body).expect(409);
  });

  it('answers the contract for bad ids and for a member who is not the owner (AC-7)', async () => {
    const owner = await setupMember('Sơn');
    const guest = await setupMember('Tâm');
    await owner.agent
      .post(owner.base)
      .send({ method: 'jars', income: '10000000', startDay: 1 })
      .expect(201);

    // A path id that is not one of ours is a 404, not a crash.
    const malformedBucket = await owner.agent
      .patch(`${owner.base}/buckets/not-a-uuid`)
      .send({ limit: '1000' })
      .expect(404);
    expect(apiErrorSchema.parse(malformedBucket.body).code).toBe('NOT_FOUND');
    await owner.agent
      .put(`${owner.base}/mapping/not-a-uuid`)
      .send({ bucketId: null })
      .expect(404);

    // A member of the same workspace reads it but may not change it.
    await db.insert(workspaceMembers).values({
      workspaceId: owner.workspaceId,
      userId: (
        await db.execute(
          sql`select user_id from workspace_members where workspace_id = ${guest.workspaceId}`,
        )
      ).rows.map((row) => (row as { user_id: string }).user_id)[0]!,
      role: 'member',
    });
    await guest.agent.get(owner.base).expect(200);
    const denied = await guest.agent
      .patch(owner.base)
      .send({ income: '20000000' })
      .expect(403);
    expect(apiErrorSchema.parse(denied.body).code).toBe('FORBIDDEN');
    await guest.agent
      .post(`${owner.base}/buckets`)
      .send({ name: 'Lén', limit: '1000' })
      .expect(403);
  });

  it('carries totals larger than one entry through the wire (AC-4)', async () => {
    const m = await setupMember('Uyên');
    const today = localToday();
    const base = `/api/workspaces/${m.workspaceId}`;

    await m.agent
      .post(m.base)
      .send({ method: 'jars', income: '10000000', startDay: 1 })
      .expect(201);

    // Two entries that are each within the entry cap but add up past it.
    for (const amount of ['500000000000000', '500000000000000']) {
      await m.agent
        .post(`${base}/transactions`)
        .send({
          kind: 'expense',
          amount,
          walletId: m.cashWalletId,
          categoryId: m.categoryId('Ăn uống'),
          occurredAt: `${today}T10:00:00+07:00`,
        })
        .expect(201);
    }

    const read = await m.agent.get(m.base).expect(200);
    const total = view(read.body);
    const essentials = total.buckets.find(
      (bucket) => bucket.key === 'essentials',
    )!;
    expect(essentials.spent).toBe(1_000_000_000_000_000n);
    expect(total.spentTotal).toBe(1_000_000_000_000_000n);
    // A write still answers with the same view, not a 500 on encode.
    const afterWrite = await m.agent
      .patch(m.base)
      .send({ income: '11000000' })
      .expect(200);
    expect(view(afterWrite.body).spentTotal).toBe(1_000_000_000_000_000n);
  });

  it('takes one lock for two spellings of a workspace id (AC-3)', async () => {
    const m = await setupMember('Vy');
    await m.agent
      .post(m.base)
      .send({ method: 'zero_based', income: '100000', startDay: 1 })
      .expect(201);

    // The same workspace, written in another case: one lock, so one write wins.
    const upper = m.workspaceId.toUpperCase();
    const [first, second] = await Promise.all([
      m.agent
        .post(`/api/workspaces/${upper}/budget/buckets`)
        .send({ name: 'Nhà', limit: '60000' })
        .then((response) => response.status),
      m.agent
        .post(`${m.base}/buckets`)
        .send({ name: 'Ăn', limit: '60000' })
        .then((response) => response.status),
    ]);
    expect([first, second].sort()).toEqual([201, 400]);
    const after = view((await m.agent.get(m.base).expect(200)).body);
    expect(
      after.buckets.reduce((sum, bucket) => sum + bucket.limit, 0n),
    ).toBeLessThanOrEqual(100_000n);
  });

  it('holds the plan until every ended period is closed (AC-8)', async () => {
    const m = await setupMember('Yến');
    const today = localToday();
    const thisMonth = firstOfMonth(today);
    const lastMonth = firstOfMonth(addDays(thisMonth, -1));
    const twoMonthsAgo = firstOfMonth(addDays(lastMonth, -1));

    await m.agent
      .post(m.base)
      .send({ method: 'jars', income: '10000000', startDay: 1 })
      .expect(201);
    // The plan began two months ago, so two periods have ended since.
    await db
      .update(budgetStartDays)
      .set({ effectiveFrom: twoMonthsAgo })
      .where(eq(budgetStartDays.workspaceId, m.workspaceId));

    // Neither a configuration write nor a cover may move the plan yet.
    await m.agent
      .patch(m.base)
      .send({ method: 'fifty_thirty_twenty' })
      .expect(409);
    await m.agent.post(`${m.base}/cover`).send({}).expect(400);

    // Closing only the newer period still leaves the older one unprotected.
    await m.agent
      .post(`${m.base}/close`)
      .send({ periodStart: lastMonth })
      .expect(200);
    await m.agent
      .patch(m.base)
      .send({ method: 'fifty_thirty_twenty' })
      .expect(409);

    await m.agent
      .post(`${m.base}/close`)
      .send({ periodStart: twoMonthsAgo })
      .expect(200);
    await m.agent
      .patch(m.base)
      .send({ method: 'fifty_thirty_twenty' })
      .expect(200);
  });

  it('refuses a cover from a bucket that is not a sibling of a jar (AC-5)', async () => {
    const m = await setupMember('Anh');
    const today = localToday();
    const base = `/api/workspaces/${m.workspaceId}`;

    await m.agent
      .post(m.base)
      .send({ method: 'envelopes', income: '10000000', startDay: 1 })
      .expect(201);
    const food = view(
      (
        await m.agent
          .post(`${m.base}/buckets`)
          .send({ name: 'Ăn uống', limit: '1000000' })
          .expect(201)
      ).body,
    );
    const foodId = food.buckets.find((bucket) => bucket.name === 'Ăn uống')!.id;
    const topOther = view(
      (
        await m.agent
          .post(`${m.base}/buckets`)
          .send({ name: 'Khác', role: 'other', limit: '500000' })
          .expect(201)
      ).body,
    );
    const otherId = topOther.buckets.find(
      (bucket) => bucket.name === 'Khác' && bucket.role === 'other',
    )!.id;

    await m.agent
      .put(`${m.base}/mapping/${m.categoryId('Cà phê')}`)
      .send({ bucketId: foodId })
      .expect(200);
    await m.agent
      .post(`${base}/transactions`)
      .send({
        kind: 'expense',
        amount: '1200000',
        walletId: m.cashWalletId,
        categoryId: m.categoryId('Cà phê'),
        occurredAt: `${today}T10:00:00+07:00`,
      })
      .expect(201);

    const before = view((await m.agent.get(m.base).expect(200)).body);
    // Two buckets at the top are not a sibling of a jar.
    await m.agent
      .post(`${m.base}/cover`)
      .send({
        bucketId: foodId,
        sourceBucketId: otherId,
        periodStart: before.period.start,
        expectedRevision: before.plan!.revision,
        amount: '200000',
        expectedBucketLimit: '1000000',
        expectedSourceLimit: '500000',
      })
      .expect(400);
  });

  it('refuses a cover that would raise a limit past what it can store (AC-5)', async () => {
    const m = await setupMember('Bảo');
    const today = localToday();
    const base = `/api/workspaces/${m.workspaceId}`;
    const MAX = '999999999999999';

    const plan = view(
      (
        await m.agent
          .post(m.base)
          .send({ method: 'jars', income: '10000000', startDay: 1 })
          .expect(201)
      ).body,
    );
    const essentials = bucketIdOf(plan, 'essentials');
    const withEnvelope = view(
      (
        await m.agent
          .post(`${m.base}/buckets`)
          .send({ name: 'Lớn', parentId: essentials, limit: MAX })
          .expect(201)
      ).body,
    );
    const targetId = withEnvelope.buckets.find(
      (bucket) => bucket.name === 'Lớn',
    )!.id;
    const withOther = view(
      (
        await m.agent
          .post(`${m.base}/buckets`)
          .send({
            name: 'Khác',
            parentId: essentials,
            role: 'other',
            limit: MAX,
          })
          .expect(201)
      ).body,
    );
    const sourceId = withOther.buckets.find(
      (bucket) => bucket.name === 'Khác' && bucket.parentId === essentials,
    )!.id;
    await m.agent
      .put(`${m.base}/mapping/${m.categoryId('Cà phê')}`)
      .send({ bucketId: targetId })
      .expect(200);

    // Two entries at the cap of one entry add up to more than a limit may hold.
    for (const round of [0, 1]) {
      void round;
      await m.agent
        .post(`${base}/transactions`)
        .send({
          kind: 'expense',
          amount: MAX,
          walletId: m.cashWalletId,
          categoryId: m.categoryId('Cà phê'),
          occurredAt: `${today}T10:00:00+07:00`,
        })
        .expect(201);
    }

    const before = view((await m.agent.get(m.base).expect(200)).body);
    const target = before.buckets.find((bucket) => bucket.id === targetId)!;
    const source = before.buckets.find((bucket) => bucket.id === sourceId)!;
    const over = target.spent - target.limit;
    expect(over).toBeGreaterThan(0n);

    await m.agent
      .post(`${m.base}/cover`)
      .send({
        bucketId: targetId,
        sourceBucketId: sourceId,
        periodStart: before.period.start,
        expectedRevision: before.plan!.revision,
        amount: over.toString(),
        expectedBucketLimit: target.limit.toString(),
        expectedSourceLimit: source.limit.toString(),
      })
      .expect(400);
    const after = view((await m.agent.get(m.base).expect(200)).body);
    expect(after.buckets.find((bucket) => bucket.id === targetId)!.limit).toBe(
      target.limit,
    );
    expect(after.buckets.find((bucket) => bucket.id === sourceId)!.limit).toBe(
      source.limit,
    );
  });

  it('takes every jar once in a share update (AC-3)', async () => {
    const m = await setupMember('Cẩm');
    const plan = view(
      (
        await m.agent
          .post(m.base)
          .send({ method: 'jars', income: '10000000', startDay: 1 })
          .expect(201)
      ).body,
    );
    const shares = plan.buckets.map((bucket) => ({
      bucketId: bucket.id,
      shareBps: bucket.shareBps!,
    }));
    await m.agent
      .put(`${m.base}/shares`)
      .send({ shares: shares.slice(0, 5) })
      .expect(400);
    await m.agent
      .put(`${m.base}/shares`)
      .send({ shares: [shares[0], shares[0], ...shares.slice(2)] })
      .expect(400);
  });

  it('keeps the periods before the plan out of its history (AC-8)', async () => {
    const m = await setupMember('Duyên');
    const today = localToday();
    const lastMonth = firstOfMonth(addDays(firstOfMonth(today), -1));

    await m.agent
      .post(m.base)
      .send({ method: 'jars', income: '10000000', startDay: 1 })
      .expect(201);

    // A period that ended before the plan began holds no plan of its own.
    const before = view(
      (await m.agent.get(m.base).query({ periodStart: lastMonth }).expect(200))
        .body,
    );
    expect(before.plan).toBeNull();
    expect(before.buckets).toEqual([]);
    await m.agent
      .post(`${m.base}/close`)
      .send({ periodStart: lastMonth })
      .expect(409);

    // A method change does not leak into it either.
    await m.agent
      .patch(m.base)
      .send({ method: 'fifty_thirty_twenty' })
      .expect(200);
    const after = view(
      (await m.agent.get(m.base).query({ periodStart: lastMonth }).expect(200))
        .body,
    );
    expect(after.plan).toBeNull();
  });

  it('reads a whole view on one connection (AC-3)', async () => {
    const m = await setupMember('Giang');
    await m.agent
      .post(m.base)
      .send({ method: 'jars', income: '10000000', startDay: 1 })
      .expect(201);

    // A pool of one slot: a view that asked the pool for a second connection
    // while holding the snapshot would wait for itself.
    const pool = new pg.Pool({
      connectionString: testDatabaseUrl(),
      max: 1,
    });
    const db = drizzle(pool);
    const reads: string[] = [];
    const stub = {
      sumNetTransfersInto: async (
        _workspaceId: string,
        _walletIds: readonly string[],
        _period: unknown,
        _timezone: string,
        _exceptTitles: readonly string[],
        reader = db,
      ) => {
        await reader.execute(sql`select 1 as one`);
        reads.push('net');
        return 0n;
      },
      sumExpensesByCategory: async (
        _workspaceId: string,
        _period: unknown,
        _timezone: string,
        reader = db,
      ) => {
        await reader.execute(sql`select 1 as one`);
        reads.push('sum');
        return new Map<string, bigint>();
      },
      findLatestIncome: async (
        _workspaceId: string,
        _categoryIds: readonly string[],
        reader = db,
      ) => {
        await reader.execute(sql`select 1 as one`);
        reads.push('salary');
        return null;
      },
    } as unknown as TransactionService;
    const ids = async (_workspaceId: string, reader = db) => {
      await reader.execute(sql`select 1 as one`);
      reads.push('wallets');
      return [];
    };
    const service = new BudgetService(
      db,
      new WorkspaceAccessService(db),
      new CategoryService(db),
      stub,
      { savingsWalletIds: ids } as unknown as WalletService,
      { liveWalletIds: ids } as unknown as GoalWalletsService,
    );

    try {
      const withPlan = await service.getView(m.workspaceId);
      expect(withPlan.plan?.income).toBe(10_000_000n);
      expect(reads).toEqual(['sum', 'wallets', 'wallets', 'net']);

      // A workspace without a plan reads its salary offer inside the same slot.
      const other = await setupMember('Hạnh');
      const offered = await service.getView(other.workspaceId);
      expect(offered.plan).toBeNull();
      expect(reads).toContain('salary');
    } finally {
      await pool.end();
    }
  });

  it('refuses a limit written against a limit that has moved (AC-5)', async () => {
    const m = await setupMember('Huyền');
    const plan = view(
      (
        await m.agent
          .post(m.base)
          .send({ method: 'jars', income: '10000000', startDay: 1 })
          .expect(201)
      ).body,
    );
    const essentials = bucketIdOf(plan, 'essentials');
    const withEnvelope = view(
      (
        await m.agent
          .post(`${m.base}/buckets`)
          .send({ name: 'Ăn uống nhỏ', parentId: essentials, limit: '1000000' })
          .expect(201)
      ).body,
    );
    const envelopeId = withEnvelope.buckets.find(
      (bucket) => bucket.name === 'Ăn uống nhỏ',
    )!.id;

    // A draft opened at 1.000.000, then a newer limit arrives.
    await m.agent
      .patch(`${m.base}/buckets/${envelopeId}`)
      .send({ limit: '1200000', expectedLimit: '1000000' })
      .expect(200);
    // Saving the old draft would put the old limit back; it is refused.
    await m.agent
      .patch(`${m.base}/buckets/${envelopeId}`)
      .send({ limit: '1000000', expectedLimit: '1000000' })
      .expect(409);
    const after = view((await m.agent.get(m.base).expect(200)).body);
    expect(
      after.buckets.find((bucket) => bucket.id === envelopeId)!.limit,
    ).toBe(1_200_000n);
    // A limit is never written without saying which one it replaces.
    await m.agent
      .patch(`${m.base}/buckets/${envelopeId}`)
      .send({ limit: '1000000' })
      .expect(400);
  });
});
