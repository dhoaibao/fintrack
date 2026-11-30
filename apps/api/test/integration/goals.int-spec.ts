import {
  apiErrorSchema,
  budgetPeriod,
  goalsViewSchema,
  monthOf,
  addMonths,
  transactionListSchema,
  type GoalsView,
} from '@fintrack/shared';
import type { INestApplication } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../../src/app.module.js';
import { createApp } from '../../src/bootstrap.js';
import { budgetPeriodSnapshots } from '../../src/budget/budget.schema.js';
import { DB } from '../../src/database/tokens.js';
import type { Db } from '../../src/database/types.js';
import { goals } from '../../src/goal/goal.schema.js';
import { transactions } from '../../src/transaction/transaction.schema.js';
import { wallets } from '../../src/wallet/wallet.schema.js';
import {
  workspaceMembers,
  workspaces,
} from '../../src/workspace/workspace.schema.js';
import { createIpAllocator } from './support/auth-session.js';
import { addDays, localToday, recurringMember } from './support/recurring.js';

const UNKNOWN_ID = '11111111-1111-4111-8111-111111111111';
const THIS_MONTH = monthOf(localToday());

describe('goals and funds', () => {
  let app: INestApplication;
  let db: Db;
  const uniqueIp = createIpAllocator('198.18.3', 10);

  beforeAll(async () => {
    app = await createApp(AppModule, { logger: false });
    await app.init();
    db = app.get<Db>(DB);
  });

  afterAll(async () => {
    await app.close();
  });

  async function member(name: string) {
    const m = await recurringMember(app, db, name, uniqueIp());
    const goalsPath = `${m.base}/goals`;

    async function wallet(
      type: string,
      openingBalance = '0',
      walletName = `Ví ${type}`,
    ): Promise<string> {
      const response = await m.agent
        .post(`${m.base}/wallets`)
        .send({
          type,
          name: walletName,
          openingBalance,
          ...(type === 'credit' && { creditLimit: '10000000' }),
        })
        .expect(201);
      return (response.body.id ?? response.body.wallet.id) as string;
    }

    async function view(): Promise<GoalsView> {
      const response = await m.agent.get(goalsPath).expect(200);
      return goalsViewSchema.parse(response.body);
    }

    const sinking = (values: Record<string, unknown> = {}) => ({
      kind: 'sinking',
      name: 'Tết 2027',
      icon: 'gift',
      target: '15000000',
      deadline: addMonths(THIS_MONTH, 2),
      newWallet: {
        name: 'Tiết kiệm Tết',
        type: 'bank',
        openingBalance: '8500000',
      },
      ...values,
    });

    async function createGoal(body: unknown): Promise<GoalsView> {
      const response = await m.agent.post(goalsPath).send(body as object);
      if (response.status !== 201) {
        throw new Error(`No goal: ${JSON.stringify(response.body)}`);
      }
      return goalsViewSchema.parse(response.body);
    }

    return { ...m, goalsPath, wallet, view, sinking, createGoal };
  }

  type Member = Awaited<ReturnType<typeof member>>;

  const storedGoals = (workspaceId: string) =>
    db.select().from(goals).where(eq(goals.workspaceId, workspaceId));
  const storedWallets = (workspaceId: string) =>
    db.select().from(wallets).where(eq(wallets.workspaceId, workspaceId));
  const storedTransactions = (workspaceId: string) =>
    db
      .select()
      .from(transactions)
      .where(eq(transactions.workspaceId, workspaceId));

  async function balanceOf(m: Member, walletId: string): Promise<string> {
    const response = await m.agent.get(`${m.base}/wallets`).expect(200);
    return (response.body.wallets as { id: string; balance: string }[]).find(
      (wallet) => wallet.id === walletId,
    )!.balance;
  }

  it('creates a fund and a goal, with saved equal to the wallet (AC-3)', async () => {
    const m = await member('An');
    const fundWallet = await m.wallet('ewallet', '52000000');

    await m.createGoal({
      kind: 'emergency',
      months: 6,
      walletId: fundWallet,
    });
    const view = await m.createGoal(
      m.sinking({
        auto: {
          enabled: true,
          amount: '1500000',
          day: 5,
          walletId: m.walletId,
        },
      }),
    );

    expect(view.emergency).toMatchObject({
      kind: 'emergency',
      name: 'Quỹ khẩn cấp',
      walletId: fundWallet,
      saved: 52_000_000n,
      months: 6,
      // A new workspace has no complete period yet, so no average.
      target: null,
      runwayTenths: null,
    });
    const [goal] = view.goals;
    expect(goal).toMatchObject({
      name: 'Tết 2027',
      icon: 'gift',
      saved: 8_500_000n,
      target: 15_000_000n,
      percent: 56,
      neededPerMonth: 3_250_000n,
      status: 'behind',
    });
    expect(goal!.auto).toMatchObject({ enabled: true, amount: 1_500_000n });
    expect(goal!.auto!.nextOn!.slice(8)).toBe('05');
    expect(goal!.auto!.nextOn! >= localToday()).toBe(true);
    expect(view.totals).toEqual({
      saved: 60_500_000n,
      count: 2,
      autoMonthly: 1_500_000n,
      autoCount: 1,
    });
    expect(await balanceOf(m, goal!.walletId)).toBe('8500000');
  });

  it('edits and deletes a goal and keeps its wallet (AC-3)', async () => {
    const m = await member('Bình');
    const created = await m.createGoal(m.sinking());
    const goal = created.goals[0]!;
    const one = `${m.goalsPath}/${goal.id}`;

    const edited = goalsViewSchema.parse(
      (
        await m.agent
          .patch(one)
          .send({ name: 'Tết', icon: 'home', target: '9000000' })
          .expect(200)
      ).body,
    );
    expect(edited.goals[0]).toMatchObject({
      name: 'Tết',
      icon: 'home',
      target: 9_000_000n,
      deadline: goal.deadline,
    });

    await m.agent.delete(one).expect(204);
    expect((await m.view()).goals).toEqual([]);
    await m.agent.delete(one).expect(404);
    await m.agent.patch(one).send({ name: 'x' }).expect(404);
    expect(await balanceOf(m, goal.walletId)).toBe('8500000');
    // The wallet is free for another goal.
    const again = await m.createGoal(
      m.sinking({ newWallet: undefined, walletId: goal.walletId }),
    );
    expect(again.goals).toHaveLength(1);
  });

  it('lets members read only, and shows nothing across workspaces (AC-3)', async () => {
    const owner = await member('Chi');
    const guest = await member('Dung');
    const stranger = await member('Giang');
    const created = await owner.createGoal(owner.sinking());
    const goalId = created.goals[0]!.id;
    await db.insert(workspaceMembers).values({
      workspaceId: owner.workspaceId,
      userId: guest.userId,
      role: 'member',
    });
    const one = `${owner.goalsPath}/${goalId}`;
    const writes = (agent: Member['agent']) => [
      () => agent.post(owner.goalsPath).send(owner.sinking()),
      () => agent.patch(one).send({ name: 'x' }),
      () => agent.delete(one),
      () =>
        agent
          .post(`${one}/contributions`)
          .send({ direction: 'in', amount: '1', walletId: owner.walletId }),
    ];
    const before = {
      goals: await storedGoals(owner.workspaceId),
      wallets: await storedWallets(owner.workspaceId),
      transactions: await storedTransactions(owner.workspaceId),
    };

    await guest.agent.get(owner.goalsPath).expect(200);
    for (const write of writes(guest.agent)) {
      const response = await write();
      expect(response.status).toBe(403);
      expect(apiErrorSchema.parse(response.body).code).toBe('FORBIDDEN');
    }
    await stranger.agent.get(owner.goalsPath).expect(403);
    for (const write of writes(stranger.agent)) {
      expect((await write()).status).toBe(403);
    }
    // Another workspace's goal under one's own path, and an unknown id.
    for (const id of [goalId, UNKNOWN_ID, 'not-an-id']) {
      const path = `${stranger.goalsPath}/${id}`;
      await stranger.agent.patch(path).send({ name: 'x' }).expect(404);
      await stranger.agent.delete(path).expect(404);
      await stranger.agent
        .post(`${path}/contributions`)
        .send({ direction: 'in', amount: '1', walletId: stranger.walletId })
        .expect(404);
    }
    expect((await stranger.view()).goals).toEqual([]);
    expect({
      goals: await storedGoals(owner.workspaceId),
      wallets: await storedWallets(owner.workspaceId),
      transactions: await storedTransactions(owner.workspaceId),
    }).toEqual(before);
  });

  it('refuses a bad goal and writes nothing, not even its new wallet (AC-4)', async () => {
    const m = await member('Hà');
    const other = await member('Hải');
    const credit = await m.wallet('credit');
    const free = await m.wallet('bank');
    const taken = (await m.createGoal(m.sinking())).goals[0]!.walletId;
    await m.createGoal({ kind: 'emergency', months: 6, walletId: free });
    const spare = await m.wallet('cash');
    const counts = async () => [
      (await storedGoals(m.workspaceId)).length,
      (await storedWallets(m.workspaceId)).length,
    ];
    const before = await counts();
    const auto = (values: Record<string, unknown>) => ({
      auto: {
        enabled: true,
        amount: '1000',
        day: 5,
        walletId: m.walletId,
        ...values,
      },
    });
    const existing = (walletId: string) => ({
      newWallet: undefined,
      walletId,
    });

    const refusals: [string, unknown, number][] = [
      ['a credit wallet', m.sinking(existing(credit)), 400],
      ['a taken wallet', m.sinking(existing(taken)), 409],
      ['a foreign wallet', m.sinking(existing(other.walletId)), 400],
      ['both wallets', m.sinking({ walletId: spare }), 400],
      ['no wallet', m.sinking({ newWallet: undefined }), 400],
      ['a second fund', { kind: 'emergency', months: 3, walletId: spare }, 409],
      [
        'a past deadline',
        m.sinking({ deadline: addMonths(THIS_MONTH, -1) }),
        400,
      ],
      ['a credit source', m.sinking(auto({ walletId: credit })), 400],
      ['a foreign source', m.sinking(auto({ walletId: other.walletId })), 400],
      [
        'the goal wallet as source',
        m.sinking({ ...existing(spare), ...auto({ walletId: spare }) }),
        400,
      ],
      ['day 29', m.sinking(auto({ day: 29 })), 400],
      ['13 months', { kind: 'emergency', months: 13, walletId: spare }, 400],
      ['no months', { kind: 'emergency', months: 0, walletId: spare }, 400],
      ['a zero target', m.sinking({ target: '0' }), 400],
      [
        'a credit new wallet',
        m.sinking({
          newWallet: { name: 'Thẻ', type: 'credit', openingBalance: '0' },
        }),
        400,
      ],
    ];
    for (const [what, body, status] of refusals) {
      const response = await m.agent.post(m.goalsPath).send(body as object);
      expect(response.status, what).toBe(status);
    }
    expect(await counts()).toEqual(before);

    const view = await m.view();
    const sinkingPath = `${m.goalsPath}/${view.goals[0]!.id}`;
    const fundPath = `${m.goalsPath}/${view.emergency!.id}`;
    await m.agent.patch(sinkingPath).send({ months: 3 }).expect(400);
    await m.agent.patch(fundPath).send({ target: '1' }).expect(400);
    await m.agent.patch(fundPath).send({}).expect(400);
    await m.agent
      .patch(sinkingPath)
      .send({ deadline: addMonths(THIS_MONTH, -1) })
      .expect(400);
    await m.agent
      .patch(sinkingPath)
      .send(auto({ walletId: view.goals[0]!.walletId }))
      .expect(400);
    expect(await m.view()).toEqual(view);
  });

  it('gives a wallet to one goal when two ask at once (AC-4)', async () => {
    const m = await member('Khoa');
    const walletId = await m.wallet('bank');
    const body = m.sinking({ newWallet: undefined, walletId });

    const statuses = (
      await Promise.all([
        m.agent.post(m.goalsPath).send(body),
        m.agent.post(m.goalsPath).send(body),
      ])
    ).map((response) => response.status);

    expect(statuses.sort()).toEqual([201, 409]);
    expect(await storedGoals(m.workspaceId)).toHaveLength(1);
  });

  it('moves money with one transfer each way (AC-5)', async () => {
    const m = await member('Lan');
    const goal = (await m.createGoal(m.sinking())).goals[0]!;
    const path = `${m.goalsPath}/${goal.id}/contributions`;
    const send = (direction: string, amount: string, walletId = m.walletId) =>
      m.agent.post(path).send({ direction, amount, walletId });

    const added = goalsViewSchema.parse(
      (await send('in', '1000000').expect(201)).body,
    );
    expect(added.goals[0]!.saved).toBe(9_500_000n);
    expect(await balanceOf(m, m.walletId)).toBe('-1000000');

    const taken = goalsViewSchema.parse(
      (await send('out', '500000').expect(201)).body,
    );
    expect(taken.goals[0]!.saved).toBe(9_000_000n);
    expect(taken.recent.map((item) => item.kind)).toEqual([
      'withdraw',
      'manual',
    ]);
    expect(taken.recent[1]).toMatchObject({
      goalId: goal.id,
      amount: 1_000_000n,
      otherWalletId: m.walletId,
    });
    const rows = await storedTransactions(m.workspaceId);
    expect(rows).toHaveLength(2);
    expect(new Set(rows.map((row) => `${row.kind}:${row.source}`))).toEqual(
      new Set(['transfer:transfer']),
    );

    // Taking all that is saved works; one đồng more does not.
    await send('out', '9000001').expect(400);
    await send('out', '1', goal.walletId).expect(400);
    await send('in', '1', await m.wallet('credit')).expect(400);
    await send('in', '0').expect(400);
    await send('sideways', '1').expect(400);
    expect(await storedTransactions(m.workspaceId)).toHaveLength(2);
    await send('out', '9000000').expect(201);
    expect((await m.view()).goals[0]!.saved).toBe(0n);

    // Deleting a transfer on the transactions page changes the goal.
    const contribution = taken.recent[1]!.transactionId;
    await m.agent.delete(`${m.base}/transactions/${contribution}`).expect(204);
    expect((await m.view()).goals[0]!.saved).toBe(-1_000_000n);
    const listed = await m.agent.get(`${m.base}/transactions`).expect(200);
    expect(
      transactionListSchema
        .parse(listed.body)
        .days.flatMap((day) => day.transactions.map((tx) => tx.source)),
    ).toEqual(['transfer', 'transfer']);
  });

  it('answers sums past the cap of one entry, also after a write (R1-1)', async () => {
    const m = await member('Nam');
    const max = '999999999999999';
    const huge = BigInt(max);
    const previous = budgetPeriod(
      addDays(budgetPeriod(localToday(), 1).start, -1),
      1,
    );
    // Two expenses of the cap in one period, paid from a card.
    const card = await m.wallet('credit');
    for (let count = 0; count < 2; count += 1) {
      await m.agent
        .post(`${m.base}/transactions`)
        .send({
          kind: 'expense',
          amount: max,
          walletId: card,
          categoryId: m.foodId,
          occurredAt: `${previous.start}T10:00:00+07:00`,
        })
        .expect(201);
    }
    await db
      .update(workspaces)
      .set({ createdAt: new Date(`${previous.start}T00:00:00+07:00`) })
      .where(eq(workspaces.id, m.workspaceId));

    const rich = () => ({
      name: 'Giàu',
      type: 'bank',
      openingBalance: max,
    });
    const auto = {
      enabled: true,
      amount: max,
      day: 5,
      walletId: m.walletId,
    };
    await m.createGoal({
      kind: 'emergency',
      months: 12,
      newWallet: rich(),
      auto,
    });
    const created = await m.createGoal(
      m.sinking({ target: max, newWallet: rich(), auto }),
    );

    // Takes the goal's own balance past the cap.
    const added = await m.agent
      .post(`${m.goalsPath}/${created.goals[0]!.id}/contributions`)
      .send({ direction: 'in', amount: max, walletId: m.walletId })
      .expect(201);
    const view = goalsViewSchema.parse(added.body);

    expect(view.basis.periods[0]!.spent).toBe(huge * 2n);
    expect(view.basis.average).toBe(huge * 2n);
    expect(view.emergency!.target).toBe(huge * 24n);
    expect(view.goals[0]!.saved).toBe(huge * 2n);
    expect(view.totals).toMatchObject({
      saved: huge * 3n,
      autoMonthly: huge * 2n,
    });
    expect(await m.view()).toEqual(view);
  });

  it('averages the last 3 complete periods since the workspace began (AC-6)', async () => {
    const m = await member('Minh');
    const fundWallet = await m.wallet('bank', '52000000');
    await m.createGoal({ kind: 'emergency', months: 6, walletId: fundWallet });
    // The newest complete period first; the start day of a new workspace is 1.
    const periods: { start: string; end: string }[] = [];
    let day = budgetPeriod(localToday(), 1).start;
    for (let index = 0; index < 4; index += 1) {
      const period = budgetPeriod(addDays(day, -1), 1);
      periods.push(period);
      day = period.start;
    }
    const spend = (date: string, amount: string, extra: object = {}) =>
      m.agent
        .post(`${m.base}/transactions`)
        .send({
          kind: 'expense',
          amount,
          walletId: m.walletId,
          categoryId: m.foodId,
          occurredAt: `${date}T10:00:00+07:00`,
          ...extra,
        })
        .expect(201);
    await spend(periods[0]!.start, '14000000');
    await spend(periods[1]!.end, '15000000');
    await spend(periods[2]!.start, '14500000', {
      split: { totalAmount: '29000000', peopleCount: 2 },
    });
    // Too old to count once three newer ones do, the current period, and a
    // transfer: none of them is part of the average.
    await spend(periods[3]!.start, '99000000');
    await spend(localToday(), '7000000');
    await m.agent
      .post(`${m.base}/transactions`)
      .send({
        kind: 'transfer',
        amount: '3000000',
        walletId: m.walletId,
        toWalletId: fundWallet,
        occurredAt: `${periods[0]!.start}T10:00:00+07:00`,
      })
      .expect(201);

    const startedAt = (date: string) =>
      db
        .update(workspaces)
        .set({ createdAt: new Date(`${date}T00:00:00+07:00`) })
        .where(eq(workspaces.id, m.workspaceId));

    // Created inside the third period back: that one is not complete.
    await startedAt(addDays(periods[2]!.start, 1));
    expect((await m.view()).basis.periods.map((each) => each.start)).toEqual([
      periods[0]!.start,
      periods[1]!.start,
    ]);

    await startedAt(periods[3]!.start);
    const view = await m.view();
    expect(view.basis).toEqual({
      periods: [
        { ...periods[0]!, spent: 14_000_000n },
        { ...periods[1]!, spent: 15_000_000n },
        { ...periods[2]!, spent: 14_500_000n },
      ],
      average: 14_500_000n,
    });
    expect(view.emergency).toMatchObject({
      saved: 55_000_000n,
      target: 87_000_000n,
      percent: 63,
      runwayTenths: 37,
    });
    expect(
      await db
        .select()
        .from(budgetPeriodSnapshots)
        .where(eq(budgetPeriodSnapshots.workspaceId, m.workspaceId)),
    ).toEqual([]);
  });
});
