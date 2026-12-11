import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { admin } from 'better-auth/plugins';
import { eq } from 'drizzle-orm';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { AppModule } from '../../src/app.module.js';
import { sessions, users } from '../../src/auth/auth.schema.js';
import { createApp } from '../../src/bootstrap.js';
import { DB } from '../../src/database/tokens.js';
import type { Db } from '../../src/database/types.js';
import { BrevoEmailSender } from '../../src/notification/brevo-email-sender.js';
import { createIpAllocator, signUpAndSignIn } from './support/auth-session.js';

// What the admin portal needs of sign-in (docs/specs/admin-portal.md, slice 1).
const ADMIN_ORIGIN = 'http://127.0.0.1:5174';
const PASSWORD = 'Password123!';
// Written out, so that an upgrade that adds a route fails here.
const adminPaths = [
  '/admin/ban-user',
  '/admin/create-user',
  '/admin/get-user',
  '/admin/has-permission',
  '/admin/impersonate-user',
  '/admin/list-user-sessions',
  '/admin/list-users',
  '/admin/remove-user',
  '/admin/revoke-user-session',
  '/admin/revoke-user-sessions',
  '/admin/set-role',
  '/admin/set-user-password',
  '/admin/stop-impersonating',
  '/admin/unban-user',
  '/admin/update-user',
];

describe('admin portal sign-in rules', () => {
  let app: INestApplication;
  let db: Db;
  const uniqueIp = createIpAllocator('198.19.5', 10);

  beforeAll(async () => {
    vi.stubEnv('ADMIN_ORIGIN', ADMIN_ORIGIN);
    vi.stubEnv('GOOGLE_CLIENT_ID', 'integration-google-client');
    vi.stubEnv('GOOGLE_CLIENT_SECRET', 'fixture-google-secret');
    app = await createApp(AppModule, { logger: false });
    await app.init();
    db = app.get<Db>(DB);
  });

  afterAll(async () => {
    await app?.close();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  const post = (path: string, body: object) =>
    request(app.getHttpServer())
      .post(`/api/auth${path}`)
      .set('x-forwarded-for', uniqueIp())
      .send(body);

  const member = () =>
    signUpAndSignIn({ app, db, name: 'Quản', ip: uniqueIp() });

  const disable = (userId: string) =>
    db.update(users).set({ banned: true }).where(eq(users.id, userId));

  const sessionsOf = (userId: string) =>
    db.select().from(sessions).where(eq(sessions.userId, userId));

  const sender = () => {
    const send = vi
      .spyOn(BrevoEmailSender.prototype, 'send')
      .mockResolvedValue(undefined);
    send.mockClear();
    return send;
  };

  const newAddress = () => `user-${randomUUID()}@example.test`;

  it('serves none of the admin plugin routes, to an admin either', async () => {
    const { user, agent } = await member();
    await db.update(users).set({ role: 'admin' }).where(eq(users.id, user.id));
    expect(
      Object.values(admin().endpoints)
        .map((endpoint) => endpoint.path)
        .sort(),
    ).toEqual(adminPaths);

    for (const path of adminPaths) {
      for (const method of ['get', 'post'] as const) {
        const response = await agent[method](`/api/auth${path}`)
          .set('origin', 'http://localhost:3000')
          .set('x-forwarded-for', uniqueIp())
          .send({ userId: user.id, role: 'user' });
        expect(`${method} ${path} ${response.status}`).toBe(
          `${method} ${path} 404`,
        );
      }
    }
    const [row] = await db.select().from(users).where(eq(users.id, user.id));
    expect(row).toMatchObject({ role: 'admin', banned: false });
  });

  it('refuses a disabled user a new session, and says why to the right password only', async () => {
    const { user } = await member();
    await db.delete(sessions).where(eq(sessions.userId, user.id));
    await disable(user.id);

    const refused = await post('/sign-in/email', {
      email: user.email,
      password: PASSWORD,
    });
    const guess = await post('/sign-in/email', {
      email: user.email,
      password: 'wrong-password',
    });

    expect(refused.status).toBe(403);
    expect(refused.body.code).toBe('BANNED_USER');
    expect(guess.status).toBe(401);
    expect(guess.body.code).toBe('INVALID_EMAIL_OR_PASSWORD');
    expect(await sessionsOf(user.id)).toEqual([]);
  });

  it('mails a disabled account no reset link, and answers as for no account', async () => {
    const { user: disabled } = await member();
    const { user: other } = await member();
    await disable(disabled.id);
    const send = sender();
    const ask = (email: string) =>
      post('/request-password-reset', {
        email,
        redirectTo: '/reset-password',
      });

    const unknown = await ask(newAddress());
    const refused = await ask(disabled.email);
    await ask(other.email).expect(200);

    expect(refused.status).toBe(unknown.status);
    expect(refused.body).toEqual(unknown.body);
    // The send runs after the answer; the later one shows that it has run.
    await vi.waitFor(() => expect(send).toHaveBeenCalled());
    expect(send.mock.calls.map(([message]) => message.to)).toEqual([
      other.email,
    ]);
  });

  it('mails a disabled account no verification link, and answers as for no account', async () => {
    const send = sender();
    const disabled = newAddress();
    const other = newAddress();
    for (const email of [disabled, other]) {
      await post('/sign-up/email', {
        name: 'Chờ',
        email,
        password: PASSWORD,
      }).expect(200);
    }
    await db
      .update(users)
      .set({ banned: true })
      .where(eq(users.email, disabled));
    send.mockClear();
    const ask = (email: string) => post('/send-verification-email', { email });

    const unknown = await ask(newAddress());
    const refused = await ask(disabled);
    await ask(other).expect(200);

    expect(refused.status).toBe(unknown.status);
    expect(refused.body).toEqual(unknown.body);
    expect(send.mock.calls.map(([message]) => message.to)).toEqual([other]);
  });

  it('answers a sign-up with a used address like a new one', async () => {
    sender();
    const email = newAddress();
    const signUp = (extra: Record<string, string> = {}) =>
      post('/sign-up/email', {
        name: 'Hai lần',
        email,
        password: PASSWORD,
        ...extra,
      });

    const first = await signUp();
    const again = await signUp();
    const english = await signUp({ language: 'en' });

    expect(first.status).toBe(200);
    expect(again.status).toBe(first.status);
    expect(Object.keys(again.body).sort()).toEqual(
      Object.keys(first.body).sort(),
    );
    expect(Object.keys(again.body.user).sort()).toEqual(
      Object.keys(first.body.user).sort(),
    );
    const pluginFields = {
      role: 'user',
      banned: false,
      banReason: null,
      banExpires: null,
    };
    expect(first.body.user).toMatchObject(pluginFields);
    expect(again.body.user).toMatchObject(pluginFields);
    // As a new account would be answered: with the language it was sent.
    expect(again.body.user.language).toBe('vi');
    expect(english.body.user.language).toBe('en');
    expect(Object.keys(english.body.user).sort()).toEqual(
      Object.keys(first.body.user).sort(),
    );
  });

  it('signs in from the admin origin with a host-only cookie', async () => {
    const { user } = await member();

    const response = await post('/sign-in/email', {
      email: user.email,
      password: PASSWORD,
      callbackURL: `${ADMIN_ORIGIN}/`,
    }).set('origin', ADMIN_ORIGIN);

    expect(response.status).toBe(200);
    const cookies = String(response.headers['set-cookie']);
    expect(cookies).toContain('session_token=');
    expect(cookies.toLowerCase()).not.toContain('domain=');
  });

  it('serves the admin origin sign-in and sign-out alone', async () => {
    const { user } = await member();
    const send = sender();
    const from = (path: string, body: object) =>
      post(path, body).set('origin', ADMIN_ORIGIN);
    const email = newAddress();

    await from('/sign-up/email', {
      name: 'Lạ',
      email,
      password: PASSWORD,
    }).expect(403);
    await from('/request-password-reset', { email: user.email }).expect(403);
    await from('/send-verification-email', { email: user.email }).expect(403);
    expect(await db.select().from(users).where(eq(users.email, email))).toEqual(
      [],
    );

    const agent = request.agent(app.getHttpServer());
    await agent
      .post('/api/auth/sign-in/email')
      .set('origin', ADMIN_ORIGIN)
      .set('x-forwarded-for', uniqueIp())
      .send({ email: user.email, password: PASSWORD })
      .expect(200);
    await agent
      .get('/api/auth/get-session')
      .set('x-forwarded-for', uniqueIp())
      .expect(200);
    await agent
      .post('/api/auth/sign-out')
      .set('origin', ADMIN_ORIGIN)
      .set('x-forwarded-for', uniqueIp())
      .send({})
      .expect(200);
    expect(send).not.toHaveBeenCalled();
  });

  it('gives the admin origin the language of the account, to read only (ADR-090)', async () => {
    const { user } = await member();
    await db.update(users).set({ language: 'en' }).where(eq(users.id, user.id));
    const agent = request.agent(app.getHttpServer());
    await agent
      .post('/api/auth/sign-in/email')
      .set('origin', ADMIN_ORIGIN)
      .set('x-forwarded-for', uniqueIp())
      .send({ email: user.email, password: PASSWORD })
      .expect(200);

    const session = await agent
      .get('/api/auth/get-session')
      .set('x-forwarded-for', uniqueIp())
      .expect(200);
    await agent
      .post('/api/auth/update-user')
      .set('origin', ADMIN_ORIGIN)
      .set('x-forwarded-for', uniqueIp())
      .send({ language: 'vi' })
      .expect(403);

    expect(session.body.user.language).toBe('en');
    const [after] = await db
      .select({ language: users.language })
      .from(users)
      .where(eq(users.id, user.id));
    expect(after!.language).toBe('en');
  });

  it('mails no link to the admin origin', async () => {
    const { user } = await member();
    const send = sender();
    const url = `${ADMIN_ORIGIN}/vao`;
    const email = newAddress();

    await post('/sign-up/email', {
      name: 'Lạ',
      email,
      password: PASSWORD,
      callbackURL: url,
    }).expect(403);
    await post('/request-password-reset', {
      email: user.email,
      redirectTo: url,
    }).expect(403);
    await post('/send-verification-email', {
      email: user.email,
      callbackURL: url,
    }).expect(403);

    expect(send).not.toHaveBeenCalled();
  });

  it('starts no Google sign-in from the admin origin', async () => {
    const start = (origin: string) =>
      post('/sign-in/social', { provider: 'google' }).set('origin', origin);

    await start(ADMIN_ORIGIN).expect(403);
    await start('http://localhost:5173').expect(200);
  });
});
