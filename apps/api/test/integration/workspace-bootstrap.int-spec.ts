import { randomUUID } from 'node:crypto';
import { apiErrorSchema } from '@fintrack/shared';
import type { INestApplication } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import request from 'supertest';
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
import { categories } from '../../src/category/category.schema.js';
import { DB } from '../../src/database/tokens.js';
import type { Db } from '../../src/database/types.js';
import { BrevoEmailSender } from '../../src/notification/brevo-email-sender.js';
import { wallets } from '../../src/wallet/wallet.schema.js';
import {
  workspaceMembers,
  workspaces,
} from '../../src/workspace/workspace.schema.js';
import { WorkspaceService } from '../../src/workspace/workspace.service.js';

function extractVerificationPath(text: string): string {
  const match = text.match(/https?:\/\/[^\s]+\/api\/auth\/verify-email[^\s]*/);
  if (!match) {
    throw new Error('Verification link not found in email text');
  }
  const url = new URL(match[0]);
  return `${url.pathname}${url.search}`;
}

describe('Workspace bootstrap and guard integration', () => {
  let app: INestApplication;
  let db: Db;
  let workspaceService: WorkspaceService;
  let nextIpOctet = 100;

  const uniqueIp = () => {
    nextIpOctet += 1;
    return `198.51.100.${nextIpOctet}`;
  };

  async function signUpAndSignIn(name: string) {
    const sendSpy = vi
      .spyOn(BrevoEmailSender.prototype, 'send')
      .mockResolvedValue(undefined);
    sendSpy.mockClear();
    const ip = uniqueIp();
    const email = `ws-${randomUUID()}@example.test`;
    const password = 'Password123!';

    const signUp = await request(app.getHttpServer())
      .post('/api/auth/sign-up/email')
      .set('x-forwarded-for', ip)
      .send({ name, email, password });
    expect(signUp.status).toBe(200);

    const sent = sendSpy.mock.calls.at(-1)?.[0];
    if (!sent) {
      throw new Error('Expected verification email to be sent');
    }
    const verifyPath = extractVerificationPath(sent.text);
    const verified = await request(app.getHttpServer())
      .get(verifyPath)
      .set('x-forwarded-for', ip);
    expect([200, 302]).toContain(verified.status);

    const agent = request.agent(app.getHttpServer());
    await agent
      .post('/api/auth/sign-in/email')
      .set('x-forwarded-for', ip)
      .send({ email, password })
      .expect(200);

    const [user] = await db.select().from(users).where(eq(users.email, email));
    return { user: user!, agent };
  }

  beforeAll(async () => {
    app = await createApp(AppModule, { logger: false });
    await app.init();
    db = app.get<Db>(DB);
    workspaceService = app.get(WorkspaceService);
  });

  afterAll(async () => {
    await app.close();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('bootstraps personal workspace, owner membership, Tiền mặt wallet, and 12 default categories on sign-up', async () => {
    const { user } = await signUpAndSignIn('An');

    const userWorkspaces = await db
      .select()
      .from(workspaces)
      .where(eq(workspaces.personalUserId, user.id));
    expect(userWorkspaces).toHaveLength(1);
    const workspace = userWorkspaces[0]!;
    expect(workspace.name).toBe('Cá nhân');

    const members = await db
      .select()
      .from(workspaceMembers)
      .where(eq(workspaceMembers.workspaceId, workspace.id));
    expect(members).toHaveLength(1);
    expect(members[0]).toMatchObject({ userId: user.id, role: 'owner' });

    const userWallets = await db
      .select()
      .from(wallets)
      .where(eq(wallets.workspaceId, workspace.id));
    expect(userWallets).toHaveLength(1);
    expect(userWallets[0]).toMatchObject({
      name: 'Tiền mặt',
      type: 'cash',
      openingBalance: 0n,
      creditLimit: null,
    });

    const userCategories = await db
      .select()
      .from(categories)
      .where(eq(categories.workspaceId, workspace.id));
    expect(userCategories).toHaveLength(12);
    const food = userCategories.find((c) => c.name === 'Ăn uống');
    const coffee = userCategories.find((c) => c.name === 'Cà phê');
    expect(food).toBeDefined();
    expect(coffee?.parentId).toBe(food?.id);
  });

  it('is idempotent under repeat and concurrent ensurePersonalWorkspace calls', async () => {
    const [insertedUser] = await db
      .insert(users)
      .values({
        name: 'Concurrent User',
        email: `concurrent-${randomUUID()}@example.test`,
        emailVerified: true,
      })
      .returning();
    const userId = insertedUser!.id;

    const results = await Promise.all([
      workspaceService.ensurePersonalWorkspace(userId),
      workspaceService.ensurePersonalWorkspace(userId),
      workspaceService.ensurePersonalWorkspace(userId),
    ]);
    const repeat = await workspaceService.ensurePersonalWorkspace(userId);

    expect(new Set([...results, repeat]).size).toBe(1);
    const workspaceId = results[0]!;

    expect(
      await db
        .select()
        .from(workspaces)
        .where(eq(workspaces.personalUserId, userId)),
    ).toHaveLength(1);
    expect(
      await db
        .select()
        .from(workspaceMembers)
        .where(eq(workspaceMembers.workspaceId, workspaceId)),
    ).toHaveLength(1);
    expect(
      await db
        .select()
        .from(wallets)
        .where(eq(wallets.workspaceId, workspaceId)),
    ).toHaveLength(1);
    expect(
      await db
        .select()
        .from(categories)
        .where(eq(categories.workspaceId, workspaceId)),
    ).toHaveLength(12);
  });

  it('lazily creates the personal workspace on GET /api/workspaces if the sign-up hook failed', async () => {
    const original =
      workspaceService.ensurePersonalWorkspace.bind(workspaceService);
    const spy = vi
      .spyOn(workspaceService, 'ensurePersonalWorkspace')
      .mockRejectedValueOnce(new Error('transient hook failure'));

    const { user, agent } = await signUpAndSignIn('Hook Fail');
    expect(spy).toHaveBeenCalledOnce();
    spy.mockRestore();

    expect(
      await db
        .select()
        .from(workspaces)
        .where(eq(workspaces.personalUserId, user.id)),
    ).toHaveLength(0);

    const response = await agent.get('/api/workspaces');
    expect(response.status).toBe(200);
    expect(response.body.workspaces).toHaveLength(1);
    const createdId = response.body.workspaces[0].id as string;

    expect(await original(user.id)).toBe(createdId);
    expect(
      await db.select().from(wallets).where(eq(wallets.workspaceId, createdId)),
    ).toHaveLength(1);
    expect(
      await db
        .select()
        .from(categories)
        .where(eq(categories.workspaceId, createdId)),
    ).toHaveLength(12);
  });

  it('allows members and uniformly refuses foreign, unknown, and malformed workspace ids with 403 FORBIDDEN', async () => {
    const userA = await signUpAndSignIn('User A');
    const userB = await signUpAndSignIn('User B');

    const listA = await userA.agent.get('/api/workspaces').expect(200);
    const workspaceAId = listA.body.workspaces[0].id as string;

    const own = await userA.agent
      .get(`/api/workspaces/${workspaceAId}`)
      .expect(200);
    expect(own.body).toMatchObject({
      id: workspaceAId,
      name: 'Cá nhân',
      role: 'owner',
    });

    for (const target of [
      workspaceAId,
      '00000000-0000-4000-8000-000000000099',
      'not-a-uuid',
    ]) {
      const denied = await userB.agent.get(`/api/workspaces/${target}`);
      expect(denied.status).toBe(403);
      const body = apiErrorSchema.strict().parse(denied.body);
      expect(body.code).toBe('FORBIDDEN');
    }
  });
});
