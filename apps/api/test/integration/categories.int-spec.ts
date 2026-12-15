import { randomUUID } from 'node:crypto';
import {
  apiErrorSchema,
  budgetViewSchema,
  categorySchema,
  type Category,
} from '@fintrack/shared';
import type { INestApplication } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../../src/app.module.js';
import { createApp } from '../../src/bootstrap.js';
import { categories } from '../../src/category/category.schema.js';
import { DB } from '../../src/database/tokens.js';
import type { Db } from '../../src/database/types.js';
import { createIpAllocator, signUpAndSignIn } from './support/auth-session.js';

const INPUT = {
  name: 'Thú cưng',
  kind: 'expense',
  icon: 'gift',
  colorToken: 'peach',
};

describe('Custom categories integration', () => {
  let app: INestApplication;
  let db: Db;
  const uniqueIp = createIpAllocator('203.0.113', 200);

  beforeAll(async () => {
    app = await createApp(AppModule, { logger: false });
    await app.init();
    db = app.get<Db>(DB);
  });

  afterAll(async () => {
    await app.close();
  });

  async function setupMember(name: string, language?: 'vi' | 'en') {
    const { agent } = await signUpAndSignIn({
      app,
      db,
      name,
      ip: uniqueIp(),
      language,
    });
    const workspaces = await agent.get('/api/workspaces').expect(200);
    const workspaceId = workspaces.body.workspaces[0].id as string;
    const base = `/api/workspaces/${workspaceId}`;
    const list = async (): Promise<Category[]> => {
      const response = await agent.get(`${base}/categories`).expect(200);
      return (response.body.categories as unknown[]).map((item) =>
        categorySchema.parse(item),
      );
    };
    const create = (body: object) =>
      agent.post(`${base}/categories`).send(body);
    return { agent, workspaceId, base, list, create };
  }

  const stored = (workspaceId: string) =>
    db
      .select({ name: categories.name })
      .from(categories)
      .where(eq(categories.workspaceId, workspaceId));

  it('creates a top-level category and lists it (AC-1)', async () => {
    const m = await setupMember('An');
    const response = await m
      .create({ ...INPUT, name: `  ${'Ăn vặt'.normalize('NFD')}  ` })
      .expect(201);
    const created = categorySchema.parse(response.body);
    expect(created).toMatchObject({
      parentId: null,
      name: 'Ăn vặt'.normalize('NFC'),
      kind: 'expense',
      icon: 'gift',
      colorToken: 'peach',
    });
    expect(await m.list()).toContainEqual(created);
  });

  it('refuses a name that its kind already has, ignoring case (AC-2)', async () => {
    const m = await setupMember('Bình');
    // "Cà phê" is a default child category.
    for (const name of ['CÀ PHÊ', 'cà phê'.normalize('NFD')]) {
      const response = await m.create({ ...INPUT, name }).expect(409);
      expect(apiErrorSchema.parse(response.body).code).toBe('CONFLICT');
    }
    await m.create({ ...INPUT, name: 'Cà phê', kind: 'income' }).expect(201);

    await m.create(INPUT).expect(201);
    const other = await setupMember('Chi');
    await other.create(INPUT).expect(201);
  });

  it('refuses either language name of a default of the same kind (ADR-097)', async () => {
    const vietnamese = await setupMember('Em');
    for (const name of ['Salary', 'salary', 'SALARY ']) {
      const response = await vietnamese
        .create({ ...INPUT, name, kind: 'income' })
        .expect(409);
      expect(apiErrorSchema.parse(response.body).code).toBe('CONFLICT');
    }
    await vietnamese.create({ ...INPUT, name: 'Food and drink' }).expect(409);
    await vietnamese.create({ ...INPUT, name: 'Coffee' }).expect(409);
    // The other kind has no such default, so the name is free there.
    await vietnamese
      .create({ ...INPUT, name: 'Food and drink', kind: 'income' })
      .expect(201);

    const english = await setupMember('Fan', 'en');
    await english.create({ ...INPUT, name: 'Ăn uống' }).expect(409);
    await english
      .create({ ...INPUT, name: 'LƯƠNG', kind: 'income' })
      .expect(409);
    await english
      .create({ ...INPUT, name: 'Ăn uống', kind: 'income' })
      .expect(201);
  });

  it('keys the defaults of a new workspace and no category a user makes (ADR-097)', async () => {
    const m = await setupMember('Gấm', 'en');
    const own = categorySchema.parse((await m.create(INPUT).expect(201)).body);
    const rows = await db
      .select({
        id: categories.id,
        name: categories.name,
        defaultKey: categories.defaultKey,
      })
      .from(categories)
      .where(eq(categories.workspaceId, m.workspaceId));

    expect(rows.filter((row) => row.defaultKey !== null)).toHaveLength(12);
    expect(new Set(rows.map((row) => row.defaultKey)).size).toBe(13);
    expect(rows.find((row) => row.id === own.id)!.defaultKey).toBeNull();
    expect(await m.list()).toHaveLength(13);
  });

  it('stores one of two creates that run at once (AC-2)', async () => {
    const m = await setupMember('Dung');
    const name = `Cùng lúc ${randomUUID().slice(0, 8)}`;
    const responses = await Promise.all([
      m.create({ ...INPUT, name }),
      m.create({ ...INPUT, name: name.toUpperCase() }),
    ]);
    expect(responses.map((response) => response.status).sort()).toEqual([
      201, 409,
    ]);
    const rows = await db
      .select({ id: categories.id })
      .from(categories)
      .where(
        and(
          eq(categories.workspaceId, m.workspaceId),
          eq(categories.kind, 'expense'),
        ),
      );
    expect(rows).toHaveLength(
      (await m.list()).filter((item) => item.kind === 'expense').length,
    );
    expect(
      (await stored(m.workspaceId)).filter(
        (row) => row.name.toLowerCase() === name.toLowerCase(),
      ),
    ).toHaveLength(1);
  });

  it('refuses a bad body and stores nothing (AC-3)', async () => {
    const m = await setupMember('Giang');
    const before = await stored(m.workspaceId);
    for (const override of [
      { icon: 'tag' },
      { colorToken: 'red' },
      { name: '   ' },
      { name: 'a'.repeat(101) },
      { parentId: randomUUID() },
    ]) {
      const response = await m.create({ ...INPUT, ...override }).expect(400);
      expect(apiErrorSchema.parse(response.body).code).toBe(
        'VALIDATION_FAILED',
      );
    }
    expect(await stored(m.workspaceId)).toHaveLength(before.length);
  });

  it('refuses a user who is not a member (AC-3)', async () => {
    const m = await setupMember('Hà');
    const stranger = await setupMember('Khoa');
    const before = await stored(m.workspaceId);

    await stranger.agent.post(`${m.base}/categories`).send(INPUT).expect(403);
    await request(app.getHttpServer())
      .post(`${m.base}/categories`)
      .send(INPUT)
      .expect(401);
    expect(await stored(m.workspaceId)).toHaveLength(before.length);
  });

  it('shows spending in a new category as an unmapped budget line (AC-3)', async () => {
    const m = await setupMember('Lan');
    const created = categorySchema.parse(
      (await m.create(INPUT).expect(201)).body,
    );
    const wallets = await m.agent.get(`${m.base}/wallets`).expect(200);
    await m.agent
      .post(`${m.base}/budget`)
      .send({ method: 'jars', income: '10000000', startDay: 1 })
      .expect(201);
    await m.agent
      .post(`${m.base}/transactions`)
      .send({
        kind: 'expense',
        amount: '100000',
        walletId: wallets.body.wallets[0].id,
        categoryId: created.id,
        occurredAt: new Date().toISOString(),
      })
      .expect(201);

    const view = budgetViewSchema.parse(
      (await m.agent.get(`${m.base}/budget`).expect(200)).body,
    );
    expect(view.unmapped).toEqual([
      { categoryId: created.id, name: INPUT.name, spent: 100_000n },
    ]);
  });
});
