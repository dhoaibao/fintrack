import {
  apiErrorSchema,
  budgetViewSchema,
  debtDueKey,
  debtsViewSchema,
  notificationListSchema,
  notificationSettingsSchema,
  type NotificationList,
} from '@fintrack/shared';
import { Logger, type INestApplication } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import type pg from 'pg';
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { AppModule } from '../../src/app.module.js';
import { users } from '../../src/auth/auth.schema.js';
import { createApp } from '../../src/bootstrap.js';
import { BudgetWriteService } from '../../src/budget/budget-write.service.js';
import { BudgetService } from '../../src/budget/budget.service.js';
import { DB, PG_POOL } from '../../src/database/tokens.js';
import type { Db } from '../../src/database/types.js';
import { DebtService } from '../../src/debt/debt.service.js';
import { GoalService } from '../../src/goal/goal.service.js';
import {
  EMAIL_SENDER,
  type EmailMessage,
  type EmailSender,
} from '../../src/notification/email-sender.js';
import { NotificationCenterService } from '../../src/notification/notification-center.service.js';
import { notifications } from '../../src/notification/notification.schema.js';
import { RecurringRuleService } from '../../src/transaction/recurring-rule.service.js';
import { PlanningRunService } from '../../src/worker/planning-run.service.js';
import type { QueueService } from '../../src/worker/queue.service.js';
import { workspaceMembers } from '../../src/workspace/workspace.schema.js';
import { createIpAllocator } from './support/auth-session.js';
import { withOneFreeConnection } from './support/one-connection.js';
import { addDays, localToday, recurringMember } from './support/recurring.js';

describe('notifications', () => {
  let app: INestApplication;
  let db: Db;
  let center: NotificationCenterService;
  const uniqueIp = createIpAllocator('198.18.6', 10);

  beforeAll(async () => {
    app = await createApp(AppModule, { logger: false });
    await app.init();
    db = app.get<Db>(DB);
    center = app.get(NotificationCenterService);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await app.close();
  });

  async function member(name: string) {
    const m = await recurringMember(app, db, name, uniqueIp());

    const list = async (base = m.base): Promise<NotificationList> =>
      notificationListSchema.parse(
        (await m.agent.get(`${base}/notifications`).expect(200)).body,
      );

    /** An income of now, which the budget splits. */
    const earn = (amount: string) =>
      m.agent
        .post(`${m.base}/transactions`)
        .send({
          kind: 'income',
          amount,
          walletId: m.walletId,
          categoryId: m.salaryId,
          occurredAt: new Date().toISOString(),
        })
        .expect(201);

    /** A six-jar plan: "Thiết yếu" holds 17.600.000 of 32.000.000. */
    async function plan() {
      await earn('32000000');
      const response = await m.agent
        .post(`${m.base}/budget`)
        .send({ method: 'jars' })
        .expect(201);
      return budgetViewSchema.parse(response.body);
    }

    const spend = (amount: string, categoryId = m.foodId) =>
      m.agent
        .post(`${m.base}/transactions`)
        .send({
          kind: 'expense',
          amount,
          walletId: m.walletId,
          categoryId,
          occurredAt: new Date().toISOString(),
        })
        .expect(201);

    /** A debt that falls due `days` from today. */
    async function debt(
      debtName: string,
      days: number,
      values: Record<string, unknown> = {},
    ): Promise<string> {
      const response = await m.agent
        .post(`${m.base}/debts`)
        .send({
          kind: 'installment',
          name: debtName,
          icon: 'vehicle',
          aprBps: 1200,
          owed: '17800000',
          principal: '30000000',
          lender: 'FE',
          minPayment: '1650000',
          dueDay: Number(addDays(localToday(), days).slice(8)),
          ...values,
        })
        .expect(201);
      return debtsViewSchema
        .parse(response.body)
        .debts.find((each) => each.name === debtName)!.id;
    }

    return { ...m, list, earn, plan, spend, debt };
  }

  type Member = Awaited<ReturnType<typeof member>>;

  const join = (owner: Member, guest: Member) =>
    db.insert(workspaceMembers).values({
      workspaceId: owner.workspaceId,
      userId: guest.userId,
      role: 'member',
    });

  const stored = (workspaceId: string) =>
    db
      .select()
      .from(notifications)
      .where(eq(notifications.workspaceId, workspaceId));

  /**
   * Replaces the sender. Called after every sign-up of a test, whose
   * verification email goes through the same sender.
   */
  function fakeSender(failures = 0) {
    const sent: EmailMessage[] = [];
    let left = failures;
    const send = vi
      .spyOn(app.get<EmailSender>(EMAIL_SENDER), 'send')
      .mockImplementation((message) => {
        if (left > 0) {
          left -= 1;
          return Promise.reject(new Error(`refused for ${message.to}`));
        }
        sent.push(message);
        return Promise.resolve();
      });
    // The spy of the sign-ups may be this one, with its calls still on it.
    send.mockClear();
    return { send, sent };
  }

  it('tells each member once about a jar past 85 percent (AC-2)', async () => {
    const owner = await member('An');
    const guest = await member('Bình');
    await join(owner, guest);
    const planned = await owner.plan();

    // 85% exactly is not past it.
    await owner.spend('14960000');
    expect(await center.checkWorkspace(owner.workspaceId)).toBe(0);

    // A jar to set aside has no pace, however much leaves it.
    const savings = planned.buckets.find((bucket) => bucket.key === 'savings')!;
    const listed = await owner.agent.get(`${owner.base}/categories`);
    const cafe = (
      listed.body.categories as { id: string; name: string }[]
    ).find((category) => category.name === 'Cà phê')!.id;
    await owner.agent
      .put(`${owner.base}/budget/mapping/${cafe}`)
      .send({ bucketId: savings.id })
      .expect(200);
    await owner.spend('3200000', cafe);
    expect(await center.checkWorkspace(owner.workspaceId)).toBe(0);

    await owner.spend('1');
    const both = await Promise.all([
      center.checkWorkspace(owner.workspaceId),
      center.checkWorkspace(owner.workspaceId),
    ]);
    expect(both[0]! + both[1]!).toBe(2);
    expect(await center.checkWorkspace(owner.workspaceId)).toBe(0);
    await owner.spend('1000000');
    expect(await center.checkWorkspace(owner.workspaceId)).toBe(0);

    for (const list of [await owner.list(), await guest.list(owner.base)]) {
      expect(list.unread).toBe(1);
      expect(list.notifications).toHaveLength(1);
      expect(list.notifications[0]).toMatchObject({
        read: false,
        payload: {
          type: 'jar_alert',
          bucketName: 'Thiết yếu',
          periodStart: planned.period.start,
          periodEnd: planned.period.end,
          spent: 14_960_001n,
          limit: 17_600_000n,
          percent: 85,
        },
      });
    }
    // The guest's own workspace hears nothing.
    expect((await guest.list()).notifications).toEqual([]);
  });

  it('alerts while zero-based still has money to place (ADR-105)', async () => {
    const m = await member('Chi');
    await m.earn('5000000');
    await m.agent
      .post(`${m.base}/budget`)
      .send({ method: 'zero_based' })
      .expect(201);
    const added = budgetViewSchema.parse(
      (
        await m.agent
          .post(`${m.base}/budget/buckets`)
          .send({ name: 'Ăn', limit: '100000' })
          .expect(201)
      ).body,
    );
    await m.agent
      .put(`${m.base}/budget/mapping/${m.foodId}`)
      .send({ bucketId: added.buckets[0]!.id })
      .expect(200);
    await m.spend('200000');

    expect(await center.checkWorkspace(m.workspaceId)).toBe(1);
    expect(await center.checkWorkspace(m.workspaceId)).toBe(0);
  });

  it('reminds of unpaid debts due within 3 days only (AC-3)', async () => {
    const m = await member('Dung');
    await m.debt('Hôm nay', 0);
    const card = await m.debt('Thẻ', 3, {
      kind: 'credit_card',
      icon: 'card',
      owed: '6420000',
      principal: undefined,
      lender: undefined,
      minPayment: '640000',
      statementDay: 20,
      newWallet: { name: 'VIB', creditLimit: '30000000' },
    });
    await m.debt('Vay bạn', 2, {
      kind: 'personal',
      lender: undefined,
      minPayment: undefined,
      owed: '2000000',
    });
    await m.debt('Xa quá', 4);
    await m.debt('Hết nợ', 1, { owed: '0' });
    const paid = await m.debt('Trả rồi', 1);
    await m.agent
      .post(`${m.base}/debts/${paid}/payments`)
      .send({ amount: '1650000', walletId: m.walletId, categoryId: m.foodId })
      .expect(201);
    const gone = await m.debt('Đã xóa', 1);
    await m.agent.delete(`${m.base}/debts/${gone}`).expect(204);
    await m.debt('Không hạn', 1, {
      kind: 'personal',
      dueDay: undefined,
    });

    expect(await center.checkWorkspace(m.workspaceId)).toBe(3);
    expect(await center.checkWorkspace(m.workspaceId)).toBe(0);

    const payloads = (await m.list()).notifications.map((each) => each.payload);
    expect(
      payloads
        .map((payload) =>
          payload.type === 'debt_due'
            ? [payload.debtName, payload.amount, payload.dueOn]
            : null,
        )
        .sort(),
    ).toEqual(
      [
        ['Hôm nay', 1_650_000n, localToday()],
        ['Thẻ', 6_420_000n, addDays(localToday(), 3)],
        ['Vay bạn', 2_000_000n, addDays(localToday(), 2)],
      ].sort(),
    );
    expect(payloads).toContainEqual(
      expect.objectContaining({ debtId: card, kind: 'credit_card' }),
    );
    expect(await app.get(DebtService).workspacesWithDueDebts()).toContain(
      m.workspaceId,
    );
  });

  it('reminds from the schedule rows, not the due day (ADR-074, AC-2)', async () => {
    const m = await member('Sương');
    const schedule = (debtId: string, entries: object[]) =>
      m.agent
        .put(`${m.base}/debts/${debtId}/schedule`)
        .send({ entries })
        .expect(200);
    const card = (
      name: string,
      days: number,
      values: Record<string, unknown> = {},
    ) =>
      m.debt(name, days, {
        kind: 'credit_card',
        icon: 'card',
        aprBps: 0,
        owed: '1158619',
        principal: undefined,
        lender: undefined,
        minPayment: '941700',
        statementDay: 20,
        newWallet: { name: `Ví ${name}`, creditLimit: '30000000' },
        ...values,
      });

    // Its due day is today, so without a schedule it would be reminded now;
    // its first row is 20 days away.
    const far = await card('Xa', 0);
    await schedule(far, [
      { dueOn: addDays(localToday(), 20), amount: '941700' },
    ]);
    expect(await center.checkWorkspace(m.workspaceId)).toBe(0);
    expect(await stored(m.workspaceId)).toEqual([]);

    // A row within 3 days asks for that row, not for all that is owed.
    const near = await card('Gần', 20);
    await schedule(near, [
      { dueOn: addDays(localToday(), 2), amount: '941700' },
      { dueOn: addDays(localToday(), 32), amount: '216919' },
    ]);
    // A loan with no due day is reminded through its row alone.
    const flexible = await m.debt('Vay bạn', 1, {
      kind: 'personal',
      dueDay: undefined,
      lender: undefined,
      minPayment: undefined,
      owed: '2000000',
    });
    await schedule(flexible, [
      { dueOn: addDays(localToday(), 1), amount: '3000000' },
    ]);
    // Nothing owed, so a row asks for nothing.
    const clear = await m.debt('Hết nợ', 1, {
      kind: 'personal',
      dueDay: undefined,
      lender: undefined,
      minPayment: undefined,
      owed: '0',
    });
    await schedule(clear, [
      { dueOn: addDays(localToday(), 1), amount: '500000' },
    ]);

    expect(await center.checkWorkspace(m.workspaceId)).toBe(2);
    expect(await center.checkWorkspace(m.workspaceId)).toBe(0);
    const payloads = (await m.list()).notifications.map((each) => each.payload);
    expect(
      payloads
        .map((payload) =>
          payload.type === 'debt_due'
            ? [payload.debtName, payload.amount, payload.dueOn]
            : null,
        )
        .sort(),
    ).toEqual(
      [
        ['Gần', 941_700n, addDays(localToday(), 2)],
        // Capped at what is owed.
        ['Vay bạn', 2_000_000n, addDays(localToday(), 1)],
      ].sort(),
    );
    expect((await stored(m.workspaceId)).map((row) => row.key).sort()).toEqual(
      [
        debtDueKey(near, addDays(localToday(), 2)),
        debtDueKey(flexible, addDays(localToday(), 1)),
      ].sort(),
    );
    // Its debts have a due day or a row, and the query still reads ids only.
    expect(await app.get(DebtService).workspacesWithDueDebts()).toContain(
      m.workspaceId,
    );
  });

  it('finds a workspace whose only due date is a schedule row (ADR-074, AC-2)', async () => {
    const m = await member('Tuyết');
    const loan = await m.debt('Vay bạn', 1, {
      kind: 'personal',
      dueDay: undefined,
      lender: undefined,
      minPayment: undefined,
    });
    expect(await app.get(DebtService).workspacesWithDueDebts()).not.toContain(
      m.workspaceId,
    );
    await m.agent
      .put(`${m.base}/debts/${loan}/schedule`)
      .send({
        entries: [{ dueOn: addDays(localToday(), 1), amount: '100000' }],
      })
      .expect(200);

    const found = await app.get(DebtService).workspacesWithDueDebts();
    expect(found).toContain(m.workspaceId);
    expect(found.every((each) => typeof each === 'string')).toBe(true);
  });

  it('still makes the debt reminders when the budget read fails', async () => {
    const m = await member('Đạt');
    await m.debt('Hôm nay', 0);
    vi.spyOn(app.get(BudgetService), 'getView').mockRejectedValue(
      new Error('budget down'),
    );

    await expect(center.checkWorkspace(m.workspaceId)).rejects.toThrow(
      'budget down',
    );
    const payloads = (await m.list()).notifications.map((each) => each.payload);
    expect(payloads).toHaveLength(1);
    expect(payloads[0]).toMatchObject({
      type: 'debt_due',
      debtName: 'Hôm nay',
    });
  });

  it("lists, reads, and switches only the member's own (AC-4)", async () => {
    const owner = await member('Giang');
    const guest = await member('Hà');
    const stranger = await member('Khoa');
    await join(owner, guest);

    const settings = async (agent: Member['agent']) =>
      notificationSettingsSchema.parse(
        (await agent.get(`${owner.base}/notification-settings`).expect(200))
          .body,
      ).settings;
    expect(await settings(guest.agent)).toEqual([
      { type: 'jar_alert', inApp: true, email: true },
      { type: 'debt_due', inApp: true, email: true },
    ]);
    // The guest wants nothing about jars.
    await guest.agent
      .put(`${owner.base}/notification-settings/jar_alert`)
      .send({ inApp: false, email: false })
      .expect(200);
    expect((await settings(guest.agent))[0]).toEqual({
      type: 'jar_alert',
      inApp: false,
      email: false,
    });
    expect((await settings(owner.agent))[0]!.inApp).toBe(true);

    await owner.plan();
    await owner.spend('16000000');
    await owner.debt('Xe', 1);
    expect(await center.checkWorkspace(owner.workspaceId)).toBe(3);
    expect((await owner.list()).unread).toBe(2);
    expect(
      (await guest.list(owner.base)).notifications.map(
        (each) => each.payload.type,
      ),
    ).toEqual(['debt_due']);

    const read = notificationListSchema.parse(
      (await guest.agent.post(`${owner.base}/notifications/read`).expect(200))
        .body,
    );
    expect(read.unread).toBe(0);
    expect(read.notifications[0]!.read).toBe(true);
    expect((await owner.list()).unread).toBe(2);

    for (const response of [
      await stranger.agent.get(`${owner.base}/notifications`),
      await stranger.agent.post(`${owner.base}/notifications/read`),
      await stranger.agent.get(`${owner.base}/notification-settings`),
      await stranger.agent
        .put(`${owner.base}/notification-settings/debt_due`)
        .send({ inApp: false, email: false }),
    ]) {
      expect(response.status).toBe(403);
      expect(apiErrorSchema.parse(response.body).code).toBe('FORBIDDEN');
    }
    await owner.agent
      .put(`${owner.base}/notification-settings/other`)
      .send({ inApp: false, email: false })
      .expect(404);
    await owner.agent
      .put(`${owner.base}/notification-settings/debt_due`)
      .send({ inApp: false })
      .expect(400);
    expect((await stranger.list()).notifications).toEqual([]);
  });

  it('keeps an in-app row from a member who only wants email (AC-4)', async () => {
    const m = await member('Lan');
    await m.agent
      .put(`${m.base}/notification-settings/debt_due`)
      .send({ inApp: false, email: true })
      .expect(200);
    await m.debt('Xe', 1);

    expect(await center.checkWorkspace(m.workspaceId)).toBe(1);
    expect(await m.list()).toEqual({ notifications: [], unread: 0 });
    expect(await stored(m.workspaceId)).toMatchObject([
      { inApp: false, emailState: 'pending' },
    ]);
  });

  it('emails verified members once, trying a failed send again (AC-5)', async () => {
    const owner = await member('Minh');
    const guest = await member('Nam');
    await join(owner, guest);
    await db
      .update(users)
      .set({ emailVerified: false })
      .where(eq(users.id, guest.userId));
    const debtId = await owner.debt('<b>Xe</b>', 1);
    const [{ email }] = (await db
      .select({ email: users.email })
      .from(users)
      .where(eq(users.id, owner.userId))) as [{ email: string }];
    const { send, sent } = fakeSender(2);

    await center.checkWorkspace(owner.workspaceId);
    expect(await center.workspacesWithPendingEmail()).toContain(
      owner.workspaceId,
    );
    const run = () => center.sendPendingEmails(owner.workspaceId);
    expect(await run()).toEqual({ sent: 0, failed: 1 });
    expect(await run()).toEqual({ sent: 0, failed: 1 });
    // Two runs at once send it once: the row's lock is skipped.
    const [first, second] = await Promise.all([run(), run()]);
    expect(first.sent + second.sent).toBe(1);
    expect(await run()).toEqual({ sent: 0, failed: 0 });

    expect(send).toHaveBeenCalledTimes(3);
    expect(sent).toHaveLength(1);
    expect(sent[0]!.to).toBe(email);
    expect(sent[0]!.subject).toContain('đến hạn');
    expect(sent[0]!.html).toContain('&lt;b&gt;Xe&lt;/b&gt;');
    expect(sent[0]!.html).not.toContain('<b>');
    expect(sent[0]!.html).toContain(
      `href="http://localhost:3000/debts/${debtId}"`,
    );
    const rows = await stored(owner.workspaceId);
    expect(
      rows.map((row) => [row.userId, row.emailState, row.emailAttempts]).sort(),
    ).toEqual(
      [
        [owner.userId, 'sent', 3],
        // An address that is not verified gets nothing.
        [guest.userId, 'none', 0],
      ].sort(),
    );
    expect(await center.workspacesWithPendingEmail()).not.toContain(
      owner.workspaceId,
    );
  });

  it('emails each member in their own language, quoting stored names (ADR-090)', async () => {
    const owner = await member('Minh');
    const guest = await member('Nam');
    await join(owner, guest);
    await db
      .update(users)
      .set({ language: 'en' })
      .where(eq(users.id, guest.userId));
    await owner.debt('Xe máy', 1);
    const addresses = new Map(
      (await db.select({ id: users.id, email: users.email }).from(users)).map(
        (row) => [row.id, row.email],
      ),
    );
    const { sent } = fakeSender();

    await center.checkWorkspace(owner.workspaceId);
    await center.sendPendingEmails(owner.workspaceId);

    const to = (userId: string) =>
      sent.find((message) => message.to === addresses.get(userId))!;
    expect(to(owner.userId).subject).toContain('Xe máy đến hạn');
    expect(to(owner.userId).html).toContain('lang="vi"');
    expect(to(guest.userId).subject).toContain('Xe máy');
    expect(to(guest.userId).subject).not.toContain('đến hạn');
    expect(to(guest.userId).html).toContain('lang="en"');
  });

  it('sends a disabled member nothing, and keeps their row (ADR-087)', async () => {
    const owner = await member('Vân');
    await owner.debt('Xe', 1);
    const { send } = fakeSender();
    await center.checkWorkspace(owner.workspaceId);
    // Disabled after the row was made, which is the harder case.
    await db
      .update(users)
      .set({ banned: true })
      .where(eq(users.id, owner.userId));

    expect(await center.sendPendingEmails(owner.workspaceId)).toEqual({
      sent: 0,
      failed: 0,
    });
    expect(send).not.toHaveBeenCalled();
    expect(await stored(owner.workspaceId)).toMatchObject([
      { inApp: true, emailState: 'none', emailAttempts: 0 },
    ]);
  });

  it('sends nothing to a member who switched email off after the row was made (AC-5)', async () => {
    const owner = await member('Tuấn');
    const guest = await member('Uyên');
    await join(owner, guest);
    await owner.debt('Xe', 1);
    const { send, sent } = fakeSender();
    await center.checkWorkspace(owner.workspaceId);
    expect(
      (await stored(owner.workspaceId)).map((row) => row.emailState),
    ).toEqual(['pending', 'pending']);

    await guest.agent
      .put(`${owner.base}/notification-settings/debt_due`)
      .send({ inApp: true, email: false })
      .expect(200);

    expect(await center.sendPendingEmails(owner.workspaceId)).toEqual({
      sent: 1,
      failed: 0,
    });
    expect(send).toHaveBeenCalledTimes(1);
    expect(sent).toHaveLength(1);
    const rows = await stored(owner.workspaceId);
    expect(
      rows.map((row) => [row.userId, row.emailState, row.emailAttempts]).sort(),
    ).toEqual(
      [
        [owner.userId, 'sent', 1],
        // Nothing was tried for a member who does not want it.
        [guest.userId, 'none', 0],
      ].sort(),
    );
    expect(await center.workspacesWithPendingEmail()).not.toContain(
      owner.workspaceId,
    );
  });

  it('gives an email up after its third failure (AC-5)', async () => {
    const m = await member('Phúc');
    await m.debt('Xe', 1);
    const { send } = fakeSender(10);
    await center.checkWorkspace(m.workspaceId);

    for (let run = 0; run < 5; run += 1) {
      await center.sendPendingEmails(m.workspaceId);
    }

    expect(send).toHaveBeenCalledTimes(3);
    expect(await stored(m.workspaceId)).toMatchObject([
      { emailState: 'failed', emailAttempts: 3 },
    ]);
  });

  it('sends an email on the connection that holds its row', async () => {
    const m = await member('Giang');
    await m.debt('Xe', 1);
    const [{ email }] = (await db
      .select({ email: users.email })
      .from(users)
      .where(eq(users.id, m.userId))) as [{ email: string }];
    const { sent } = fakeSender();
    await center.checkWorkspace(m.workspaceId);

    expect(
      await withOneFreeConnection(app.get<pg.Pool>(PG_POOL), () =>
        center.sendPendingEmails(m.workspaceId),
      ),
    ).toEqual({ sent: 1, failed: 0 });
    expect(sent.map((message) => message.to)).toEqual([email]);
    expect(await stored(m.workspaceId)).toMatchObject([
      { emailState: 'sent', emailAttempts: 1 },
    ]);
  });

  it('checks the other workspaces after one fails, and logs no content (AC-6)', async () => {
    const pair = [await member('Quân'), await member('Sơn')].sort((a, b) =>
      a.workspaceId.localeCompare(b.workspaceId),
    );
    // The run takes workspaces in id order: the broken one comes first.
    const [broken, healthy] = pair as [Member, Member];
    await broken.debt('Nợ kín', 1);
    await healthy.debt('Nợ kín', 1);
    fakeSender(100);
    const check = center.checkWorkspace.bind(center);
    vi.spyOn(center, 'checkWorkspace').mockImplementation((workspaceId) =>
      workspaceId === broken.workspaceId
        ? Promise.reject(new Error('secret 1650000'))
        : check(workspaceId),
    );
    const lines: string[] = [];
    for (const level of ['log', 'warn', 'error'] as const) {
      vi.spyOn(Logger.prototype, level).mockImplementation((message) => {
        lines.push(String(message));
      });
    }

    const run = new PlanningRunService(
      {} as QueueService,
      app.get(BudgetWriteService),
      app.get(RecurringRuleService),
      app.get(GoalService),
      app.get(DebtService),
      center,
    );
    await expect(run.run()).rejects.toThrow(/The planning run failed for/);

    expect(await stored(healthy.workspaceId)).toHaveLength(1);
    expect(await stored(broken.workspaceId)).toHaveLength(0);
    const logged = lines.join('\n');
    expect(logged).toContain('notification check failed');
    expect(logged).toContain('were not sent');
    for (const secret of ['Nợ kín', '1650000', 'secret', '@example.test']) {
      expect(logged).not.toContain(secret);
    }
  });
});
