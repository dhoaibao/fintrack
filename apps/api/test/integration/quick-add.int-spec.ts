import { randomUUID } from 'node:crypto';
import {
  apiErrorSchema,
  quickAddParseSchema,
  transactionSchema,
  type QuickAddParseWire,
  type TransactionWire,
} from '@fintrack/shared';
import type { INestApplication } from '@nestjs/common';
import { and, asc, eq } from 'drizzle-orm';
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { aiParses, correctionExamples } from '../../src/ai/ai.schema.js';
import { AppModule } from '../../src/app.module.js';
import { createApp } from '../../src/bootstrap.js';
import { merchantRules } from '../../src/category/category.schema.js';
import { DB } from '../../src/database/tokens.js';
import type { Db } from '../../src/database/types.js';
import { transactions } from '../../src/transaction/transaction.schema.js';
import { createIpAllocator, signUpAndSignIn } from './support/auth-session.js';

type ParsedWire = QuickAddParseWire['items'][number]['parsed'];

describe('Quick add without AI', () => {
  let app: INestApplication;
  let db: Db;
  const uniqueIp = createIpAllocator('192.0.2', 100);

  beforeAll(async () => {
    app = await createApp(AppModule, { logger: false });
    await app.init();
    db = app.get<Db>(DB);
  });

  afterAll(async () => {
    await app.close();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  /** A new user, whose workspace has the default wallet and categories. */
  async function createMember() {
    const { agent, user } = await signUpAndSignIn({
      app,
      db,
      name: 'Quick Add',
      ip: uniqueIp(),
    });
    const wsRes = await agent.get('/api/workspaces').expect(200);
    const workspaceId = wsRes.body.workspaces[0].id as string;
    const base = `/api/workspaces/${workspaceId}`;
    const walletsRes = await agent.get(`${base}/wallets`).expect(200);
    const cashId = walletsRes.body.wallets[0].id as string;
    const catsRes = await agent.get(`${base}/categories`).expect(200);
    const categories = catsRes.body.categories as {
      id: string;
      kind: string;
    }[];
    const [foodId, otherId] = categories
      .filter((category) => category.kind === 'expense')
      .map((category) => category.id) as [string, string];
    const incomeId = categories.find(({ kind }) => kind === 'income')!.id;

    const requestParse = (text: string) =>
      agent.post(`${base}/quick-add/parses`).send({ text });

    return {
      agent,
      userId: user.id,
      workspaceId,
      base,
      cashId,
      foodId,
      otherId,
      incomeId,
      requestParse,

      async parse(text: string) {
        const res = await requestParse(text).expect(201);
        quickAddParseSchema.parse(res.body);
        return res.body as QuickAddParseWire;
      },

      save(parseId: string, items: unknown[], learn?: boolean) {
        return agent
          .post(`${base}/quick-add/parses/${parseId}/save`)
          .send({ items, ...(learn !== undefined && { learn }) });
      },

      undo(parseId: string) {
        return agent.post(`${base}/quick-add/parses/${parseId}/undo`);
      },

      async createWallet(name: string) {
        const res = await agent
          .post(`${base}/wallets`)
          .send({ type: 'ewallet', name, openingBalance: '0' })
          .expect(201);
        return res.body.id as string;
      },

      async listTransactions() {
        const res = await agent.get(`${base}/transactions`).expect(200);
        return (
          res.body.days as { date: string; transactions: TransactionWire[] }[]
        ).flatMap((day) =>
          day.transactions.map((tx) => ({ ...tx, day: day.date })),
        );
      },

      async balances() {
        const res = await agent.get(`${base}/wallets`).expect(200);
        return (res.body.wallets as { balance: string }[]).map(
          (wallet) => wallet.balance,
        );
      },

      rules() {
        return db
          .select({
            pattern: merchantRules.pattern,
            categoryId: merchantRules.categoryId,
            walletId: merchantRules.walletId,
          })
          .from(merchantRules)
          .where(eq(merchantRules.workspaceId, workspaceId))
          .orderBy(asc(merchantRules.pattern));
      },

      /** Apart from `rules`, so that those expectations hold what they did. */
      titles() {
        return db
          .select({
            pattern: merchantRules.pattern,
            title: merchantRules.title,
          })
          .from(merchantRules)
          .where(eq(merchantRules.workspaceId, workspaceId))
          .orderBy(asc(merchantRules.pattern));
      },

      examples() {
        return db
          .select()
          .from(correctionExamples)
          .where(eq(correctionExamples.workspaceId, workspaceId));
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

  /**
   * An item of a save as the screen sends it: the parse result, or the chosen
   * option of it, with what the user filled or changed.
   */
  function saved(
    parse: QuickAddParseWire,
    index: number,
    changes: Record<string, unknown> = {},
    option: number | null = null,
  ) {
    const result: ParsedWire = parse.items[index]!.parsed;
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
      walletId: chosen.walletId,
      occurredAt: chosen.occurredAt,
      split: chosen.split,
      ...changes,
    };
  }

  /** Saves the one item of `text` with these changes, which teaches them. */
  async function teach(
    member: Member,
    text: string,
    changes: Record<string, unknown>,
    learn?: boolean,
  ) {
    const parse = await member.parse(text);
    await member.save(parse.id, [saved(parse, 0, changes)], learn).expect(201);
    return parse;
  }

  function errorOf(body: unknown) {
    const error = apiErrorSchema.strict().parse(body);
    return {
      code: error.code,
      paths: error.details?.map((detail) => detail.path.join('.')),
    };
  }

  it('reads amounts and a named wallet without a provider (AC-1)', async () => {
    const member = await createMember();
    const momoId = await member.createWallet('MoMo');

    const parse = await member.parse('cf 35k, xăng 80k momo');

    expect(parse.items).toMatchObject([
      {
        text: 'cf 35k',
        parsed: {
          kind: 'expense',
          amount: '35000',
          merchant: 'cf',
          categoryId: null,
          walletId: member.cashId,
          confidence: 0,
          question: null,
        },
      },
      {
        text: 'xăng 80k momo',
        parsed: { amount: '80000', merchant: 'xăng', walletId: momoId },
      },
    ]);
    const res = await member
      .save(parse.id, [
        saved(parse, 0, { categoryId: member.foodId }),
        saved(parse, 1, { categoryId: member.otherId }),
      ])
      .expect(201);
    expect(res.body.transactions).toMatchObject([
      { amount: '35000', walletId: member.cashId, title: 'cf' },
      { amount: '80000', walletId: momoId, title: 'xăng' },
    ]);
  });

  it('is certain after the category is corrected once, and undo keeps that (AC-2)', async () => {
    const member = await createMember();

    const first = await teach(member, 'CF 35k', { categoryId: member.foodId });

    expect(await member.rules()).toEqual([
      { pattern: 'cf', categoryId: member.foodId, walletId: null },
    ]);
    expect(await member.examples()).toMatchObject([
      {
        createdBy: member.userId,
        aiParseId: first.id,
        itemText: 'CF 35k',
        corrected: { amount: '35000', categoryId: member.foodId },
      },
    ]);
    const again = await member.parse('cf 30k');
    expect(again.items[0]!.parsed).toMatchObject({
      amount: '30000',
      categoryId: member.foodId,
      walletId: member.cashId,
      confidence: 1,
    });

    // Saving a certain item as it is teaches nothing more.
    await member.save(again.id, [saved(again, 0)]).expect(201);
    await member.undo(first.id).expect(204);

    expect(await member.rules()).toHaveLength(1);
    expect(await member.examples()).toHaveLength(1);
  });

  it('keeps a wallet in a rule only when the user chose it (AC-2)', async () => {
    const member = await createMember();
    const momoId = await member.createWallet('MoMo');

    await teach(member, 'grab 52k', {
      categoryId: member.foodId,
      walletId: momoId,
    });
    expect(await member.rules()).toEqual([
      { pattern: 'grab', categoryId: member.foodId, walletId: momoId },
    ]);

    // A change of the category alone leaves the wallet of the rule as it is,
    // also when this item names another wallet.
    await teach(member, 'grab 20k tiền mặt', { categoryId: member.otherId });
    expect(await member.rules()).toEqual([
      { pattern: 'grab', categoryId: member.otherId, walletId: momoId },
    ]);

    // A change of the wallet alone replaces it.
    await teach(member, 'grab 30k', { walletId: member.cashId });
    expect(await member.rules()).toEqual([
      {
        pattern: 'grab',
        categoryId: member.otherId,
        walletId: member.cashId,
      },
    ]);
  });

  it('learns nothing when told not to, and no rule without words (AC-2)', async () => {
    const member = await createMember();

    await teach(member, 'phở 40k', { categoryId: member.foodId }, false);
    expect(await member.rules()).toEqual([]);
    expect(await member.examples()).toEqual([]);

    await teach(member, '35k', { categoryId: member.foodId });
    expect(await member.rules()).toEqual([]);
    expect(await member.examples()).toHaveLength(1);
  });

  it('keeps the saved title in a rule, replacing it each time (AC-4)', async () => {
    const member = await createMember();

    await teach(member, 'bun rieu 35k', {
      categoryId: member.foodId,
      title: 'Bún riêu',
    });
    expect(await member.titles()).toEqual([
      { pattern: 'bun rieu', title: 'Bún riêu' },
    ]);
    const again = await member.parse('bun rieu 30k');
    expect(again.provider).toBeNull();
    expect(again.items[0]!.parsed).toMatchObject({
      merchant: 'Bún riêu',
      categoryId: member.foodId,
      confidence: 1,
    });

    await teach(member, 'bun rieu 20k', {
      categoryId: member.otherId,
      title: null,
    });
    expect(await member.titles()).toEqual([
      { pattern: 'bun rieu', title: null },
    ]);
    const typed = await member.parse('bun rieu 10k');
    expect(typed.items[0]!.parsed).toMatchObject({
      merchant: 'bun rieu',
      confidence: 1,
    });
  });

  it('sets the title of an existing rule when only the title changes (AC-5)', async () => {
    const member = await createMember();
    await teach(member, 'bun rieu 35k', { categoryId: member.foodId });
    expect(await member.titles()).toEqual([
      { pattern: 'bun rieu', title: 'bun rieu' },
    ]);
    // The state of a rule from before titles were kept.
    await db
      .update(merchantRules)
      .set({ title: null })
      .where(eq(merchantRules.workspaceId, member.workspaceId));

    const parse = await member.parse('bun rieu 30k');
    expect(parse.items[0]!.parsed.confidence).toBe(1);
    await member
      .save(parse.id, [saved(parse, 0, { title: 'Bún riêu' })])
      .expect(201);

    expect(await member.titles()).toEqual([
      { pattern: 'bun rieu', title: 'Bún riêu' },
    ]);
    expect(await member.rules()).toEqual([
      { pattern: 'bun rieu', categoryId: member.foodId, walletId: null },
    ]);
    // No correction: no example, and the parse was right the first time.
    expect(await member.examples()).toHaveLength(1);
    expect((await member.record(parse.id)).correctFirstTry).toBe(true);
    const next = await member.parse('bun rieu 25k');
    expect(next.items[0]!.parsed.merchant).toBe('Bún riêu');
  });

  it('learns no title when told not to, or for words without a rule (AC-5)', async () => {
    const member = await createMember();
    await teach(member, 'bun rieu 35k', {
      categoryId: member.foodId,
      title: 'Bún riêu',
    });

    await teach(member, 'bun rieu 30k', { title: 'Bún bò' }, false);
    expect(await member.titles()).toEqual([
      { pattern: 'bun rieu', title: 'Bún riêu' },
    ]);

    // Words without a rule get one, with the saved title, from a changed category.
    const parse = await member.parse('bun bo 30k');
    await member
      .save(parse.id, [
        saved(parse, 0, { categoryId: member.foodId, title: 'Bún bò' }),
      ])
      .expect(201);
    expect(await member.titles()).toEqual([
      { pattern: 'bun bo', title: 'Bún bò' },
      { pattern: 'bun rieu', title: 'Bún riêu' },
    ]);
  });

  it('gives one rule to two items with the same words, the later winning (AC-2)', async () => {
    const member = await createMember();
    const parse = await member.parse('trà 10k, bánh 5k, trà 20k');

    await member
      .save(parse.id, [
        saved(parse, 0, { categoryId: member.foodId }),
        saved(parse, 1, { categoryId: member.foodId }),
        saved(parse, 2, { categoryId: member.otherId }),
      ])
      .expect(201);

    expect(await member.rules()).toEqual([
      { pattern: 'bánh', categoryId: member.foodId, walletId: null },
      { pattern: 'trà', categoryId: member.otherId, walletId: null },
    ]);
    expect(await member.examples()).toHaveLength(3);
  });

  it('learns words that are too long to be a title (AC-2)', async () => {
    const member = await createMember();
    const text = `${'thanh toán '.repeat(11)}35k`;

    const first = await teach(member, text, { categoryId: member.foodId });

    expect(first.items[0]!.parsed.merchant).toBeNull();
    const again = await member.parse(text);
    expect(again.items[0]!.parsed).toMatchObject({
      merchant: null,
      categoryId: member.foodId,
      confidence: 1,
    });
    // The words are kept for learning only, and are not part of a response.
    expect(Object.keys(again.items[0]!).sort()).toEqual(['parsed', 'text']);
  });

  it('creates nothing when one item is invalid (AC-3)', async () => {
    const member = await createMember();
    const parse = await member.parse('cf 35k, grab 52k');
    const first = saved(parse, 0, { categoryId: member.foodId });
    const second = saved(parse, 1, { categoryId: member.foodId });

    const attempts: [unknown[], string][] = [
      // The reference checks run after the first item has been inserted.
      [
        [first, { ...second, categoryId: member.incomeId }],
        'items.1.categoryId',
      ],
      [[first, { ...second, categoryId: randomUUID() }], 'items.1.categoryId'],
      [[first, { ...second, walletId: randomUUID() }], 'items.1.walletId'],
      [[first, { ...second, amount: '0' }], 'items.1.amount'],
      [[first, { ...second, index: 2 }], 'items.1.index'],
      [[first, { ...second, option: 0 }], 'items.1.option'],
      [[first, { ...second, index: 0 }], 'items.1.index'],
      [[], 'items'],
    ];
    for (const [items, path] of attempts) {
      const res = await member.save(parse.id, items).expect(400);
      const error = errorOf(res.body);
      expect(error.code).toBe('VALIDATION_FAILED');
      expect(error.paths).toContain(path);
    }

    expect(await member.listTransactions()).toEqual([]);
    expect(await member.rules()).toEqual([]);
    expect(await member.examples()).toEqual([]);
    expect(await member.record(parse.id)).toMatchObject({
      status: 'parsed',
      savedItems: null,
    });
  });

  it('creates each transaction once, however often it is submitted (AC-3)', async () => {
    const member = await createMember();
    const parse = await member.parse('cf 35k, grab 52k');
    const items = [
      saved(parse, 0, { categoryId: member.foodId, title: '   ' }),
      saved(parse, 1, { categoryId: member.foodId }),
    ];

    const together = await Promise.all([
      member.save(parse.id, items),
      member.save(parse.id, items),
    ]);
    expect(together.map((res) => res.status).sort()).toEqual([201, 409]);
    const later = await member.save(parse.id, items).expect(409);
    expect(errorOf(later.body).code).toBe('CONFLICT');

    const listed = await member.listTransactions();
    expect(listed.map((tx) => [tx.amount, tx.title]).sort()).toEqual([
      ['35000', null],
      ['52000', 'grab'],
    ]);
  });

  it('drops an item that is left out (AC-3)', async () => {
    const member = await createMember();
    const parse = await member.parse('cf 35k, grab 52k');
    const second = saved(parse, 1, { categoryId: member.foodId });

    await member.save(parse.id, [second]).expect(201);

    expect(await member.listTransactions()).toMatchObject([
      { amount: '52000' },
    ]);
    expect(await member.rules()).toMatchObject([{ pattern: 'grab' }]);
    expect(await member.examples()).toMatchObject([{ itemText: 'grab 52k' }]);
    // The one that was left out cannot be added later.
    await member
      .save(parse.id, [saved(parse, 0, { categoryId: member.foodId })])
      .expect(409);
  });

  it('removes every transaction of a parse on undo, once (AC-4)', async () => {
    const member = await createMember();
    const parse = await member.parse('cf 35k, grab 52k');
    const items = [
      saved(parse, 0, { categoryId: member.foodId }),
      saved(parse, 1, { categoryId: member.foodId }),
    ];
    // Before a save, there is nothing to undo, and the save still works.
    await member.undo(parse.id).expect(204);
    await member.save(parse.id, items).expect(201);
    const kept = await teach(member, 'phở 40k', { categoryId: member.foodId });
    expect(await member.balances()).toEqual(['-127000']);

    await member.undo(parse.id).expect(204);

    expect(await member.listTransactions()).toMatchObject([
      { amount: '40000' },
    ]);
    expect(await member.balances()).toEqual(['-40000']);
    const stored = () =>
      db
        .select()
        .from(transactions)
        .where(eq(transactions.workspaceId, member.workspaceId))
        .orderBy(asc(transactions.id));
    const afterUndo = await stored();

    await member.undo(parse.id).expect(204);

    expect(await stored()).toEqual(afterUndo);
    await member.save(parse.id, items).expect(409);
    expect(await member.record(parse.id)).toMatchObject({ status: 'undone' });
    expect(await member.record(kept.id)).toMatchObject({ status: 'saved' });
  });

  it('lets no transaction of an undone parse come back (AC-4)', async () => {
    const member = await createMember();
    const parse = await member.parse('cf 35k, grab 52k, phở 40k');
    const res = await member
      .save(
        parse.id,
        [0, 1, 2].map((index) =>
          saved(parse, index, { categoryId: member.foodId }),
        ),
      )
      .expect(201);
    const ids = (res.body.transactions as TransactionWire[]).map(
      ({ id }) => id,
    );
    const [first, second] = ids as [string, string, string];
    const one = (id: string) => `${member.base}/transactions/${id}`;

    // While the parse stays saved, one deleted on its own can be restored.
    await member.agent.delete(one(first)).expect(204);
    await member.agent.post(`${one(first)}/undo`).expect(200);
    await member.agent.delete(one(first)).expect(204);
    await member.agent.delete(one(second)).expect(204);

    // A restore that runs beside the undo of the parse does not survive it.
    await Promise.all([
      member.undo(parse.id).expect(204),
      member.agent.post(`${one(second)}/undo`),
    ]);
    expect(await member.listTransactions()).toEqual([]);

    for (const id of ids) {
      const refused = await member.agent.post(`${one(id)}/undo`).expect(409);
      expect(errorOf(refused.body).code).toBe('CONFLICT');
    }
    expect(await member.listTransactions()).toEqual([]);
    expect(await member.balances()).toEqual(['0']);
  });

  it('answers 404 for a parse that does not exist', async () => {
    const member = await createMember();
    const parse = await member.parse('cf 35k');
    const items = [saved(parse, 0, { categoryId: member.foodId })];

    for (const parseId of [randomUUID(), 'not-an-id']) {
      for (const res of [
        await member.save(parseId, items),
        await member.undo(parseId),
      ]) {
        expect(res.status).toBe(404);
        expect(errorOf(res.body).code).toBe('NOT_FOUND');
      }
    }
  });

  it('refuses text over the limits (AC-7)', async () => {
    const member = await createMember();

    for (const text of [
      'a'.repeat(501),
      Array(21).fill('cf 1k').join(', '),
      '',
      ' , ',
    ]) {
      const res = await member.requestParse(text).expect(400);
      expect(errorOf(res.body)).toMatchObject({
        code: 'VALIDATION_FAILED',
        paths: expect.arrayContaining(['text']),
      });
    }
    await member.requestParse(Array(20).fill('cf 1k').join(', ')).expect(201);
  });

  it('limits one user to 30 parse requests a minute (AC-7)', async () => {
    const member = await createMember();
    const other = await createMember();
    const parse = await member.parse('cf 35k');

    // The first was above. Invalid requests count too.
    for (let sent = 2; sent <= 30; sent += 1) {
      await member
        .requestParse(sent > 27 ? '' : 'cf 35k')
        .expect(sent > 27 ? 400 : 201);
    }
    const res = await member.requestParse('cf 35k').expect(429);

    expect(errorOf(res.body).code).toBe('RATE_LIMITED');
    await other.requestParse('cf 35k').expect(201);
    // Saving and undoing are not limited.
    await member
      .save(parse.id, [saved(parse, 0, { categoryId: member.foodId })])
      .expect(201);
    await member.undo(parse.id).expect(204);
  });

  it('records each parse and where a transaction came from (AC-8)', async () => {
    const member = await createMember();
    const parse = await member.parse('  cf 35k, grab 52k  ');

    expect(await member.record(parse.id)).toMatchObject({
      workspaceId: member.workspaceId,
      createdBy: member.userId,
      inputText: 'cf 35k, grab 52k',
      status: 'parsed',
      latencyMs: expect.any(Number),
      result: parse.items,
      savedItems: null,
      correctFirstTry: null,
    });

    const items = [
      saved(parse, 0, { categoryId: member.foodId }),
      saved(parse, 1, { categoryId: member.foodId }),
    ];
    const res = await member.save(parse.id, items).expect(201);

    expect(await member.record(parse.id)).toMatchObject({
      status: 'saved',
      savedItems: items,
      correctFirstTry: false,
    });
    const created = res.body.transactions as TransactionWire[];
    for (const transaction of created) {
      // The response of a transaction says where it came from, and no more.
      expect(transactionSchema.strict().parse(transaction).source).toBe(
        'quick_add',
      );
    }
    const manual = await member.agent
      .post(`${member.base}/transactions`)
      .send({
        kind: 'expense',
        amount: '1000',
        walletId: member.cashId,
        categoryId: member.foodId,
        occurredAt: new Date().toISOString(),
      })
      .expect(201);
    expect(manual.body.source).toBe('manual');
    const expected = new Map([
      ...created.map(({ id }) => [id, 'quick_add'] as const),
      [manual.body.id as string, 'manual'] as const,
    ]);
    const listed = await member.listTransactions();
    expect(new Map(listed.map((tx) => [tx.id, tx.source]))).toEqual(expected);
    const one = await member.agent
      .get(`${member.base}/transactions/${created[0]!.id}`)
      .expect(200);
    expect(one.body.source).toBe('quick_add');
    const overview = await member.agent
      .get(`${member.base}/overview`)
      .expect(200);
    expect(
      new Map(
        (overview.body.todayTransactions as TransactionWire[]).map((tx) => [
          tx.id,
          tx.source,
        ]),
      ),
    ).toEqual(expected);
    const sources = await db
      .select({
        id: transactions.id,
        source: transactions.source,
        aiParseId: transactions.aiParseId,
      })
      .from(transactions)
      .where(eq(transactions.workspaceId, member.workspaceId));
    expect(new Set(sources)).toEqual(
      new Set([
        ...created.map(({ id }) => ({
          id,
          source: 'quick_add',
          aiParseId: parse.id,
        })),
        { id: manual.body.id, source: 'manual', aiParseId: null },
      ]),
    );

    // A manual edit does not change where the transaction came from.
    await member.agent
      .put(`${member.base}/transactions/${created[0]!.id}`)
      .send({
        kind: 'expense',
        amount: '36000',
        walletId: member.cashId,
        categoryId: member.foodId,
        occurredAt: created[0]!.occurredAt,
      })
      .expect(200);
    const [edited] = await db
      .select({
        source: transactions.source,
        aiParseId: transactions.aiParseId,
      })
      .from(transactions)
      .where(eq(transactions.id, created[0]!.id));
    expect(edited).toEqual({ source: 'quick_add', aiParseId: parse.id });
  });

  it('keeps the split the user saved and says if it was right first time (AC-8)', async () => {
    const member = await createMember();
    await teach(member, 'lẩu 100k', { categoryId: member.foodId });
    const split = { totalAmount: '420000', peopleCount: 4 };

    const cases: [Record<string, unknown>, boolean][] = [
      [{}, true],
      [{ title: 'Lẩu nấm' }, true],
      [{ amount: '100000' }, false],
    ];
    for (const [changes, correct] of cases) {
      const parse = await member.parse('lẩu 420k chia 4');
      const res = await member
        .save(parse.id, [saved(parse, 0, changes, 0)])
        .expect(201);

      const amount = (changes['amount'] as string | undefined) ?? '105000';
      expect(res.body.transactions).toMatchObject([
        { amount, split: { ...split, myShare: amount } },
      ]);
      expect(await member.record(parse.id)).toMatchObject({
        correctFirstTry: correct,
      });
    }
  });

  it('stores a chosen date at the current time in the workspace timezone (AC-8)', async () => {
    const member = await createMember();
    const parse = await member.parse('cf 35k');
    const today = parse.items[0]!.parsed.occurredAt;
    const minuteNow = () =>
      new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Asia/Ho_Chi_Minh',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
      }).format(new Date());

    const before = minuteNow();
    await member
      .save(parse.id, [
        saved(parse, 0, {
          categoryId: member.foodId,
          occurredAt: '2026-01-31',
        }),
      ])
      .expect(201);
    const after = minuteNow();

    const [listed] = await member.listTransactions();
    expect(listed!.day).toBe('2026-01-31');
    expect(today).not.toBe('2026-01-31');
    const stored = new Date(listed!.occurredAt);
    expect(stored.getUTCSeconds()).toBe(0);
    // Vietnam is 7 hours ahead of UTC all year.
    const local = new Date(stored.getTime() + 7 * 3_600_000)
      .toISOString()
      .slice(11, 16);
    expect([before, after]).toContain(local);
  });
});
