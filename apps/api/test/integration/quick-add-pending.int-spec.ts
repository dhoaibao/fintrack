import {
  apiErrorSchema,
  pendingItemsResponseSchema,
  quickAddParseSchema,
  type QuickAddParseWire,
} from '@fintrack/shared';
import type { INestApplication } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { aiParses, correctionExamples } from '../../src/ai/ai.schema.js';
import { AppModule } from '../../src/app.module.js';
import { createApp } from '../../src/bootstrap.js';
import { merchantRules } from '../../src/category/category.schema.js';
import { DB } from '../../src/database/tokens.js';
import type { Db } from '../../src/database/types.js';
import { transactions } from '../../src/transaction/transaction.schema.js';
import { createIpAllocator, signUpAndSignIn } from './support/auth-session.js';

// Pending items of quick add: AC-1 to AC-4 of the pending-items run.
describe('Pending quick-add items', () => {
  let app: INestApplication;
  let db: Db;
  const uniqueIp = createIpAllocator('198.19.2', 10);

  beforeAll(async () => {
    app = await createApp(AppModule, { logger: false });
    await app.init();
    db = app.get<Db>(DB);
  });

  afterAll(async () => {
    await app.close();
  });

  async function createMember() {
    const { agent } = await signUpAndSignIn({
      app,
      db,
      name: 'Pending',
      ip: uniqueIp(),
    });
    const workspaceId = (await agent.get('/api/workspaces').expect(200)).body
      .workspaces[0].id as string;
    const base = `/api/workspaces/${workspaceId}`;
    const walletId = (await agent.get(`${base}/wallets`).expect(200)).body
      .wallets[0].id as string;
    const categories = (await agent.get(`${base}/categories`).expect(200)).body
      .categories as { id: string; kind: string }[];
    const foodId = categories.find(({ kind }) => kind === 'expense')!.id;
    const incomeId = categories.find(({ kind }) => kind === 'income')!.id;
    const quickAdd = `${base}/quick-add/parses`;

    return {
      agent,
      workspaceId,
      walletId,
      foodId,
      incomeId,
      quickAdd,

      async parse(text: string) {
        const res = await agent.post(quickAdd).send({ text }).expect(201);
        quickAddParseSchema.parse(res.body);
        return res.body as QuickAddParseWire;
      },

      /** An item as the screen sends it, with what the user changed. */
      item(
        parse: QuickAddParseWire,
        index: number,
        changes: Record<string, unknown> = {},
        option: number | null = null,
      ) {
        const result = parse.items[index]!.parsed;
        const chosen = {
          ...result,
          ...(option === null ? {} : result.question!.options[option]!.values),
        };
        return {
          index,
          option,
          kind: chosen.kind,
          amount: chosen.amount,
          title: chosen.merchant,
          categoryId: chosen.categoryId,
          walletId: chosen.walletId ?? walletId,
          occurredAt: chosen.occurredAt,
          split: chosen.split,
          ...changes,
        };
      },

      save(parseId: string, body: Record<string, unknown>) {
        return agent.post(`${quickAdd}/${parseId}/save`).send(body);
      },

      confirm(parseId: string, index: number, body: Record<string, unknown>) {
        // The index is in the path.
        const rest = { ...body };
        delete rest.index;
        return agent
          .post(`${quickAdd}/${parseId}/pending/${index}/confirm`)
          .send(rest);
      },

      discard(parseId: string, index: number) {
        return agent.delete(`${quickAdd}/${parseId}/pending/${index}`);
      },

      async pending() {
        const res = await agent.get(`${quickAdd}/pending`).expect(200);
        return pendingItemsResponseSchema.parse(res.body).items;
      },

      undo(parseId: string) {
        return agent.post(`${quickAdd}/${parseId}/undo`);
      },

      async balance() {
        const res = await agent.get(`${base}/wallets`).expect(200);
        return res.body.wallets[0].balance as string;
      },

      async overview() {
        const res = await agent.get(`${base}/overview`).expect(200);
        return res.body as { monthExpense: string; totalAssets: string };
      },

      async month() {
        const res = await agent.get(`${base}/transactions`).expect(200);
        return (
          res.body.days as { transactions: { amount: string }[] }[]
        ).flatMap((day) => day.transactions.map(({ amount }) => amount));
      },

      stored(parseId: string) {
        return db
          .select({ deletedAt: transactions.deletedAt })
          .from(transactions)
          .where(
            and(
              eq(transactions.workspaceId, workspaceId),
              eq(transactions.aiParseId, parseId),
            ),
          );
      },

      examples() {
        return db
          .select()
          .from(correctionExamples)
          .where(eq(correctionExamples.workspaceId, workspaceId));
      },

      rules() {
        return db
          .select()
          .from(merchantRules)
          .where(eq(merchantRules.workspaceId, workspaceId));
      },

      async record(parseId: string) {
        const [row] = await db
          .select()
          .from(aiParses)
          .where(
            and(
              eq(aiParses.workspaceId, workspaceId),
              eq(aiParses.id, parseId),
            ),
          );
        return row!;
      },
    };
  }

  type Member = Awaited<ReturnType<typeof createMember>>;

  /** Saves "cf" and leaves the hotpot waiting, as the screen would. */
  async function partialSave(member: Member, learn = true) {
    const parse = await member.parse('cf 35k, lẩu 420k chia 4');
    const ready = member.item(parse, 0, { categoryId: member.foodId });
    const waiting = member.item(parse, 1);
    const res = await member.save(parse.id, {
      learn,
      items: [ready],
      pending: [waiting],
    });
    expect(res.status).toBe(201);
    return { parse, ready, waiting };
  }

  it('keeps the left-out items, changes no figure, and refuses a second save (AC-1, AC-2)', async () => {
    const member = await createMember();
    const { parse, waiting } = await partialSave(member);

    const items = await member.pending();
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      parseId: parse.id,
      text: parse.items[1]!.text,
      index: 1,
      option: null,
      amount: BigInt(waiting.amount!),
      categoryId: null,
    });
    expect((await member.record(parse.id)).correctFirstTry).toBe(false);
    expect(await member.stored(parse.id)).toHaveLength(1);

    // Only the saved item counts, wherever a figure is read.
    expect(await member.balance()).toBe('-35000');
    expect((await member.overview()).monthExpense).toBe('35000');
    expect(await member.month()).toEqual(['35000']);

    const again = await member.save(parse.id, {
      items: [member.item(parse, 1, { categoryId: member.foodId })],
    });
    expect(again.status).toBe(409);
    expect(apiErrorSchema.strict().parse(again.body).code).toBe('CONFLICT');
    expect(await member.stored(parse.id)).toHaveLength(1);
    expect(await member.pending()).toHaveLength(1);

    // A confirm adds exactly that item.
    const confirmation = member.item(
      parse,
      1,
      { categoryId: member.foodId },
      0,
    );
    const res = await member.confirm(parse.id, 1, confirmation).expect(201);
    expect(res.body.transactions).toHaveLength(1);
    expect(res.body.transactions[0]).toMatchObject({
      source: 'quick_add',
      amount: confirmation.amount,
    });
    expect(await member.balance()).toBe(
      `-${35000n + BigInt(confirmation.amount!)}`,
    );
    expect(await member.month()).toHaveLength(2);
    expect(await member.pending()).toEqual([]);
    expect((await member.record(parse.id)).pending).toBeNull();
  });

  it('creates one transaction when two confirms arrive together (AC-3)', async () => {
    const member = await createMember();
    const { parse } = await partialSave(member);
    const confirmation = member.item(
      parse,
      1,
      { categoryId: member.foodId },
      0,
    );

    const responses = await Promise.all([
      member.confirm(parse.id, 1, confirmation),
      member.confirm(parse.id, 1, confirmation),
    ]);

    expect(responses.map(({ status }) => status).sort()).toEqual([201, 404]);
    expect(await member.stored(parse.id)).toHaveLength(2);
    expect(await member.pending()).toEqual([]);
    const late = await member.confirm(parse.id, 1, confirmation);
    expect(late.status).toBe(404);
  });

  it('refuses an invalid confirm at its field and keeps the item (AC-3)', async () => {
    const member = await createMember();
    const { parse } = await partialSave(member);
    const valid = member.item(parse, 1, { categoryId: member.foodId }, 0);

    const cases: [string, Record<string, unknown>][] = [
      ['categoryId', { categoryId: member.incomeId }],
      ['categoryId', { categoryId: '00000000-0000-4000-8000-000000000000' }],
      ['walletId', { walletId: '00000000-0000-4000-8000-000000000000' }],
      ['option', { option: 3 }],
      ['amount', { amount: null }],
    ];
    for (const [field, change] of cases) {
      const res = await member.confirm(parse.id, 1, { ...valid, ...change });
      expect(res.status).toBe(400);
      const error = apiErrorSchema.strict().parse(res.body);
      expect(error.code).toBe('VALIDATION_FAILED');
      expect(error.details?.map((detail) => detail.path.join('.'))).toEqual([
        field,
      ]);
    }
    expect(await member.stored(parse.id)).toHaveLength(1);
    expect(await member.pending()).toHaveLength(1);
    expect(await member.balance()).toBe('-35000');
  });

  it('learns on confirm as the save chose (AC-3)', async () => {
    const on = await createMember();
    const learned = await partialSave(on, true);
    const rulesAfterSave = (await on.rules()).length;
    const examplesAfterSave = (await on.examples()).length;
    await on
      .confirm(
        learned.parse.id,
        1,
        on.item(learned.parse, 1, { categoryId: on.foodId }, 0),
      )
      .expect(201);
    expect((await on.examples()).length).toBeGreaterThan(examplesAfterSave);
    // The confirmed item taught its words and its category.
    const rules = await on.rules();
    expect(rules.length).toBeGreaterThan(rulesAfterSave);
    expect(
      rules.map(({ pattern, categoryId }) => [pattern, categoryId]),
    ).toContainEqual([learned.parse.items[1]!.text.split(' ')[0], on.foodId]);

    const off = await createMember();
    const silent = await partialSave(off, false);
    expect(await off.rules()).toEqual([]);
    expect(await off.examples()).toEqual([]);
    await off
      .confirm(
        silent.parse.id,
        1,
        off.item(silent.parse, 1, { categoryId: off.foodId }, 0),
      )
      .expect(201);
    expect(await off.rules()).toEqual([]);
    expect(await off.examples()).toEqual([]);
  });

  it('sets the title of a rule when a confirm changes only the title (AC-5)', async () => {
    const member = await createMember();
    // A rule for "lẩu" that holds the typed words as its title.
    const taught = await member.parse('lẩu 100k');
    await member.save(taught.id, {
      items: [member.item(taught, 0, { categoryId: member.foodId })],
    });
    const parse = await member.parse('cf 35k, lẩu 420k chia 4');
    expect(parse.items[1]!.parsed.categoryId).toBe(member.foodId);
    await member
      .save(parse.id, {
        learn: true,
        items: [member.item(parse, 0, { categoryId: member.foodId })],
        pending: [member.item(parse, 1)],
      })
      .expect(201);
    const examples = (await member.examples()).length;

    await member
      .confirm(parse.id, 1, member.item(parse, 1, { title: 'Lẩu' }, 0))
      .expect(201);

    const rules = await member.rules();
    expect(
      rules.map(({ pattern, categoryId, title }) => [
        pattern,
        categoryId,
        title,
      ]),
    ).toContainEqual(['lẩu', member.foodId, 'Lẩu']);
    // The title is no correction.
    expect(await member.examples()).toHaveLength(examples);
  });

  it('discards an item without a transaction, once (AC-4)', async () => {
    const member = await createMember();
    const { parse } = await partialSave(member);

    await member.discard(parse.id, 1).expect(204);

    expect(await member.pending()).toEqual([]);
    expect(await member.stored(parse.id)).toHaveLength(1);
    expect(await member.balance()).toBe('-35000');
    expect((await member.discard(parse.id, 1)).status).toBe(404);
    const confirmation = member.item(
      parse,
      1,
      { categoryId: member.foodId },
      0,
    );
    expect((await member.confirm(parse.id, 1, confirmation)).status).toBe(404);
    expect((await member.discard(parse.id, 0)).status).toBe(404);
  });

  it('removes the pending items with the transactions on undo (AC-4)', async () => {
    const member = await createMember();
    const { parse } = await partialSave(member);

    await member.undo(parse.id).expect(204);

    expect(await member.pending()).toEqual([]);
    expect((await member.record(parse.id)).pending).toBeNull();
    expect(await member.balance()).toBe('0');
    expect((await member.stored(parse.id))[0]!.deletedAt).not.toBeNull();
    const confirmation = member.item(
      parse,
      1,
      { categoryId: member.foodId },
      0,
    );
    expect((await member.confirm(parse.id, 1, confirmation)).status).toBe(404);
    expect((await member.discard(parse.id, 1)).status).toBe(404);
  });

  it('keeps no pending item for a parse saved without any (AC-1)', async () => {
    const member = await createMember();
    const parse = await member.parse('cf 35k');

    await member
      .save(parse.id, {
        items: [member.item(parse, 0, { categoryId: member.foodId })],
      })
      .expect(201);

    expect(await member.pending()).toEqual([]);
    expect((await member.record(parse.id)).pending).toBeNull();
  });

  it('refuses a pending index that the parse does not have (AC-1)', async () => {
    const member = await createMember();
    const parse = await member.parse('cf 35k');

    const res = await member.save(parse.id, {
      items: [member.item(parse, 0, { categoryId: member.foodId })],
      pending: [{ ...member.item(parse, 0), index: 5 }],
    });

    expect(res.status).toBe(400);
    expect(
      apiErrorSchema
        .strict()
        .parse(res.body)
        .details?.map((detail) => detail.path.join('.')),
    ).toEqual(['pending.0.index']);
    expect(await member.stored(parse.id)).toEqual([]);
  });

  it('treats an index that is not plain digits as no item (R1-2)', async () => {
    const member = await createMember();
    const { parse } = await partialSave(member);
    const confirmation = member.item(
      parse,
      1,
      { categoryId: member.foodId },
      0,
    );

    for (const index of ['%20', '1e0', '0x1', '01', '+1', '1.0', '-1', '99']) {
      const rest: Record<string, unknown> = { ...confirmation };
      delete rest.index;
      const confirm = await member.agent
        .post(`${member.quickAdd}/${parse.id}/pending/${index}/confirm`)
        .send(rest);
      expect(confirm.status, `confirm ${index}`).toBe(404);
      const discard = await member.agent.delete(
        `${member.quickAdd}/${parse.id}/pending/${index}`,
      );
      expect(discard.status, `discard ${index}`).toBe(404);
    }

    expect(await member.pending()).toHaveLength(1);
    expect(await member.stored(parse.id)).toHaveLength(1);
  });
});
