import { randomUUID } from 'node:crypto';
import { apiErrorSchema, workspaceSummarySchema } from '@fintrack/shared';
import { RequestMethod, type INestApplication } from '@nestjs/common';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants.js';
import { ModulesContainer } from '@nestjs/core';
import { and, eq } from 'drizzle-orm';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../../src/app.module.js';
import { createApp } from '../../src/bootstrap.js';
import { categories } from '../../src/category/category.schema.js';
import { DB } from '../../src/database/tokens.js';
import type { Db } from '../../src/database/types.js';
import { wallets } from '../../src/wallet/wallet.schema.js';
import {
  workspaceMembers,
  workspaces,
} from '../../src/workspace/workspace.schema.js';
import { createIpAllocator, signUpAndSignIn } from './support/auth-session.js';

type Agent = ReturnType<typeof request.agent>;
type HttpMethod = 'get' | 'post' | 'put' | 'patch' | 'delete';

const METHOD_NAMES: Partial<Record<RequestMethod, HttpMethod>> = {
  [RequestMethod.GET]: 'get',
  [RequestMethod.POST]: 'post',
  [RequestMethod.PUT]: 'put',
  [RequestMethod.PATCH]: 'patch',
  [RequestMethod.DELETE]: 'delete',
};

function joinPath(...parts: string[]): string {
  return `/${parts
    .map((part) => part.replace(/^\/+|\/+$/g, ''))
    .filter((part) => part.length > 0)
    .join('/')}`;
}

function asList(value: unknown): string[] {
  if (value === undefined) return ['/'];
  return Array.isArray(value) ? (value as string[]) : [value as string];
}

/** Every route Nest registered whose path names a workspace. */
function workspaceRoutes(app: INestApplication) {
  const routes: { method: HttpMethod; path: string; label: string }[] = [];
  for (const moduleRef of app.get(ModulesContainer).values()) {
    for (const wrapper of moduleRef.controllers.values()) {
      const controller = wrapper.metatype as (new () => object) | null;
      if (!controller) continue;
      const bases = asList(Reflect.getMetadata(PATH_METADATA, controller));
      const proto = controller.prototype as Record<string, unknown>;
      for (const key of Object.getOwnPropertyNames(proto)) {
        const handler = proto[key];
        if (key === 'constructor' || typeof handler !== 'function') continue;
        const method = Reflect.getMetadata(METHOD_METADATA, handler) as
          RequestMethod | undefined;
        const paths = Reflect.getMetadata(PATH_METADATA, handler) as unknown;
        if (method === undefined || paths === undefined) continue;
        const name = METHOD_NAMES[method];
        if (!name) {
          throw new Error(`Unhandled method ${method} on ${controller.name}`);
        }
        for (const base of bases) {
          for (const sub of asList(paths)) {
            const path = joinPath('api', base, sub);
            if (!path.includes(':workspaceId')) continue;
            routes.push({
              method: name,
              path,
              label: `${controller.name}.${key}`,
            });
          }
        }
      }
    }
  }
  return routes;
}

describe('Workspace create and isolation', () => {
  let app: INestApplication;
  let db: Db;
  const uniqueIp = createIpAllocator('198.19.7', 10);

  const createSignedInUser = (name: string) =>
    signUpAndSignIn({ app, db, name, ip: uniqueIp() });

  const ownedCount = async (userId: string) =>
    (
      await db
        .select()
        .from(workspaceMembers)
        .where(
          and(
            eq(workspaceMembers.userId, userId),
            eq(workspaceMembers.role, 'owner'),
          ),
        )
    ).length;

  const create = (agent: Agent, body: unknown) =>
    agent.post('/api/workspaces').send(body as object);

  beforeAll(async () => {
    app = await createApp(AppModule, { logger: false });
    await app.init();
    db = app.get<Db>(DB);
  });

  afterAll(async () => {
    await app.close();
  });

  it('creates a workspace like the personal one and lists it after it (AC-1)', async () => {
    const { user, agent } = await createSignedInUser('Tạo');

    const response = await create(agent, { name: '  Gia đình ' });
    expect(response.status).toBe(201);
    const created = workspaceSummarySchema.strict().parse(response.body);
    expect(created).toMatchObject({
      name: 'Gia đình',
      role: 'owner',
      personal: false,
      currency: 'VND',
      timezone: 'Asia/Ho_Chi_Minh',
      monthStartDay: 1,
    });

    const [row] = await db
      .select()
      .from(workspaces)
      .where(eq(workspaces.id, created.id));
    expect(row?.personalUserId).toBeNull();

    const members = await db
      .select()
      .from(workspaceMembers)
      .where(eq(workspaceMembers.workspaceId, created.id));
    expect(members).toHaveLength(1);
    expect(members[0]).toMatchObject({ userId: user.id, role: 'owner' });

    const createdWallets = await db
      .select()
      .from(wallets)
      .where(eq(wallets.workspaceId, created.id));
    expect(createdWallets).toHaveLength(1);
    expect(createdWallets[0]).toMatchObject({ name: 'Tiền mặt', type: 'cash' });
    expect(
      await db
        .select()
        .from(categories)
        .where(eq(categories.workspaceId, created.id)),
    ).toHaveLength(12);

    const list = await agent.get('/api/workspaces').expect(200);
    const summaries = (list.body.workspaces as unknown[]).map((item) =>
      workspaceSummarySchema.strict().parse(item),
    );
    expect(summaries.map((item) => [item.name, item.personal])).toEqual([
      ['Cá nhân', true],
      ['Gia đình', false],
    ]);

    const one = await agent.get(`/api/workspaces/${created.id}`).expect(200);
    expect(one.body).toEqual(created);
  });

  it('refuses a sixth owned workspace with 409 CONFLICT (AC-2)', async () => {
    const { user, agent } = await createSignedInUser('Năm');
    for (const name of ['Hai', 'Ba', 'Bốn', 'Năm']) {
      await create(agent, { name }).expect(201);
    }
    expect(await ownedCount(user.id)).toBe(5);

    const refused = await create(agent, { name: 'Sáu' });
    expect(refused.status).toBe(409);
    expect(apiErrorSchema.strict().parse(refused.body).code).toBe('CONFLICT');

    expect(await ownedCount(user.id)).toBe(5);
    const names = (
      await db
        .select({ name: workspaces.name })
        .from(workspaceMembers)
        .innerJoin(workspaces, eq(workspaceMembers.workspaceId, workspaces.id))
        .where(eq(workspaceMembers.userId, user.id))
    ).map((row) => row.name);
    expect(names).not.toContain('Sáu');
  });

  it('lets parallel creates from four owned reach five and no more (AC-2)', async () => {
    const { user, agent } = await createSignedInUser('Song song');
    for (const name of ['Hai', 'Ba', 'Bốn']) {
      await create(agent, { name }).expect(201);
    }
    const results = await Promise.all(
      ['X', 'Y', 'Z'].map((name) => create(agent, { name })),
    );
    expect(results.map((result) => result.status).sort()).toEqual([
      201, 409, 409,
    ]);

    expect(await ownedCount(user.id)).toBe(5);
    const names = (
      await db
        .select({ name: workspaces.name })
        .from(workspaceMembers)
        .innerJoin(workspaces, eq(workspaceMembers.workspaceId, workspaces.id))
        .where(eq(workspaceMembers.userId, user.id))
    ).map((row) => row.name);
    expect(names.filter((name) => ['X', 'Y', 'Z'].includes(name))).toHaveLength(
      1,
    );
  });

  it.each<[string, unknown, string]>([
    ['a missing name', {}, 'name'],
    ['a blank name', { name: '   ' }, 'name'],
    ['a name of 101 characters', { name: 'a'.repeat(101) }, 'name'],
    ['another field', { name: 'Nhà', currency: 'USD' }, ''],
  ])(
    'refuses %s with 400 VALIDATION_FAILED and creates nothing (AC-3)',
    async (_label, body, field) => {
      const { user, agent } = await createSignedInUser('Tên');
      const response = await create(agent, body);

      expect(response.status).toBe(400);
      const error = apiErrorSchema.strict().parse(response.body);
      expect(error.code).toBe('VALIDATION_FAILED');
      if (field) {
        expect(JSON.stringify(error.details ?? [])).toContain(field);
      }
      expect(await ownedCount(user.id)).toBe(1);
    },
  );

  it('accepts a name of exactly 100 characters (AC-3)', async () => {
    const { agent } = await createSignedInUser('Dài');
    const name = 'a'.repeat(100);
    const response = await create(agent, { name }).expect(201);
    expect(response.body.name).toBe(name);
  });

  it('refuses a non-member on every workspace route and the anonymous create (AC-4)', async () => {
    const owner = await createSignedInUser('Chủ');
    const stranger = await createSignedInUser('Lạ');
    const created = await create(owner.agent, { name: 'Riêng' }).expect(201);
    const workspaceId = created.body.id as string;

    const routes = workspaceRoutes(app);
    const controllers = new Set(
      routes.map((route) => route.label.split('.')[0]),
    );
    // Thirteen controllers hold workspace routes; fewer means the sweep broke.
    expect(controllers.size).toBeGreaterThanOrEqual(13);

    const countRows = async () => ({
      wallets: (
        await db
          .select({ id: wallets.id })
          .from(wallets)
          .where(eq(wallets.workspaceId, workspaceId))
      ).length,
      categories: (
        await db
          .select({ id: categories.id })
          .from(categories)
          .where(eq(categories.workspaceId, workspaceId))
      ).length,
      members: (
        await db
          .select({ id: workspaceMembers.userId })
          .from(workspaceMembers)
          .where(eq(workspaceMembers.workspaceId, workspaceId))
      ).length,
    });
    const before = await countRows();

    for (const route of routes) {
      const path = route.path
        .replace(':workspaceId', workspaceId)
        .replace(/:[A-Za-z]+/g, () => randomUUID());
      const response = await stranger.agent[route.method](path).send({});
      expect({
        route: `${route.method.toUpperCase()} ${route.path}`,
        status: response.status,
      }).toEqual({
        route: `${route.method.toUpperCase()} ${route.path}`,
        status: 403,
      });
      expect(apiErrorSchema.strict().parse(response.body).code).toBe(
        'FORBIDDEN',
      );
    }
    expect(await countRows()).toEqual(before);

    const strangerList = await stranger.agent
      .get('/api/workspaces')
      .expect(200);
    expect(
      (strangerList.body.workspaces as { id: string }[]).map((item) => item.id),
    ).not.toContain(workspaceId);

    await owner.agent.get(`/api/workspaces/${workspaceId}`).expect(200);
    await owner.agent.get(`/api/workspaces/${workspaceId}/wallets`).expect(200);

    const anonymous = await request(app.getHttpServer())
      .post('/api/workspaces')
      .send({ name: 'Ẩn danh' });
    expect(anonymous.status).toBe(401);
    expect(apiErrorSchema.strict().parse(anonymous.body).code).toBe(
      'UNAUTHORIZED',
    );
  });
});
