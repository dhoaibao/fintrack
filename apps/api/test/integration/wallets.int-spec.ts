import { randomUUID } from 'node:crypto';
import {
  apiErrorSchema,
  overviewInsightsSchema,
  overviewSchema,
  quickAddParseSchema,
  walletSchema,
  type Wallet,
} from '@fintrack/shared';
import type { INestApplication } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../../src/app.module.js';
import { createApp } from '../../src/bootstrap.js';
import { DB } from '../../src/database/tokens.js';
import type { Db } from '../../src/database/types.js';
import { workspaces } from '../../src/workspace/workspace.schema.js';
import { createIpAllocator, signUpAndSignIn } from './support/auth-session.js';
import { fakeModel } from './support/fake-model.js';

/** A day of the month `back` months ago, at noon in the workspace. */
function noon(back: number, day = 15): string {
  const today = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(new Date());
  const [year, month] = today.split('-').map(Number) as [number, number];
  const date = new Date(Date.UTC(year, month - 1 - back, day));
  return `${date.toISOString().slice(0, 10)}T12:00:00+07:00`;
}

describe('Wallets integration', () => {
  let app: INestApplication;
  let db: Db;
  const uniqueIp = createIpAllocator('198.19.4', 10);

  beforeAll(async () => {
    app = await createApp(AppModule, { logger: false });
    await app.init();
    db = app.get<Db>(DB);
  });

  afterAll(async () => {
    await app.close();
  });

  async function setupMember(name: string) {
    const { agent } = await signUpAndSignIn({
      app,
      db,
      name,
      ip: uniqueIp(),
    });
    const listed = await agent.get('/api/workspaces').expect(200);
    const workspaceId = listed.body.workspaces[0].id as string;
    const base = `/api/workspaces/${workspaceId}`;
    const list = async (): Promise<Wallet[]> =>
      (
        (await agent.get(`${base}/wallets`).expect(200)).body
          .wallets as unknown[]
      ).map((wallet) => walletSchema.parse(wallet));
    const create = async (body: Record<string, unknown>) =>
      walletSchema.parse(
        (
          await agent
            .post(`${base}/wallets`)
            .send({
              type: 'bank',
              name: 'Techcombank',
              openingBalance: '0',
              ...body,
            })
            .expect(201)
        ).body,
      );
    const edit = (walletId: string, body: object) =>
      agent.patch(`${base}/wallets/${walletId}`).send(body);
    const order = (ids: string[]) =>
      agent.put(`${base}/wallets/order`).send({ ids });
    const category = async (kind: 'expense' | 'income') =>
      (
        (await agent.get(`${base}/categories`).expect(200)).body.categories as {
          id: string;
          kind: string;
        }[]
      ).find((each) => each.kind === kind)!.id;
    return { agent, workspaceId, base, list, create, edit, order, category };
  }

  it('creates a wallet with its fields, and one without them (AC-1)', async () => {
    const m = await setupMember('An');

    const savings = await m.create({
      type: 'savings',
      name: 'Vietcombank',
      openingBalance: '56820000',
      color: 'orange',
      last4: '0931',
      includeInNetWorth: false,
    });
    const cash = await m.create({ type: 'cash', name: 'Ví tay' });

    expect(savings).toMatchObject({
      type: 'savings',
      color: 'orange',
      last4: '0931',
      includeInNetWorth: false,
      balance: 56_820_000n,
    });
    expect(cash).toMatchObject({
      color: null,
      last4: null,
      includeInNetWorth: true,
    });
    expect((await m.list()).at(-2)).toEqual(savings);
  });

  it('edits what is sent, and clears the digits of a wallet made cash (AC-1)', async () => {
    const m = await setupMember('Bình');
    const bank = await m.create({ openingBalance: '700000', last4: '2048' });

    const renamed = walletSchema.parse(
      (
        await m
          .edit(bank.id, {
            name: 'MoMo',
            type: 'ewallet',
            color: 'pink',
            includeInNetWorth: false,
          })
          .expect(200)
      ).body,
    );
    expect(renamed).toEqual({
      ...bank,
      name: 'MoMo',
      type: 'ewallet',
      color: 'pink',
      includeInNetWorth: false,
    });
    const cash = walletSchema.parse(
      (await m.edit(bank.id, { type: 'cash' }).expect(200)).body,
    );
    expect(cash).toMatchObject({ type: 'cash', last4: null, color: 'pink' });
    expect((await m.list()).at(-1)).toEqual(cash);
  });

  it('refuses what an edit may not hold, and changes nothing (AC-1)', async () => {
    const m = await setupMember('Chi');
    const bank = await m.create({});
    const cash = await m.create({ type: 'cash', name: 'Ví tay' });
    const credit = await m.create({
      type: 'credit',
      name: 'Thẻ',
      creditLimit: '1000000',
    });
    const before = await m.list();

    for (const [walletId, body] of [
      [bank.id, {}],
      [bank.id, { type: 'credit' }],
      [credit.id, { type: 'bank' }],
      [bank.id, { openingBalance: '5' }],
      [credit.id, { creditLimit: '5' }],
      [cash.id, { last4: '1234' }],
      [bank.id, { last4: '12' }],
      [bank.id, { name: 'a,b' }],
      [bank.id, { color: 'red' }],
    ] as const) {
      const response = await m.edit(walletId, body).expect(400);
      expect(apiErrorSchema.parse(response.body).code).toBe(
        'VALIDATION_FAILED',
      );
    }
    expect(await m.list()).toEqual(before);
  });

  it('keeps a wallet from another workspace (AC-1)', async () => {
    const m = await setupMember('Dung');
    const stranger = await setupMember('Giang');
    const bank = await m.create({});

    await stranger.edit(bank.id, { name: 'Của tôi' }).expect(404);
    await stranger.edit(randomUUID(), { name: 'Của tôi' }).expect(404);
    await stranger.agent
      .patch(`${m.base}/wallets/${bank.id}`)
      .send({ name: 'Của tôi' })
      .expect(403);
    await stranger.agent
      .put(`${m.base}/wallets/order`)
      .send({ ids: [bank.id] })
      .expect(403);
    expect((await m.list()).at(-1)!.name).toBe('Techcombank');
  });

  it('lists in the order given, with a new wallet last, and refuses a part of it (AC-2)', async () => {
    const m = await setupMember('Hà');
    const bank = await m.create({});
    const momo = await m.create({ type: 'ewallet', name: 'MoMo' });
    const [cash] = await m.list();
    const ids = async () => (await m.list()).map((wallet) => wallet.id);
    // Oldest first while nothing was ordered.
    expect(await ids()).toEqual([cash!.id, bank.id, momo.id]);

    const ordered = [momo.id, cash!.id, bank.id];
    const answer = await m.order(ordered).expect(200);
    expect(
      (answer.body.wallets as { id: string }[]).map((wallet) => wallet.id),
    ).toEqual(ordered);
    const savings = await m.create({ type: 'savings', name: 'Sổ' });
    expect(await ids()).toEqual([...ordered, savings.id]);

    const other = await setupMember('Khoa');
    const [foreign] = await other.list();
    for (const wrong of [
      ordered,
      [...ordered, savings.id, foreign!.id],
      [...ordered, foreign!.id],
      [...ordered, momo.id],
    ]) {
      const response = await m.order(wrong).expect(400);
      expect(apiErrorSchema.parse(response.body).code).toBe(
        'VALIDATION_FAILED',
      );
    }
    expect(await ids()).toEqual([...ordered, savings.id]);
  });

  it('gives quick add the first wallet of the order as its default (AC-2)', async () => {
    const m = await setupMember('Lan');
    fakeModel(app);
    const bank = await m.create({});
    const [cash] = await m.list();
    const walletOfParse = async () => {
      const response = await m.agent
        .post(`${m.base}/quick-add/parses`)
        .send({ text: 'phở 35k' })
        .expect(201);
      return quickAddParseSchema.parse(response.body).items[0]!.parsed.walletId;
    };
    expect(await walletOfParse()).toBe(cash!.id);

    await m.order([bank.id, cash!.id]).expect(200);

    expect(await walletOfParse()).toBe(bank.id);
  });

  it('leaves an uncounted wallet out of total assets and their past (AC-3)', async () => {
    const m = await setupMember('Mai');
    // The series starts no earlier than the workspace.
    await db
      .update(workspaces)
      .set({ createdAt: new Date(noon(2)) })
      .where(eq(workspaces.id, m.workspaceId));
    const kept = await m.create({ openingBalance: '1000000' });
    const left = await m.create({ name: 'Giữ hộ', openingBalance: '500000' });
    const income = await m.category('income');
    const expense = await m.category('expense');
    const add = (body: object) =>
      m.agent.post(`${m.base}/transactions`).send(body).expect(201);
    await add({
      kind: 'income',
      amount: '300000',
      walletId: kept.id,
      categoryId: income,
      occurredAt: noon(1),
    });
    await add({
      kind: 'transfer',
      amount: '200000',
      walletId: kept.id,
      toWalletId: left.id,
      occurredAt: noon(1),
    });
    await add({
      kind: 'expense',
      amount: '50000',
      walletId: left.id,
      categoryId: expense,
      occurredAt: new Date().toISOString(),
    });
    const read = async () => {
      const overview = overviewSchema.parse(
        (await m.agent.get(`${m.base}/overview`).expect(200)).body,
      );
      const insights = overviewInsightsSchema.parse(
        (await m.agent.get(`${m.base}/overview/insights`).expect(200)).body,
      );
      const budget = (await m.agent.get(`${m.base}/budget`).expect(200)).body;
      return { overview, insights, budget };
    };

    const before = await read();
    expect(before.overview.totalAssets).toBe(1_750_000n);
    expect(before.insights.assets.map((point) => point.total)).toEqual([
      1_500_000n,
      1_800_000n,
      1_750_000n,
    ]);

    await m.edit(left.id, { includeInNetWorth: false }).expect(200);
    const after = await read();

    expect(after.overview.totalAssets).toBe(1_100_000n);
    expect(after.insights.assets.map((point) => point.total)).toEqual([
      1_000_000n,
      1_100_000n,
      1_100_000n,
    ]);
    expect(after.overview.monthIncome).toBe(before.overview.monthIncome);
    expect(after.overview.monthExpense).toBe(before.overview.monthExpense);
    expect(after.insights.spending).toEqual(before.insights.spending);
    expect(after.insights.income).toEqual(before.insights.income);
    expect(after.budget).toEqual(before.budget);
  });
});
