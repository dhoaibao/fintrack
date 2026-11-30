import {
  apiErrorSchema,
  recurringRuleListSchema,
  recurringRuleSchema,
} from '@fintrack/shared';
import type { INestApplication } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../../src/app.module.js';
import { createApp } from '../../src/bootstrap.js';
import { categories } from '../../src/category/category.schema.js';
import { DB } from '../../src/database/tokens.js';
import type { Db } from '../../src/database/types.js';
import { recurringRules } from '../../src/transaction/recurring-rule.schema.js';
import { workspaceMembers } from '../../src/workspace/workspace.schema.js';
import { createIpAllocator } from './support/auth-session.js';
import { addDays, localToday, recurringMember } from './support/recurring.js';

describe('recurring rule API', () => {
  let app: INestApplication;
  let db: Db;
  const uniqueIp = createIpAllocator('198.18.1', 10);

  beforeAll(async () => {
    app = await createApp(AppModule, { logger: false });
    await app.init();
    db = app.get<Db>(DB);
  });

  afterAll(async () => {
    await app.close();
  });

  const member = (name: string) => recurringMember(app, db, name, uniqueIp());

  const storedRules = (workspaceId: string) =>
    db
      .select()
      .from(recurringRules)
      .where(eq(recurringRules.workspaceId, workspaceId));

  it('stores a rule in one spelling and lists it', async () => {
    const m = await member('An');
    const today = localToday();

    const rule = await m.createRule({
      rrule: 'INTERVAL=1;BYMONTHDAY=-1;FREQ=MONTHLY',
      title: 'Tiền nhà',
      note: 'Chuyển khoản',
    });

    expect(rule).toMatchObject({
      kind: 'expense',
      amount: 45_000n,
      rrule: 'FREQ=MONTHLY;BYMONTHDAY=-1',
      startsOn: today,
      title: 'Tiền nhà',
      note: 'Chuyển khoản',
      status: 'active',
      pausedAt: null,
      pauseReason: null,
    });
    // The last day of this month.
    expect(addDays(rule.nextRunOn!, 1).slice(8)).toBe('01');
    expect(rule.nextRunOn! >= today).toBe(true);

    const listed = await m.agent.get(m.rules).expect(200);
    expect(recurringRuleListSchema.parse(listed.body).rules).toEqual([rule]);
  });

  it('reports a rule with no date left as ended', async () => {
    const m = await member('Ân');
    const start = addDays(localToday(), 1);
    // A monthly day that the few days up to UNTIL do not reach.
    const day = Math.min(Number(addDays(start, 10).slice(8)), 28);

    const rule = await m.createRule({
      rrule: `FREQ=MONTHLY;BYMONTHDAY=${day === Number(start.slice(8)) ? 1 : day};UNTIL=${start.replaceAll('-', '')}`,
      startsOn: start,
    });

    expect(rule).toMatchObject({ status: 'ended', nextRunOn: null });
  });

  it('refuses a schedule or a start it does not support, and stores nothing (AC-3)', async () => {
    const m = await member('Bình');
    const refused: [Record<string, unknown>, string][] = [
      [{ rrule: 'FREQ=WEEKLY;BYDAY=MO' }, 'rrule'],
      [{ rrule: 'FREQ=YEARLY;BYMONTH=3' }, 'rrule'],
      [{ rrule: 'FREQ=HOURLY' }, 'rrule'],
      [{ rrule: 'FREQ=DAILY;COUNT=2' }, 'rrule'],
      [{ rrule: 'FREQ=MONTHLY' }, 'rrule'],
      [{ rrule: 'FREQ=MONTHLY;BYMONTHDAY=29' }, 'rrule'],
      [{ rrule: 'FREQ=MONTHLY;BYMONTHDAY=31' }, 'rrule'],
      [{ rrule: 'FREQ=DAILY;INTERVAL=366' }, 'rrule'],
      [{ rrule: 'FREQ=DAILY;UNTIL=20991231T000000Z' }, 'rrule'],
      [{ rrule: 'FREQ=YEARLY', startsOn: '2096-02-29' }, 'startsOn'],
      [{ startsOn: addDays(localToday(), -1) }, 'startsOn'],
      [{ categoryId: m.salaryId }, 'categoryId'],
      [{ walletId: '0b8f3a54-8d1c-4a8e-9a53-0a8c6a3a1f10' }, 'walletId'],
      [{ kind: 'transfer' }, 'kind'],
      [{ amount: '0' }, 'amount'],
    ];

    for (const [values, path] of refused) {
      const response = await m.agent.post(m.rules).send(m.ruleInput(values));
      expect(response.status, JSON.stringify(values)).toBe(400);
      const error = apiErrorSchema.parse(response.body);
      expect(error.code).toBe('VALIDATION_FAILED');
      expect(error.details?.map((detail) => detail.path.join('.'))).toContain(
        path,
      );
    }
    expect(await storedRules(m.workspaceId)).toEqual([]);
  });

  it('applies the same checks to an edit (AC-3)', async () => {
    const m = await member('Chi');
    const rule = await m.createRule();
    const before = await storedRules(m.workspaceId);
    const refused: [Record<string, unknown>, string][] = [
      [{ rrule: 'FREQ=WEEKLY;BYDAY=MO', startsOn: localToday() }, 'rrule'],
      // A new schedule has to say from when.
      [{ rrule: 'FREQ=WEEKLY' }, 'startsOn'],
      [{ startsOn: addDays(localToday(), -1) }, 'startsOn'],
      [{ rrule: 'FREQ=YEARLY', startsOn: '2096-02-29' }, 'startsOn'],
      [{ categoryId: m.salaryId }, 'categoryId'],
      [{ kind: 'income' }, 'categoryId'],
    ];

    for (const [values, path] of refused) {
      const response = await m.agent
        .patch(`${m.rules}/${rule.id}`)
        .send(values);
      expect(response.status, JSON.stringify(values)).toBe(400);
      expect(
        apiErrorSchema
          .parse(response.body)
          .details?.map((detail) => detail.path.join('.')),
      ).toContain(path);
    }
    expect(await storedRules(m.workspaceId)).toEqual(before);
  });

  it('edits the template, and recounts only for a new schedule', async () => {
    const m = await member('Dung');
    const rule = await m.createRule({ title: 'Cà phê', note: 'Sáng' });
    const patch = async (values: object) =>
      recurringRuleSchema.parse(
        (await m.agent.patch(`${m.rules}/${rule.id}`).send(values).expect(200))
          .body,
      );

    // The same schedule sent again changes no date.
    const template = await patch({
      kind: 'income',
      categoryId: m.salaryId,
      amount: '90000',
      note: null,
      rrule: rule.rrule,
      startsOn: rule.startsOn,
    });
    expect(template).toMatchObject({
      kind: 'income',
      amount: 90_000n,
      title: 'Cà phê',
      note: null,
      nextRunOn: rule.nextRunOn,
    });

    const later = addDays(localToday(), 3);
    expect(
      await patch({ rrule: 'FREQ=WEEKLY', startsOn: later }),
    ).toMatchObject({
      rrule: 'FREQ=WEEKLY',
      startsOn: later,
      nextRunOn: later,
    });
  });

  it('pauses, resumes and deletes a rule', async () => {
    const m = await member('Giang');
    const rule = await m.createRule();
    const act = async (action: string) =>
      recurringRuleSchema.parse(
        (await m.agent.post(`${m.rules}/${rule.id}/${action}`).expect(200))
          .body,
      );

    const paused = await act('pause');
    expect(paused).toMatchObject({ status: 'paused', pauseReason: 'owner' });
    expect(await act('pause')).toEqual(paused);
    const resumed = await act('resume');
    expect(resumed).toMatchObject({
      status: 'active',
      pausedAt: null,
      pauseReason: null,
      nextRunOn: localToday(),
    });
    expect(await act('resume')).toEqual(resumed);

    await m.agent.delete(`${m.rules}/${rule.id}`).expect(204);
    await m.agent.delete(`${m.rules}/${rule.id}`).expect(404);
    await m.agent.post(`${m.rules}/${rule.id}/pause`).expect(404);
    await m.agent
      .patch(`${m.rules}/${rule.id}`)
      .send({ note: 'x' })
      .expect(404);
    expect((await m.agent.get(m.rules).expect(200)).body.rules).toEqual([]);
    // The row stays, so its transactions keep their link.
    expect(await storedRules(m.workspaceId)).toHaveLength(1);
  });

  it('refuses to resume a rule whose template is no longer valid', async () => {
    const m = await member('Hà');
    const rule = await m.createRule();
    await m.agent.post(`${m.rules}/${rule.id}/pause`).expect(200);
    // No route changes a category, so the test does.
    await db
      .update(categories)
      .set({ kind: 'income' })
      .where(eq(categories.id, m.foodId));

    await m.agent.post(`${m.rules}/${rule.id}/resume`).expect(400);

    expect((await storedRules(m.workspaceId))[0]!.pausedAt).not.toBeNull();
  });

  it('lets members read and only the owner write (AC-5)', async () => {
    const owner = await member('Khoa');
    const guest = await member('Lan');
    const stranger = await member('Minh');
    const rule = await owner.createRule();
    await db.insert(workspaceMembers).values({
      workspaceId: owner.workspaceId,
      userId: guest.userId,
      role: 'member',
    });
    const one = `${owner.rules}/${rule.id}`;
    const writes = (agent: typeof guest.agent) => [
      () => agent.post(owner.rules).send(owner.ruleInput()),
      () => agent.patch(one).send({ note: 'x' }),
      () => agent.post(`${one}/pause`),
      () => agent.post(`${one}/resume`),
      () => agent.delete(one),
    ];
    const before = await storedRules(owner.workspaceId);

    await guest.agent.get(owner.rules).expect(200);
    for (const write of writes(guest.agent)) {
      const response = await write();
      expect(response.status).toBe(403);
      expect(apiErrorSchema.parse(response.body).code).toBe('FORBIDDEN');
    }
    await stranger.agent.get(owner.rules).expect(403);
    for (const write of writes(stranger.agent)) {
      expect((await write()).status).toBe(403);
    }
    await request(app.getHttpServer()).get(owner.rules).expect(401);

    // A rule of another workspace is not found under one's own.
    await stranger.agent
      .patch(`${stranger.rules}/${rule.id}`)
      .send({ note: 'x' })
      .expect(404);
    await stranger.agent.delete(`${stranger.rules}/${rule.id}`).expect(404);
    await owner.agent.delete(`${owner.rules}/not-a-rule`).expect(404);
    expect(await storedRules(owner.workspaceId)).toEqual(before);
  });
});
