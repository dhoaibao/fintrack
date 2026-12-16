import {
  apiErrorSchema,
  debtsViewSchema,
  installmentDates,
  monthOf,
  transactionListSchema,
  type Debt,
  type DebtsView,
} from '@fintrack/shared';
import type { INestApplication } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../../src/app.module.js';
import { createApp } from '../../src/bootstrap.js';
import { DB } from '../../src/database/tokens.js';
import type { Db } from '../../src/database/types.js';
import {
  debtPayments,
  debts,
  debtScheduleEntries,
} from '../../src/debt/debt.schema.js';
import { transactions } from '../../src/transaction/transaction.schema.js';
import { wallets } from '../../src/wallet/wallet.schema.js';
import { workspaceMembers } from '../../src/workspace/workspace.schema.js';
import { createIpAllocator } from './support/auth-session.js';
import { addDays, localToday, recurringMember } from './support/recurring.js';

const UNKNOWN_ID = '11111111-1111-4111-8111-111111111111';
const THIS_MONTH = monthOf(localToday());
const MAX = '999999999999999';

describe('debts', () => {
  let app: INestApplication;
  let db: Db;
  const uniqueIp = createIpAllocator('198.18.5', 10);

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
    const debtsPath = `${m.base}/debts`;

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
          ...(type === 'credit' && { creditLimit: '20000000' }),
        })
        .expect(201);
      return (response.body.id ?? response.body.wallet.id) as string;
    }

    async function view(): Promise<DebtsView> {
      const response = await m.agent.get(debtsPath).expect(200);
      return debtsViewSchema.parse(response.body);
    }

    const card = (values: Record<string, unknown> = {}) => ({
      kind: 'credit_card',
      name: 'Thẻ tín dụng VIB',
      icon: 'card',
      aprBps: 2800,
      owed: '6420000',
      minPayment: '640000',
      statementDay: 20,
      dueDay: 5,
      newWallet: { name: 'VIB Visa', creditLimit: '20000000' },
      ...values,
    });

    const installment = (values: Record<string, unknown> = {}) => ({
      kind: 'installment',
      name: 'Trả góp xe máy',
      icon: 'vehicle',
      aprBps: 1200,
      owed: '17800000',
      principal: '30000000',
      lender: 'HD Saison',
      minPayment: '1650000',
      dueDay: 15,
      ...values,
    });

    const personal = (values: Record<string, unknown> = {}) => ({
      kind: 'personal',
      name: 'Mượn anh Tú',
      icon: 'gift',
      aprBps: 0,
      owed: '2000000',
      principal: '5000000',
      ...values,
    });

    async function createDebt(body: object): Promise<DebtsView> {
      const response = await m.agent.post(debtsPath).send(body);
      if (response.status !== 201) {
        throw new Error(`No debt: ${JSON.stringify(response.body)}`);
      }
      return debtsViewSchema.parse(response.body);
    }

    const pay = (debtId: string, body: object) =>
      m.agent.post(`${debtsPath}/${debtId}/payments`).send(body);

    return {
      ...m,
      debtsPath,
      wallet,
      view,
      card,
      installment,
      personal,
      createDebt,
      pay,
    };
  }

  type Member = Awaited<ReturnType<typeof member>>;

  const named = (view: DebtsView, name: string): Debt =>
    view.debts.find((debt) => debt.name === name)!;
  const storedDebts = (workspaceId: string) =>
    db.select().from(debts).where(eq(debts.workspaceId, workspaceId));
  const storedWallets = (workspaceId: string) =>
    db.select().from(wallets).where(eq(wallets.workspaceId, workspaceId));
  const storedTransactions = (workspaceId: string) =>
    db
      .select()
      .from(transactions)
      .where(eq(transactions.workspaceId, workspaceId));
  const storedLinks = (workspaceId: string) =>
    db
      .select()
      .from(debtPayments)
      .where(eq(debtPayments.workspaceId, workspaceId));

  async function balanceOf(m: Member, walletId: string): Promise<string> {
    const response = await m.agent.get(`${m.base}/wallets`).expect(200);
    return (response.body.wallets as { id: string; balance: string }[]).find(
      (wallet) => wallet.id === walletId,
    )!.balance;
  }

  it('orders the debts, totals them, and follows the plan (AC-3)', async () => {
    const m = await member('An');
    expect(await m.view()).toMatchObject({
      debts: [],
      plan: { strategy: 'avalanche', extraAmount: 0n },
      totals: { owed: 0n, minPayment: 0n, paidThisMonth: 0n },
    });

    // The S06 sample, in the order of creation.
    await m.createDebt(m.card());
    await m.createDebt(m.installment());
    await m.createDebt(
      m.installment({
        name: 'Trả góp laptop',
        icon: 'book',
        aprBps: 0,
        owed: '4000000',
        minPayment: '1000000',
      }),
    );
    await m.createDebt(m.personal());
    const view = await m.createDebt(
      m.personal({ name: 'Đã xong', owed: '0', principal: '1000000' }),
    );

    const names = (result: DebtsView) => result.debts.map((debt) => debt.name);
    const ranks = (result: DebtsView) => result.debts.map((debt) => debt.rank);
    expect(names(view)).toEqual([
      'Thẻ tín dụng VIB',
      'Trả góp xe máy',
      'Trả góp laptop',
      'Mượn anh Tú',
      'Đã xong',
    ]);
    expect(ranks(view)).toEqual([1, 2, 3, 4, null]);
    expect(view.totals).toEqual({
      owed: 30_220_000n,
      minPayment: 3_290_000n,
      paidThisMonth: 0n,
    });
    expect(view.strategies.avalanche.order).toHaveLength(4);
    expect(view.strategies.avalanche.totalInterest).toBe(1_737_768n);
    expect(view.strategies.snowball.totalInterest).toBe(1_924_030n);

    const planned = debtsViewSchema.parse(
      (
        await m.agent
          .put(`${m.debtsPath}/plan`)
          .send({ strategy: 'avalanche', extraAmount: '500000' })
          .expect(200)
      ).body,
    );
    expect(planned.strategies.avalanche).toMatchObject({
      months: 9,
      totalInterest: 1_456_251n,
    });
    expect(planned.strategies.snowball).toMatchObject({
      months: 9,
      totalInterest: 1_687_275n,
    });
    expect(planned.monthsWithoutExtra).toBe(10);
    expect(planned.projection).toHaveLength(10);
    expect(planned.projection[0]).toEqual({
      month: THIS_MONTH,
      owed: 30_220_000n,
    });
    expect(planned.projection.at(-1)).toEqual({
      month: planned.strategies.avalanche.debtFreeMonth,
      owed: 0n,
    });

    await m.agent
      .put(`${m.debtsPath}/plan`)
      .send({ strategy: 'snowball', extraAmount: '0' })
      .expect(200);
    const snowball = await m.view();
    expect(snowball.plan).toEqual({ strategy: 'snowball', extraAmount: 0n });
    expect(names(snowball)).toEqual([
      'Mượn anh Tú',
      'Trả góp laptop',
      'Thẻ tín dụng VIB',
      'Trả góp xe máy',
      'Đã xong',
    ]);
    expect(ranks(snowball)).toEqual([1, 2, 3, 4, null]);
    expect(snowball.strategies.snowball.order).toEqual(
      snowball.debts.slice(0, 4).map((debt) => debt.id),
    );

    for (const body of [
      { strategy: 'fastest', extraAmount: '0' },
      { strategy: 'snowball', extraAmount: '-1' },
      { strategy: 'snowball' },
    ]) {
      await m.agent.put(`${m.debtsPath}/plan`).send(body).expect(400);
    }
    expect((await m.view()).plan.strategy).toBe('snowball');
  });

  it('keeps a card in step with its wallet, new or existing (AC-4)', async () => {
    const m = await member('Bình');
    const created = await m.createDebt(m.card());
    const card = created.debts[0]!;
    expect(card).toMatchObject({
      owed: 6_420_000n,
      creditLimit: 20_000_000n,
      percent: 32,
      principal: null,
      lender: null,
      paidThisCycle: false,
      lastPayment: null,
    });
    expect(card.nextDueOn!.slice(8)).toBe('05');
    expect(card.nextDueOn! >= localToday()).toBe(true);
    expect(await balanceOf(m, card.walletId!)).toBe('0');

    // A charge on the card raises what is owed, a transfer into it lowers it.
    await m.agent
      .post(`${m.base}/transactions`)
      .send({
        kind: 'expense',
        amount: '100000',
        walletId: card.walletId,
        categoryId: m.foodId,
        occurredAt: new Date().toISOString(),
      })
      .expect(201);
    expect((await m.view()).debts[0]!.owed).toBe(6_520_000n);
    await m.agent
      .post(`${m.base}/transactions`)
      .send({
        kind: 'transfer',
        amount: '200000',
        walletId: m.walletId,
        toWalletId: card.walletId,
        occurredAt: new Date().toISOString(),
      })
      .expect(201);
    const after = await m.view();
    expect(after.debts[0]).toMatchObject({
      owed: 6_320_000n,
      paidThisCycle: true,
      lastPayment: { amount: 200_000n, date: localToday(), categoryId: null },
    });
    expect(after.totals.paidThisMonth).toBe(200_000n);

    // An existing wallet with charges already on it: owed is what is stated.
    const used = await m.wallet('credit', '0', 'Thẻ cũ');
    await m.agent
      .post(`${m.base}/transactions`)
      .send({
        kind: 'expense',
        amount: '1000000',
        walletId: used,
        categoryId: m.foodId,
        occurredAt: new Date().toISOString(),
      })
      .expect(201);
    const onExisting = m.card({
      name: 'Thẻ thứ hai',
      owed: '3000000',
      walletId: used,
      newWallet: undefined,
    });
    expect(named(await m.createDebt(onExisting), 'Thẻ thứ hai').owed).toBe(
      3_000_000n,
    );

    // One live debt for a wallet.
    const walletsBefore = await storedWallets(m.workspaceId);
    const second = await m.agent.post(m.debtsPath).send(onExisting);
    expect(second.status).toBe(409);
    expect(apiErrorSchema.parse(second.body).code).toBe('CONFLICT');
    for (const values of [
      { walletId: m.walletId, newWallet: undefined },
      { walletId: UNKNOWN_ID, newWallet: undefined },
      { walletId: used },
      { newWallet: undefined },
      { aprBps: 10_001 },
      { dueDay: 32 },
      { minPayment: undefined },
      { principal: '1' },
    ]) {
      await m.agent.post(m.debtsPath).send(m.card(values)).expect(400);
    }
    expect(await storedDebts(m.workspaceId)).toHaveLength(2);
    expect(await storedWallets(m.workspaceId)).toEqual(walletsBefore);

    // Two requests for one free wallet: exactly one wins.
    const contested = await m.wallet('credit', '0', 'Thẻ tranh chấp');
    const race = () =>
      m.agent
        .post(m.debtsPath)
        .send(m.card({ walletId: contested, newWallet: undefined }));
    const statuses = (await Promise.all([race(), race()])).map(
      (response) => response.status,
    );
    expect(statuses.sort()).toEqual([201, 409]);

    // A deleted debt frees its wallet, and the wallet and its rows stay.
    const rowsBefore = await storedTransactions(m.workspaceId);
    await m.agent.delete(`${m.debtsPath}/${card.id}`).expect(204);
    expect(await storedTransactions(m.workspaceId)).toEqual(rowsBefore);
    expect(await balanceOf(m, card.walletId!)).toBe('100000');
    await m.createDebt(
      m.card({
        name: 'Mở lại',
        walletId: card.walletId,
        newWallet: undefined,
      }),
    );
    expect(named(await m.view(), 'Mở lại').owed).toBe(6_420_000n);
  });

  it('records payments, follows a deleted one, and takes a stated amount (AC-5)', async () => {
    const m = await member('Chi');
    const loan = (await m.createDebt(m.installment())).debts[0]!;
    expect(loan).toMatchObject({
      walletId: null,
      creditLimit: null,
      principal: 30_000_000n,
      percent: 40,
    });

    const paid = debtsViewSchema.parse(
      (
        await m
          .pay(loan.id, {
            amount: '1650000',
            walletId: m.walletId,
            categoryId: m.foodId,
          })
          .expect(201)
      ).body,
    );
    expect(paid.debts[0]).toMatchObject({
      owed: 16_150_000n,
      percent: 46,
      paidThisCycle: true,
      lastPayment: {
        amount: 1_650_000n,
        date: localToday(),
        categoryId: m.foodId,
      },
    });
    expect(paid.totals.paidThisMonth).toBe(1_650_000n);
    const [expense, ...others] = await storedTransactions(m.workspaceId);
    expect(others).toEqual([]);
    expect(expense).toMatchObject({
      kind: 'expense',
      source: 'manual',
      title: 'Trả góp xe máy',
      amount: 1_650_000n,
      walletId: m.walletId,
      categoryId: m.foodId,
      toWalletId: null,
    });
    expect(await storedLinks(m.workspaceId)).toMatchObject([
      { debtId: loan.id, transactionId: expense!.id },
    ]);

    await m.agent.delete(`${m.base}/transactions/${expense!.id}`).expect(204);
    const restored = await m.view();
    expect(restored.debts[0]).toMatchObject({
      owed: 17_800_000n,
      lastPayment: null,
      paidThisCycle: false,
    });
    expect(restored.totals.paidThisMonth).toBe(0n);

    const patch = async (body: object) =>
      debtsViewSchema.parse(
        (
          await m.agent
            .patch(`${m.debtsPath}/${loan.id}`)
            .send(body)
            .expect(200)
        ).body,
      ).debts[0]!;
    expect((await patch({ owed: '15000000' })).owed).toBe(15_000_000n);
    await m
      .pay(loan.id, {
        amount: '1000000',
        walletId: m.walletId,
        categoryId: m.foodId,
      })
      .expect(201);
    expect((await m.view()).debts[0]!.owed).toBe(14_000_000n);
    // Stated again with a payment already counted: exact.
    expect((await patch({ owed: '9000000' })).owed).toBe(9_000_000n);
    expect(
      await patch({ name: 'Xe', aprBps: 900, lender: 'FE', dueDay: 28 }),
    ).toMatchObject({
      name: 'Xe',
      aprBps: 900,
      lender: 'FE',
      dueDay: 28,
      owed: 9_000_000n,
    });
    for (const body of [
      { statementDay: 3 },
      { lender: null },
      { minPayment: null },
      { dueDay: null },
      { kind: 'personal' },
      {},
    ]) {
      await m.agent.patch(`${m.debtsPath}/${loan.id}`).send(body).expect(400);
    }

    // A card payment is a transfer, and paying all leaves it paid off.
    const card = named(await m.createDebt(m.card()), 'Thẻ tín dụng VIB');
    const cleared = debtsViewSchema.parse(
      (
        await m
          .pay(card.id, { amount: '6420000', walletId: m.walletId })
          .expect(201)
      ).body,
    );
    expect(cleared.debts.at(-1)).toMatchObject({
      id: card.id,
      owed: 0n,
      rank: null,
      percent: 0,
    });
    const transfer = (await storedTransactions(m.workspaceId)).find(
      (row) => row.kind === 'transfer',
    );
    expect(transfer).toMatchObject({
      source: 'transfer',
      title: 'Thẻ tín dụng VIB',
      walletId: m.walletId,
      toWalletId: card.walletId,
      categoryId: null,
    });
    const listed = await m.agent.get(`${m.base}/transactions`).expect(200);
    expect(
      transactionListSchema
        .parse(listed.body)
        .days.flatMap((day) => day.transactions),
    ).toHaveLength(2);
    // Only a loan's payment is linked: the deleted one and the second.
    expect(await storedLinks(m.workspaceId)).toHaveLength(2);

    // A personal loan may drop its due day and minimum.
    const lent = named(
      await m.createDebt(m.personal({ dueDay: 10, minPayment: '100000' })),
      'Mượn anh Tú',
    );
    const open = debtsViewSchema.parse(
      (
        await m.agent
          .patch(`${m.debtsPath}/${lent.id}`)
          .send({ dueDay: null, minPayment: null, lender: null })
          .expect(200)
      ).body,
    );
    expect(named(open, 'Mượn anh Tú')).toMatchObject({
      dueDay: null,
      nextDueOn: null,
      minPayment: null,
      lender: null,
    });
  });

  it('refuses a bad payment and creates no transaction (AC-6)', async () => {
    const m = await member('Dung');
    const other = await member('Hà');
    const loan = (await m.createDebt(m.installment())).debts[0]!;
    const card = named(await m.createDebt(m.card()), 'Thẻ tín dụng VIB');
    const spare = await m.wallet('credit', '0', 'Thẻ khác');
    const good = {
      amount: '1000000',
      walletId: m.walletId,
      categoryId: m.foodId,
    };
    const bad: [string, object][] = [
      [loan.id, { ...good, amount: '17800001' }],
      [loan.id, { ...good, amount: '0' }],
      [loan.id, { ...good, walletId: spare }],
      [loan.id, { ...good, walletId: card.walletId }],
      [loan.id, { ...good, walletId: UNKNOWN_ID }],
      [loan.id, { ...good, walletId: other.walletId }],
      [loan.id, { amount: '1000000', walletId: m.walletId }],
      [loan.id, { ...good, categoryId: m.salaryId }],
      [loan.id, { ...good, categoryId: UNKNOWN_ID }],
      [loan.id, { ...good, categoryId: other.foodId }],
      [card.id, { amount: '6420001', walletId: m.walletId }],
      [card.id, { amount: '1000', walletId: card.walletId }],
      [card.id, { amount: '1000', walletId: spare }],
      [card.id, { ...good }],
    ];
    for (const [debtId, body] of bad) {
      const response = await m.pay(debtId, body);
      expect([body, response.status]).toEqual([body, 400]);
      expect(apiErrorSchema.parse(response.body).code).toBe(
        'VALIDATION_FAILED',
      );
    }
    expect(await storedTransactions(m.workspaceId)).toEqual([]);
    expect(await storedLinks(m.workspaceId)).toEqual([]);

    // Two payments of all that is owed at once: only one passes the check.
    const all = () => m.pay(loan.id, { ...good, amount: '17800000' });
    const statuses = (await Promise.all([all(), all()])).map(
      (response) => response.status,
    );
    expect(statuses.sort()).toEqual([201, 400]);
    expect(await storedTransactions(m.workspaceId)).toHaveLength(1);
  });

  it('lets members read only, and shows nothing across workspaces (AC-7)', async () => {
    const owner = await member('Giang');
    const guest = await member('Khoa');
    const stranger = await member('Lan');
    const debtId = (await owner.createDebt(owner.installment())).debts[0]!.id;
    await db.insert(workspaceMembers).values({
      workspaceId: owner.workspaceId,
      userId: guest.userId,
      role: 'member',
    });
    const one = `${owner.debtsPath}/${debtId}`;
    const writes = (agent: Member['agent']) => [
      () => agent.post(owner.debtsPath).send(owner.card()),
      () => agent.patch(one).send({ name: 'x' }),
      () => agent.delete(one),
      () =>
        agent.post(`${one}/payments`).send({
          amount: '1',
          walletId: owner.walletId,
          categoryId: owner.foodId,
        }),
      () =>
        agent
          .put(`${owner.debtsPath}/plan`)
          .send({ strategy: 'snowball', extraAmount: '1' }),
    ];
    const before = {
      debts: await storedDebts(owner.workspaceId),
      wallets: await storedWallets(owner.workspaceId),
      transactions: await storedTransactions(owner.workspaceId),
    };

    const seen = await guest.agent.get(owner.debtsPath).expect(200);
    expect(debtsViewSchema.parse(seen.body).debts).toHaveLength(1);
    for (const write of writes(guest.agent)) {
      const response = await write();
      expect(response.status).toBe(403);
      expect(apiErrorSchema.parse(response.body).code).toBe('FORBIDDEN');
    }
    await stranger.agent.get(owner.debtsPath).expect(403);
    for (const write of writes(stranger.agent)) {
      expect((await write()).status).toBe(403);
    }
    // Another workspace's debt under one's own path, and an unknown id.
    for (const id of [debtId, UNKNOWN_ID, 'not-an-id']) {
      const path = `${stranger.debtsPath}/${id}`;
      await stranger.agent.patch(path).send({ name: 'x' }).expect(404);
      await stranger.agent.delete(path).expect(404);
      await stranger
        .pay(id, { amount: '1', walletId: stranger.walletId })
        .expect(404);
    }
    expect((await stranger.view()).debts).toEqual([]);
    // Each workspace has its own plan.
    await stranger.agent
      .put(`${stranger.debtsPath}/plan`)
      .send({ strategy: 'snowball', extraAmount: '7' })
      .expect(200);
    expect((await owner.view()).plan).toEqual({
      strategy: 'avalanche',
      extraAmount: 0n,
    });
    expect({
      debts: await storedDebts(owner.workspaceId),
      wallets: await storedWallets(owner.workspaceId),
      transactions: await storedTransactions(owner.workspaceId),
    }).toEqual(before);

    // A deleted debt is gone.
    await owner.agent.delete(one).expect(204);
    await owner.agent.delete(one).expect(404);
    await owner.agent.patch(one).send({ name: 'x' }).expect(404);
    await owner
      .pay(debtId, { amount: '1', walletId: owner.walletId })
      .expect(404);
    expect((await owner.view()).debts).toEqual([]);
  });

  it('answers sums past the cap of one entry, and a plan that never ends', async () => {
    const m = await member('Minh');
    const endless = () =>
      m.personal({ aprBps: 10_000, owed: MAX, principal: MAX });
    await m.createDebt(endless());
    await m.createDebt(endless());
    // A card at the cap, with more charged on its wallet afterwards.
    const view = await m.createDebt(m.card({ owed: MAX }));
    const card = named(view, 'Thẻ tín dụng VIB');
    await m.agent
      .post(`${m.base}/transactions`)
      .send({
        kind: 'expense',
        amount: MAX,
        walletId: card.walletId,
        categoryId: m.foodId,
        occurredAt: new Date().toISOString(),
      })
      .expect(201);

    const after = await m.view();
    const huge = BigInt(MAX);
    expect(named(after, 'Thẻ tín dụng VIB').owed).toBe(huge * 2n);
    expect(after.totals.owed).toBe(huge * 4n);
    expect(after.strategies.avalanche).toMatchObject({
      debtFreeMonth: null,
      months: null,
      totalInterest: null,
    });
    expect(after.monthsWithoutExtra).toBeNull();
  });

  describe('the Trả sau kind (ADR-076)', () => {
    const later = (values: Record<string, unknown> = {}) => ({
      kind: 'pay_later',
      name: 'Shopee SPayLater',
      icon: 'card',
      aprBps: 0,
      owed: '1158619',
      newWallet: { name: 'SPayLater' },
      ...values,
    });
    const spend = (m: Member, walletId: string, amount: string) =>
      m.agent
        .post(`${m.base}/transactions`)
        .send({
          kind: 'expense',
          amount,
          walletId,
          categoryId: m.foodId,
          occurredAt: new Date().toISOString(),
        })
        .expect(201);
    const storedOf = (id: string) =>
      db.select().from(debts).where(eq(debts.id, id));

    it('keeps its debt on a wallet with no limit, like a card (AC-1)', async () => {
      const m = await member('Trâm');
      const debt = named(await m.createDebt(later()), 'Shopee SPayLater');
      expect(debt).toMatchObject({
        kind: 'pay_later',
        owed: 1_158_619n,
        creditLimit: null,
        percent: 0,
        minPayment: null,
        statementDay: null,
        dueDay: null,
        nextDueOn: null,
        lender: null,
        principal: null,
      });
      const wallet = (await storedWallets(m.workspaceId)).find(
        (each) => each.id === debt.walletId,
      );
      expect(wallet).toMatchObject({
        type: 'credit',
        name: 'SPayLater',
        creditLimit: null,
      });

      // A purchase on its wallet raises what it owes.
      await spend(m, debt.walletId!, '300000');
      expect(named(await m.view(), 'Shopee SPayLater').owed).toBe(1_458_619n);

      // A payment is a transfer into it, with no category.
      await m
        .pay(debt.id, {
          amount: '200000',
          walletId: m.walletId,
          categoryId: m.foodId,
        })
        .expect(400);
      const paid = debtsViewSchema.parse(
        (
          await m
            .pay(debt.id, { amount: '200000', walletId: m.walletId })
            .expect(201)
        ).body,
      );
      const after = named(paid, 'Shopee SPayLater');
      expect(after.owed).toBe(1_258_619n);
      expect(after.lastPayment?.amount).toBe(200_000n);
      const transfer = (await storedTransactions(m.workspaceId)).find(
        (each) => each.kind === 'transfer',
      );
      expect(transfer).toMatchObject({
        amount: 200_000n,
        walletId: m.walletId,
        toWalletId: debt.walletId,
        categoryId: null,
      });
    });

    it('refuses the fields it does not have and stores nothing (AC-2)', async () => {
      const m = await member('Uy');
      const free = await m.wallet('credit', '0', 'Ví trả sau');
      const bad: [string, object][] = [
        [
          'a statement day other than 14 or 24 (ADR-077)',
          later({ statementDay: 15 }),
        ],
        ['a lender', later({ lender: 'Shopee' })],
        ['a principal', later({ principal: '1000000' })],
        [
          'a limit',
          later({ newWallet: { name: 'SPayLater', creditLimit: '20000000' } }),
        ],
        ['a minimum of 0', later({ minPayment: '0' })],
        ['both wallets', later({ walletId: free })],
        ['no wallet', later({ newWallet: undefined })],
      ];
      for (const [label, body] of bad) {
        const response = await m.agent.post(m.debtsPath).send(body);
        expect([label, response.status]).toEqual([label, 400]);
        expect(apiErrorSchema.parse(response.body).code).toBe(
          'VALIDATION_FAILED',
        );
      }
      expect(await storedDebts(m.workspaceId)).toEqual([]);

      const debt = named(
        await m.createDebt(
          later({
            newWallet: undefined,
            walletId: free,
            minPayment: '300000',
            dueDay: 10,
          }),
        ),
        'Shopee SPayLater',
      );
      expect(debt).toMatchObject({ minPayment: 300_000n, dueDay: 10 });
      const one = `${m.debtsPath}/${debt.id}`;
      for (const body of [
        { statementDay: 15 },
        { lender: 'Shopee' },
        { principal: '1000000' },
        { minPayment: '0' },
      ]) {
        await m.agent.patch(one).send(body).expect(400);
      }
      // The minimum and the due day clear.
      const cleared = debtsViewSchema.parse(
        (
          await m.agent
            .patch(one)
            .send({ minPayment: null, dueDay: null })
            .expect(200)
        ).body,
      );
      expect(named(cleared, 'Shopee SPayLater')).toMatchObject({
        minPayment: null,
        dueDay: null,
        nextDueOn: null,
      });

      // The database refuses a Trả sau with a card's fields or no wallet.
      await expect(
        db.update(debts).set({ statementDay: 15 }).where(eq(debts.id, debt.id)),
      ).rejects.toThrow();
      await expect(
        db.update(debts).set({ walletId: null }).where(eq(debts.id, debt.id)),
      ).rejects.toThrow();
      await expect(
        db.update(debts).set({ minPayment: 0n }).where(eq(debts.id, debt.id)),
      ).rejects.toThrow();
      expect(await storedOf(debt.id)).toMatchObject([
        { statementDay: null, walletId: free, minPayment: null },
      ]);
    });

    it('takes the wallet of a deleted card, owing what is stated (AC-3)', async () => {
      const m = await member('Vy');
      const card = named(
        await m.createDebt(
          m.card({
            name: 'SPayLater cũ',
            owed: '1158619',
            newWallet: { name: 'SPayLater', creditLimit: '20000000' },
          }),
        ),
        'SPayLater cũ',
      );
      await spend(m, card.walletId!, '500000');
      await m
        .pay(card.id, { amount: '200000', walletId: m.walletId })
        .expect(201);
      const rowsBefore = await storedTransactions(m.workspaceId);
      const balanceBefore = await balanceOf(m, card.walletId!);

      await m.agent.delete(`${m.debtsPath}/${card.id}`).expect(204);
      const view = await m.createDebt(
        later({ newWallet: undefined, walletId: card.walletId }),
      );

      const recreated = named(view, 'Shopee SPayLater');
      expect(recreated).toMatchObject({
        kind: 'pay_later',
        walletId: card.walletId,
        owed: 1_158_619n,
        // The wallet keeps the limit it had.
        creditLimit: 20_000_000n,
      });
      expect(await storedTransactions(m.workspaceId)).toEqual(rowsBefore);
      expect(await balanceOf(m, card.walletId!)).toBe(balanceBefore);
    });
  });

  describe('buying on Trả sau (ADR-077)', () => {
    const later = (values: Record<string, unknown> = {}) => ({
      kind: 'pay_later',
      name: 'Shopee SPayLater',
      icon: 'card',
      aprBps: 0,
      owed: '1158619',
      newWallet: { name: 'SPayLater' },
      statementDay: 24,
      ...values,
    });
    const today = () => localToday();
    // The three bills of an order completed today, on a bill day of the 24th.
    const bills = () => installmentDates(today(), 24, 3);
    const buy = (m: Member, debtId: string, body: object) =>
      m.agent.post(`${m.debtsPath}/${debtId}/purchases`).send(body);
    const tai = (m: Member, values: Record<string, unknown> = {}) => ({
      title: 'Tai nghe',
      categoryId: m.foodId,
      price: '300000',
      completedOn: today(),
      installments: bills().map((dueOn) => ({ dueOn, amount: '108850' })),
      ...values,
    });
    const rows = (debt: Debt) =>
      debt.schedule.map((row) => [row.dueOn, row.amount, row.left]);
    const expensesOn = async (m: Member, walletId: string) =>
      (await storedTransactions(m.workspaceId))
        .filter((each) => each.kind === 'expense' && each.walletId === walletId)
        .map((each) => [each.title, each.amount, each.categoryId]);

    it('derives the due day from the bill day, and keeps it (AC-2)', async () => {
      const m = await member('Xuyến');
      const debt = named(await m.createDebt(later()), 'Shopee SPayLater');
      expect(debt).toMatchObject({ statementDay: 24, dueDay: 10 });
      await m.agent
        .post(m.debtsPath)
        .send(later({ name: 'Khác', dueDay: 5, newWallet: { name: 'Ví 2' } }))
        .expect(400);

      const one = `${m.debtsPath}/${debt.id}`;
      const patch = async (body: object) =>
        named(
          debtsViewSchema.parse(
            (await m.agent.patch(one).send(body).expect(200)).body,
          ),
          'Shopee SPayLater',
        );
      expect(await patch({ statementDay: 14 })).toMatchObject({
        statementDay: 14,
        dueDay: 1,
      });
      await m.agent.patch(one).send({ statementDay: 15 }).expect(400);
      await m.agent.patch(one).send({ dueDay: 5 }).expect(400);
      // Without a bill day the due day stays, and may change.
      expect(await patch({ statementDay: null })).toMatchObject({
        statementDay: null,
        dueDay: 1,
      });
      expect((await patch({ dueDay: 7 })).dueDay).toBe(7);

      // A card keeps its statement day.
      const card = named(await m.createDebt(m.card()), 'Thẻ tín dụng VIB');
      await m.agent
        .patch(`${m.debtsPath}/${card.id}`)
        .send({ statementDay: null })
        .expect(400);
    });

    it('writes the price, the fee, and the installments in one save (AC-3)', async () => {
      const m = await member('Yên');
      const debt = named(await m.createDebt(later()), 'Shopee SPayLater');
      await m.agent
        .put(`${m.debtsPath}/${debt.id}/schedule`)
        .send({
          entries: [
            { dueOn: bills()[0], amount: '941700' },
            { dueOn: bills()[1], amount: '100000' },
            { dueOn: bills()[2], amount: '116919' },
          ],
        })
        .expect(200);

      const view = debtsViewSchema.parse(
        (await buy(m, debt.id, tai(m)).expect(201)).body,
      );
      const after = named(view, 'Shopee SPayLater');
      expect(rows(after)).toEqual([
        [bills()[0], 1_050_550n, 1_050_550n],
        [bills()[1], 208_850n, 208_850n],
        [bills()[2], 225_769n, 225_769n],
      ]);
      expect(after.owed).toBe(1_485_169n);
      expect(after.schedule.reduce((sum, row) => sum + row.left, 0n)).toBe(
        after.owed,
      );
      expect(await expensesOn(m, debt.walletId!)).toEqual(
        expect.arrayContaining([
          ['Tai nghe', 300_000n, m.foodId],
          ['Phí trả góp · Tai nghe', 26_550n, m.foodId],
        ]),
      );
      const days = (await storedTransactions(m.workspaceId)).map((each) =>
        new Intl.DateTimeFormat('en-CA', {
          timeZone: 'Asia/Ho_Chi_Minh',
        }).format(each.occurredAt),
      );
      expect(days).toEqual([today(), today()]);

      // No fee when the installments sum to the price.
      const plain = debtsViewSchema.parse(
        (
          await buy(
            m,
            debt.id,
            tai(m, {
              title: 'Sạc',
              price: '100000',
              installments: [{ dueOn: bills()[0], amount: '100000' }],
            }),
          ).expect(201)
        ).body,
      );
      expect(named(plain, 'Shopee SPayLater').schedule[0]!.left).toBe(
        1_150_550n,
      );
      expect(await storedTransactions(m.workspaceId)).toHaveLength(3);
    });

    it('keeps what is left on a partly paid row when a new one comes first (AC-4)', async () => {
      const m = await member('Ánh Dương');
      const debt = named(await m.createDebt(later()), 'Shopee SPayLater');
      await m.agent
        .put(`${m.debtsPath}/${debt.id}/schedule`)
        .send({
          entries: [
            { dueOn: bills()[0], amount: '941700' },
            { dueOn: bills()[1], amount: '100000' },
          ],
        })
        .expect(200);
      await m
        .pay(debt.id, { amount: '500000', walletId: m.walletId })
        .expect(201);
      const soon = addDays(today(), 1);

      const view = debtsViewSchema.parse(
        (
          await buy(
            m,
            debt.id,
            tai(m, {
              title: 'Ốp lưng',
              price: '200000',
              installments: [{ dueOn: soon, amount: '200000' }],
            }),
          ).expect(201)
        ).body,
      );
      expect(rows(named(view, 'Shopee SPayLater'))).toEqual([
        [soon, 200_000n, 200_000n],
        [bills()[0], 441_700n, 441_700n],
        [bills()[1], 100_000n, 100_000n],
      ]);
      // Later payments cover the rows from the oldest again.
      await m
        .pay(debt.id, { amount: '250000', walletId: m.walletId })
        .expect(201);
      expect(rows(named(await m.view(), 'Shopee SPayLater'))).toEqual([
        [soon, 200_000n, 0n],
        [bills()[0], 441_700n, 391_700n],
        [bills()[1], 100_000n, 100_000n],
      ]);
    });

    it('refuses a bad purchase and stores nothing (AC-5)', async () => {
      const m = await member('Bích');
      const guest = await member('Cúc');
      const stranger = await member('Diệp');
      await db.insert(workspaceMembers).values({
        workspaceId: m.workspaceId,
        userId: guest.userId,
        role: 'member',
      });
      const debt = named(await m.createDebt(later()), 'Shopee SPayLater');
      const card = named(await m.createDebt(m.card()), 'Thẻ tín dụng VIB');
      const snapshot = async () => ({
        rows: await db
          .select()
          .from(debtScheduleEntries)
          .where(eq(debtScheduleEntries.workspaceId, m.workspaceId)),
        transactions: await storedTransactions(m.workspaceId),
        debts: await storedDebts(m.workspaceId),
      });
      const before = await snapshot();

      const path = `${m.debtsPath}/${debt.id}/purchases`;
      const guestResponse = await guest.agent.post(path).send(tai(m));
      expect(guestResponse.status).toBe(403);
      for (const id of [debt.id, UNKNOWN_ID]) {
        await buy(stranger, id, tai(stranger)).expect(404);
      }
      const bad: [string, object, string?][] = [
        ['a card', { debtId: card.id }],
        ['a later completion', tai(m, { completedOn: addDays(today(), 1) })],
        [
          'a past date',
          tai(m, {
            installments: [{ dueOn: addDays(today(), -1), amount: '300000' }],
          }),
        ],
        [
          'a sum below the price',
          tai(m, {
            installments: bills().map((dueOn) => ({ dueOn, amount: '90000' })),
          }),
        ],
        [
          'a count that is not allowed',
          tai(m, {
            installments: [0, 1, 2, 3].map((index) => ({
              dueOn: addDays(today(), index + 1),
              amount: '100000',
            })),
          }),
        ],
        [
          'an income category',
          tai(m, { categoryId: m.salaryId }),
          'categoryId',
        ],
        [
          'another workspace category',
          tai(m, { categoryId: stranger.foodId }),
          'categoryId',
        ],
        // The fee is written after the price, so these roll the price back.
        [
          'an income fee category',
          tai(m, { feeCategoryId: m.salaryId }),
          'feeCategoryId',
        ],
        [
          'another workspace fee category',
          tai(m, { feeCategoryId: stranger.foodId }),
          'feeCategoryId',
        ],
      ];
      for (const [label, body, field] of bad) {
        const target =
          'debtId' in body ? (body as { debtId: string }).debtId : debt.id;
        const response = await buy(m, target, 'debtId' in body ? tai(m) : body);
        expect([label, response.status]).toEqual([label, 400]);
        if (field) {
          // Each refusal names the field the form shows it under.
          expect([label, response.body.details[0].path]).toEqual([
            label,
            [field],
          ]);
        }
      }
      // No transaction, row, or paid base was stored by any of them.
      expect(await snapshot()).toEqual(before);

      // 24 rows, then a 25th date.
      const many = Array.from({ length: 24 }, (_, index) => ({
        dueOn: addDays(today(), index + 1),
        amount: '1000',
      }));
      await m.agent
        .put(`${m.debtsPath}/${debt.id}/schedule`)
        .send({ entries: many })
        .expect(200);
      const full = await snapshot();
      const twentyFifth = await buy(
        m,
        debt.id,
        tai(m, {
          price: '1000',
          installments: [{ dueOn: addDays(today(), 40), amount: '1000' }],
        }),
      );
      expect(twentyFifth.status).toBe(400);
      // A merged row above the cap of one amount.
      const capped = await buy(
        m,
        debt.id,
        tai(m, {
          price: MAX,
          installments: [{ dueOn: addDays(today(), 1), amount: MAX }],
        }),
      );
      expect(capped.status).toBe(400);
      expect(await snapshot()).toEqual(full);

      // An archived wallet.
      await db
        .update(wallets)
        .set({ archivedAt: new Date() })
        .where(eq(wallets.id, debt.walletId!));
      const archived = await buy(m, debt.id, tai(m));
      expect(archived.status).toBe(409);
      await db
        .update(wallets)
        .set({ archivedAt: null })
        .where(eq(wallets.id, debt.walletId!));
      expect(await snapshot()).toEqual(full);

      // A deleted debt is not there to buy on.
      await m.agent.delete(`${m.debtsPath}/${debt.id}`).expect(204);
      const deleted = await snapshot();
      await buy(m, debt.id, tai(m)).expect(404);
      expect(await snapshot()).toEqual(deleted);
    });
  });

  describe('a Trả sau schedule save (ADR-098)', () => {
    const bills = (...amounts: string[]) =>
      amounts.map((amount, index) => ({
        dueOn: addDays(localToday(), 30 * (index + 1)),
        amount,
      }));
    const original = () => bills('941700', '100000', '116919');
    const put = (m: Member, debtId: string, body: object) =>
      m.agent.put(`${m.debtsPath}/${debtId}/schedule`).send(body);
    const saved = async (m: Member, debtId: string, entries: object[]) =>
      named(
        debtsViewSchema.parse(
          (await put(m, debtId, { entries }).expect(200)).body,
        ),
        'Shopee SPayLater',
      );
    const spend = (m: Member, walletId: string, amount: string) =>
      m.agent
        .post(`${m.base}/transactions`)
        .send({
          kind: 'expense',
          amount,
          walletId,
          categoryId: m.foodId,
          occurredAt: new Date().toISOString(),
        })
        .expect(201);

    async function payLater(name: string, owed = '1158619') {
      const m = await member(name);
      const debt = named(
        await m.createDebt({
          kind: 'pay_later',
          name: 'Shopee SPayLater',
          icon: 'card',
          aprBps: 0,
          owed,
          newWallet: { name: 'SPayLater' },
        }),
        'Shopee SPayLater',
      );
      return { m, debt };
    }

    it('moves what is owed by the change of a row, with no transaction (AC-1)', async () => {
      const { m, debt } = await payLater('Bích');
      await saved(m, debt.id, original());

      const view = debtsViewSchema.parse(
        (
          await put(m, debt.id, {
            entries: bills('1041700', '100000', '116919'),
            seenLeft: '1158619',
          }).expect(200)
        ).body,
      );
      expect(named(view, 'Shopee SPayLater').owed).toBe(1_258_619n);
      expect(view.totals.owed).toBe(1_258_619n);
      expect(named(await m.view(), 'Shopee SPayLater').owed).toBe(1_258_619n);
      expect(await storedTransactions(m.workspaceId)).toEqual([]);

      // And back down.
      expect((await saved(m, debt.id, original())).owed).toBe(1_158_619n);
    });

    it('compares a partly paid row at what is left of it (AC-1)', async () => {
      const { m, debt } = await payLater('Cúc');
      await saved(m, debt.id, original());
      await m
        .pay(debt.id, { amount: '500000', walletId: m.walletId })
        .expect(201);

      expect(
        (await saved(m, debt.id, bills('441700', '100000', '116919'))).owed,
      ).toBe(658_619n);
      expect(
        (await saved(m, debt.id, bills('541700', '100000', '116919'))).owed,
      ).toBe(758_619n);
    });

    it('raises it by an added row and lowers it by a removed one (AC-1)', async () => {
      const { m, debt } = await payLater('Diệp');
      await saved(m, debt.id, original());

      const added = [...original(), ...bills('1', '1', '1', '250000').slice(3)];
      expect((await saved(m, debt.id, added)).owed).toBe(1_408_619n);
      const [first, , third] = original();
      expect((await saved(m, debt.id, [first!, third!])).owed).toBe(1_058_619n);
    });

    it('leaves it on a first schedule and on a cleared one (AC-2)', async () => {
      const { m, debt } = await payLater('Gấm');
      expect((await saved(m, debt.id, bills('200000'))).owed).toBe(1_158_619n);
      expect((await saved(m, debt.id, [])).owed).toBe(1_158_619n);
    });

    it('leaves it when every row is covered, and takes the rows once nothing is owed', async () => {
      const { m, debt } = await payLater('Hạ', '300000');
      await saved(m, debt.id, bills('100000'));
      await m
        .pay(debt.id, { amount: '100000', walletId: m.walletId })
        .expect(201);
      expect((await saved(m, debt.id, bills('200000'))).owed).toBe(200_000n);

      await m
        .pay(debt.id, { amount: '200000', walletId: m.walletId })
        .expect(201);
      expect((await saved(m, debt.id, bills('500000'))).owed).toBe(500_000n);
    });

    it('owes the sum of the first rows of a new one that owed nothing (ADR-099)', async () => {
      const { m, debt } = await payLater('Oanh', '0');
      expect((await saved(m, debt.id, [])).owed).toBe(0n);

      const after = await saved(m, debt.id, original());
      expect(after.owed).toBe(1_158_619n);
      expect(after.schedule.map((row) => row.left)).toEqual([
        941_700n,
        100_000n,
        116_919n,
      ]);
      expect(await storedTransactions(m.workspaceId)).toEqual([]);
    });

    it('owes exactly the rows on a wallet that was paid past zero (ADR-099)', async () => {
      const { m, debt } = await payLater('Phương', '0');
      await m.agent
        .post(`${m.base}/transactions`)
        .send({
          kind: 'transfer',
          amount: '200000',
          walletId: m.walletId,
          toWalletId: debt.walletId,
          occurredAt: new Date().toISOString(),
        })
        .expect(201);

      expect((await saved(m, debt.id, bills('500000'))).owed).toBe(500_000n);
    });

    it('raises nothing on an archived wallet (ADR-099)', async () => {
      const { m, debt } = await payLater('Quế', '0');
      await db
        .update(wallets)
        .set({ archivedAt: new Date() })
        .where(eq(wallets.id, debt.walletId!));
      const stored = () => db.select().from(debts).where(eq(debts.id, debt.id));
      const keptBefore = await stored();

      const response = await put(m, debt.id, {
        entries: bills('100000'),
      }).expect(409);
      expect(apiErrorSchema.parse(response.body)).toMatchObject({
        code: 'CONFLICT',
        details: [{ path: ['card'] }],
      });
      expect(await stored()).toEqual(keptBefore);
      expect(named(await m.view(), 'Shopee SPayLater').schedule).toEqual([]);

      await put(m, debt.id, { entries: [] }).expect(200);
    });

    it('refuses a save from an editor opened on the other side of zero (ADR-099)', async () => {
      const { m, debt } = await payLater('Sen', '300000');
      const open = { entries: bills('300000'), seenLeft: '0' };
      await put(m, debt.id, { ...open, seenOwed: '0' }).expect(409);

      await m
        .pay(debt.id, { amount: '300000', walletId: m.walletId })
        .expect(201);
      const response = await put(m, debt.id, {
        ...open,
        seenOwed: '300000',
      }).expect(409);
      expect(apiErrorSchema.parse(response.body)).toMatchObject({
        code: 'CONFLICT',
        details: [{ path: ['schedule'] }],
      });
      const after = named(await m.view(), 'Shopee SPayLater');
      expect(after.owed).toBe(0n);
      expect(after.schedule).toEqual([]);

      await put(m, debt.id, { ...open, seenOwed: '0' }).expect(200);
    });

    it('takes a save whose owed moved without crossing zero (ADR-099)', async () => {
      const { m, debt } = await payLater('Thảo', '300000');
      await m
        .pay(debt.id, { amount: '100000', walletId: m.walletId })
        .expect(201);

      await put(m, debt.id, {
        entries: bills('200000'),
        seenLeft: '0',
        seenOwed: '300000',
      }).expect(200);
      expect(named(await m.view(), 'Shopee SPayLater').owed).toBe(200_000n);
    });

    it('keeps what was spent outside the schedule (AC-3)', async () => {
      const { m, debt } = await payLater('Khuê');
      await saved(m, debt.id, original());
      await spend(m, debt.walletId!, '300000');

      expect(
        (await saved(m, debt.id, bills('1041700', '100000', '116919'))).owed,
      ).toBe(1_558_619n);
    });

    it('stops at zero, and leaves no credit for later spending (AC-4)', async () => {
      const { m, debt } = await payLater('Loan', '100000');
      const rows = bills('200000', '100000');
      expect((await saved(m, debt.id, rows)).owed).toBe(100_000n);

      expect((await saved(m, debt.id, [rows[1]!])).owed).toBe(0n);
      await spend(m, debt.walletId!, '50000');
      expect(named(await m.view(), 'Shopee SPayLater').owed).toBe(50_000n);
    });

    it('refuses a save from an editor opened before a payment (AC-5)', async () => {
      const { m, debt } = await payLater('Mận');
      await saved(m, debt.id, original());
      await m
        .pay(debt.id, { amount: '500000', walletId: m.walletId })
        .expect(201);
      const before = named(await m.view(), 'Shopee SPayLater');
      const stored = () => db.select().from(debts).where(eq(debts.id, debt.id));
      const keptBefore = await stored();

      const response = await put(m, debt.id, {
        entries: original(),
        seenLeft: '1158619',
      }).expect(409);
      expect(apiErrorSchema.parse(response.body)).toMatchObject({
        code: 'CONFLICT',
        details: [{ path: ['schedule'] }],
      });
      expect(named(await m.view(), 'Shopee SPayLater')).toEqual(before);
      expect(await stored()).toEqual(keptBefore);

      await put(m, debt.id, {
        entries: bills('441700', '100000', '116919'),
        seenLeft: '658619',
      }).expect(200);
    });

    it('leaves what a card owes alone, whatever was seen (AC-6)', async () => {
      const m = await member('Nga');
      const card = named(await m.createDebt(m.card()), 'Thẻ tín dụng VIB');
      await put(m, card.id, { entries: bills('100000') }).expect(200);

      const view = debtsViewSchema.parse(
        (
          await put(m, card.id, {
            entries: bills('900000'),
            seenLeft: '1',
          }).expect(200)
        ).body,
      );
      expect(named(view, 'Thẻ tín dụng VIB').owed).toBe(card.owed);
    });
  });

  describe('the payment schedule (ADR-074)', () => {
    /** The SPayLater case: 0% and three bills that skip the coming month. */
    const spay = (m: Member) =>
      m.card({
        name: 'Shopee SPayLater',
        aprBps: 0,
        owed: '1158619',
        minPayment: '941700',
        dueDay: 10,
        newWallet: { name: 'SPayLater', creditLimit: '20000000' },
      });
    const bills = () => [
      { dueOn: addDays(localToday(), 30), amount: '941700' },
      { dueOn: addDays(localToday(), 60), amount: '100000' },
      { dueOn: addDays(localToday(), 90), amount: '116919' },
    ];
    const schedulePath = (m: Member, debtId: string) =>
      `${m.debtsPath}/${debtId}/schedule`;
    const put = (m: Member, debtId: string, entries: object[]) =>
      m.agent.put(schedulePath(m, debtId)).send({ entries });
    const stored = (workspaceId: string) =>
      db
        .select()
        .from(debtScheduleEntries)
        .where(eq(debtScheduleEntries.workspaceId, workspaceId));
    const lefts = (debt: Debt) => debt.schedule.map((row) => row.left);

    async function scheduled(name: string) {
      const m = await member(name);
      const debt = named(await m.createDebt(spay(m)), 'Shopee SPayLater');
      await put(m, debt.id, bills()).expect(200);
      return { m, debt };
    }

    it('makes the first row with something left the next due date (AC-1)', async () => {
      const m = await member('Sương');
      const debt = named(await m.createDebt(spay(m)), 'Shopee SPayLater');
      // Without a schedule the day of the month decides, as before.
      expect(debt.schedule).toEqual([]);
      expect(debt.nextDueOn!.slice(8)).toBe('10');

      const view = debtsViewSchema.parse(
        (await put(m, debt.id, bills()).expect(200)).body,
      );
      const after = named(view, 'Shopee SPayLater');
      expect(after.nextDueOn).toBe(addDays(localToday(), 30));
      expect(after.paidThisCycle).toBe(false);
      expect(after.owed).toBe(1_158_619n);
      expect(after.schedule).toEqual([
        {
          dueOn: addDays(localToday(), 30),
          amount: 941_700n,
          left: 941_700n,
        },
        {
          dueOn: addDays(localToday(), 60),
          amount: 100_000n,
          left: 100_000n,
        },
        {
          dueOn: addDays(localToday(), 90),
          amount: 116_919n,
          left: 116_919n,
        },
      ]);
      // The same on a later read, and the rows are in date order.
      expect(named(await m.view(), 'Shopee SPayLater')).toEqual(after);

      const reversed = bills().reverse();
      const sorted = named(
        debtsViewSchema.parse((await put(m, debt.id, reversed)).body),
        'Shopee SPayLater',
      );
      expect(sorted.schedule.map((row) => row.dueOn)).toEqual(
        bills().map((row) => row.dueOn),
      );
    });

    it('works for a loan, and replaces the whole list on each save', async () => {
      const m = await member('Tâm');
      const loan = (await m.createDebt(m.installment())).debts[0]!;
      await put(m, loan.id, bills()).expect(200);
      expect(await stored(m.workspaceId)).toHaveLength(3);

      // A save with one row replaces all three; an empty one clears them.
      const row = { dueOn: addDays(localToday(), 5), amount: '250000' };
      const one = named(
        debtsViewSchema.parse((await put(m, loan.id, [row])).body),
        loan.name,
      );
      expect(one.schedule).toEqual([
        { dueOn: row.dueOn, amount: 250_000n, left: 250_000n },
      ]);
      expect(one.nextDueOn).toBe(row.dueOn);
      expect(await stored(m.workspaceId)).toHaveLength(1);

      const cleared = named(
        debtsViewSchema.parse((await put(m, loan.id, [])).body),
        loan.name,
      );
      expect(cleared.schedule).toEqual([]);
      expect(cleared.nextDueOn!.slice(8)).toBe('15');
      expect(await stored(m.workspaceId)).toEqual([]);
    });

    it('covers the rows from the oldest with the payments after the save (AC-3)', async () => {
      const { m, debt } = await scheduled('Thu');
      const first = bills()[0]!.dueOn;

      await m
        .pay(debt.id, { amount: '500000', walletId: m.walletId })
        .expect(201);
      let current = named(await m.view(), 'Shopee SPayLater');
      expect(lefts(current)).toEqual([441_700n, 100_000n, 116_919n]);
      expect(current.nextDueOn).toBe(first);

      // More than the first row: the rest goes to the second.
      await m
        .pay(debt.id, { amount: '500000', walletId: m.walletId })
        .expect(201);
      current = named(await m.view(), 'Shopee SPayLater');
      expect(lefts(current)).toEqual([0n, 41_700n, 116_919n]);
      expect(current.nextDueOn).toBe(bills()[1]!.dueOn);

      // Deleting a payment puts the rows back.
      const transfers = (await storedTransactions(m.workspaceId)).filter(
        (each) => each.kind === 'transfer',
      );
      expect(transfers).toHaveLength(2);
      for (const transfer of transfers) {
        await m.agent
          .delete(`${m.base}/transactions/${transfer.id}`)
          .expect(204);
      }
      current = named(await m.view(), 'Shopee SPayLater');
      expect(lefts(current)).toEqual([941_700n, 100_000n, 116_919n]);
      expect(current.nextDueOn).toBe(first);
    });

    it('counts a payment made before the save for nothing, and a later charge too', async () => {
      const m = await member('Uyên');
      const debt = named(await m.createDebt(spay(m)), 'Shopee SPayLater');
      await m
        .pay(debt.id, { amount: '100000', walletId: m.walletId })
        .expect(201);
      await put(m, debt.id, bills()).expect(200);

      let current = named(await m.view(), 'Shopee SPayLater');
      expect(current.owed).toBe(1_058_619n);
      expect(lefts(current)).toEqual([941_700n, 100_000n, 116_919n]);
      const [kept] = await db
        .select({ schedulePaidBase: debts.schedulePaidBase })
        .from(debts)
        .where(eq(debts.id, debt.id));
      expect(kept?.schedulePaidBase).toBe(100_000n);

      // A new charge on the card raises what is owed and moves no row.
      await m.agent
        .post(`${m.base}/transactions`)
        .send({
          kind: 'expense',
          amount: '300000',
          walletId: debt.walletId,
          categoryId: m.foodId,
          occurredAt: new Date().toISOString(),
        })
        .expect(201);
      current = named(await m.view(), 'Shopee SPayLater');
      expect(current.owed).toBe(1_358_619n);
      expect(lefts(current)).toEqual([941_700n, 100_000n, 116_919n]);
    });

    it('goes back to the day of the month once every row is covered (AC-4)', async () => {
      const m = await member('Vân');
      const debt = named(await m.createDebt(spay(m)), 'Shopee SPayLater');
      await put(m, debt.id, [
        { dueOn: addDays(localToday(), 20), amount: '100000' },
        { dueOn: addDays(localToday(), 50), amount: '50000' },
      ]).expect(200);
      await m
        .pay(debt.id, { amount: '150000', walletId: m.walletId })
        .expect(201);

      const current = named(await m.view(), 'Shopee SPayLater');
      expect(lefts(current)).toEqual([0n, 0n]);
      expect(current.nextDueOn!.slice(8)).toBe('10');
      expect(current.nextDueOn! >= localToday()).toBe(true);
      expect(current.paidThisCycle).toBe(true);
      expect(current.owed).toBe(1_008_619n);
    });

    it('lets only the owner write, and finds only its own debts (AC-5)', async () => {
      const { m: owner, debt } = await scheduled('Xuân');
      const guest = await member('Yến');
      const stranger = await member('Ánh');
      await db.insert(workspaceMembers).values({
        workspaceId: owner.workspaceId,
        userId: guest.userId,
        role: 'member',
      });
      const before = await stored(owner.workspaceId);
      const row = [{ dueOn: addDays(localToday(), 3), amount: '1000' }];

      for (const agent of [guest.agent, stranger.agent]) {
        const response = await agent
          .put(schedulePath(owner, debt.id))
          .send({ entries: row });
        expect(response.status).toBe(403);
        expect(apiErrorSchema.parse(response.body).code).toBe('FORBIDDEN');
      }
      // A member reads it, rows with their rest.
      const seen = debtsViewSchema.parse(
        (await guest.agent.get(owner.debtsPath).expect(200)).body,
      );
      expect(named(seen, 'Shopee SPayLater').schedule).toHaveLength(3);

      // Another workspace's debt under one's own path, and ids with none.
      for (const id of [debt.id, UNKNOWN_ID, 'not-an-id']) {
        await put(stranger, id, row).expect(404);
      }
      // A deleted debt is gone.
      const gone = named(
        await owner.createDebt(
          owner.card({
            name: 'Đã xóa',
            newWallet: { name: 'Ví đã xóa', creditLimit: '1000000' },
          }),
        ),
        'Đã xóa',
      );
      await owner.agent.delete(`${owner.debtsPath}/${gone.id}`).expect(204);
      await put(owner, gone.id, row).expect(404);

      expect(await stored(owner.workspaceId)).toEqual(before);
      expect(await stored(stranger.workspaceId)).toEqual([]);
    });

    it('simulates from the rows, and asks the next row for the minimum total (ADR-075, AC-5)', async () => {
      const m = await member('Hương');
      const debt = named(await m.createDebt(spay(m)), 'Shopee SPayLater');
      // Without rows: a minimum of 941.700 clears 1.158.619 in two payments.
      const before = await m.view();
      expect(before.strategies.avalanche.months).toBe(2);
      expect(before.totals.minPayment).toBe(941_700n);

      const view = debtsViewSchema.parse(
        (await put(m, debt.id, bills()).expect(200)).body,
      );
      // The bills add up to what is owed and end in the month of the last one.
      const lastMonth = monthOf(bills()[2]!.dueOn);
      for (const strategy of [
        view.strategies.avalanche,
        view.strategies.snowball,
      ]) {
        expect(strategy.debtFreeMonth).toBe(lastMonth);
        expect(strategy.totalInterest).toBe(0n);
      }
      expect(view.monthsWithoutExtra).toBe(view.strategies.avalanche.months);
      expect(view.projection.at(-1)).toEqual({ month: lastMonth, owed: 0n });
      // Today's owed stays the first point.
      expect(view.projection[0]).toEqual({
        month: THIS_MONTH,
        owed: 1_158_619n,
      });
      expect(view.totals.minPayment).toBe(941_700n);

      // A smaller next row is what the total asks for, and never more than is
      // owed.
      const small = debtsViewSchema.parse(
        (
          await put(m, debt.id, [
            { dueOn: addDays(localToday(), 5), amount: '100000' },
          ]).expect(200)
        ).body,
      );
      expect(small.totals.minPayment).toBe(100_000n);
      const huge = debtsViewSchema.parse(
        (
          await put(m, debt.id, [
            { dueOn: addDays(localToday(), 5), amount: '9000000' },
          ]).expect(200)
        ).body,
      );
      expect(huge.totals.minPayment).toBe(1_158_619n);

      // A debt without rows still counts its minimum, beside a scheduled one.
      await m.createDebt(m.installment());
      expect((await m.view()).totals.minPayment).toBe(1_158_619n + 1_650_000n);
    });

    it('refuses a bad schedule with 400 and stores nothing (AC-5)', async () => {
      const { m, debt } = await scheduled('Bảo');
      const before = await stored(m.workspaceId);
      const [base] = await db
        .select({ schedulePaidBase: debts.schedulePaidBase })
        .from(debts)
        .where(eq(debts.id, debt.id));
      const today = localToday();
      const day = (offset: number) => addDays(today, offset);
      const many = Array.from({ length: 25 }, (_, index) => ({
        dueOn: day(index + 1),
        amount: '1000',
      }));
      const bad: [string, unknown][] = [
        [
          'a repeated date',
          {
            entries: [
              { dueOn: day(5), amount: '1000' },
              { dueOn: day(5), amount: '2000' },
            ],
          },
        ],
        ['an amount of 0', { entries: [{ dueOn: day(5), amount: '0' }] }],
        ['a negative amount', { entries: [{ dueOn: day(5), amount: '-1' }] }],
        [
          'an amount past the cap',
          { entries: [{ dueOn: day(5), amount: '1000000000000000' }] },
        ],
        [
          'a date before today',
          { entries: [{ dueOn: day(-1), amount: '1000' }] },
        ],
        [
          'a date that is not one',
          { entries: [{ dueOn: '2027-02-30', amount: '1000' }] },
        ],
        ['25 rows', { entries: many }],
        ['no list', {}],
        ['an unknown field', { entries: [], note: 'x' }],
      ];
      for (const [label, body] of bad) {
        const response = await m.agent
          .put(schedulePath(m, debt.id))
          .send(body as object);
        expect([label, response.status]).toEqual([label, 400]);
        expect(apiErrorSchema.parse(response.body).code).toBe(
          'VALIDATION_FAILED',
        );
      }
      expect(await stored(m.workspaceId)).toEqual(before);
      const [after] = await db
        .select({ schedulePaidBase: debts.schedulePaidBase })
        .from(debts)
        .where(eq(debts.id, debt.id));
      expect(after).toEqual(base);

      // Today itself, and exactly 24 rows, are fine.
      await put(m, debt.id, [{ dueOn: today, amount: '1000' }]).expect(200);
      await put(m, debt.id, many.slice(0, 24)).expect(200);
      expect(await stored(m.workspaceId)).toHaveLength(24);
    });
  });
});
