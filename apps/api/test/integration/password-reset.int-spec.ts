import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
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
import { sessions, users, verifications } from '../../src/auth/auth.schema.js';
import { createApp } from '../../src/bootstrap.js';
import { DB } from '../../src/database/tokens.js';
import type { Db } from '../../src/database/types.js';
import { BrevoEmailSender } from '../../src/notification/brevo-email-sender.js';
import { createIpAllocator, signUpAndSignIn } from './support/auth-session.js';

const OLD_PASSWORD = 'Password123!';
const NEW_PASSWORD = 'Another456?';
const SUBJECT = 'Đặt lại mật khẩu FinTrack';

describe('Password reset integration', () => {
  let app: INestApplication;
  let db: Db;
  const uniqueIp = createIpAllocator('198.19.3', 10);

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

  const server = () => request(app.getHttpServer());

  async function member() {
    const { user, agent } = await signUpAndSignIn({
      app,
      db,
      name: 'Bảo',
      ip: uniqueIp(),
    });
    const sendSpy = vi
      .spyOn(BrevoEmailSender.prototype, 'send')
      .mockResolvedValue(undefined);
    sendSpy.mockClear();
    const resetMails = () =>
      sendSpy.mock.calls
        .map(([message]) => message)
        .filter((message) => message.subject === SUBJECT);
    return { user, agent, sendSpy, resetMails };
  }

  const requestReset = (
    email: string,
    { ip = uniqueIp(), redirectTo = '/reset-password' } = {},
  ) =>
    server()
      .post('/api/auth/request-password-reset')
      .set('x-forwarded-for', ip)
      .send({ email, redirectTo });

  /** Asks for a reset and returns the token of the mailed link. */
  async function mailedToken(
    email: string,
    resetMails: () => { text: string }[],
  ) {
    const before = resetMails().length;
    await requestReset(email).expect(200);
    // The answer does not wait for the send.
    await vi.waitFor(() => expect(resetMails()).toHaveLength(before + 1));
    const token = resetMails()
      .at(-1)!
      .text.match(/\/api\/auth\/reset-password\/([^?\s]+)/)?.[1];
    expect(token).toBeTruthy();
    return token!;
  }

  const reset = (token: string, newPassword: string) =>
    server()
      .post('/api/auth/reset-password')
      .set('x-forwarded-for', uniqueIp())
      .send({ token, newPassword });

  const signIn = (email: string, password: string) =>
    server()
      .post('/api/auth/sign-in/email')
      .set('x-forwarded-for', uniqueIp())
      .send({ email, password });

  const openLink = (token: string) =>
    server()
      .get(`/api/auth/reset-password/${token}?callbackURL=%2Freset-password`)
      .set('x-forwarded-for', uniqueIp());

  const tokenRows = (token: string) =>
    db
      .select()
      .from(verifications)
      .where(eq(verifications.identifier, `reset-password:${token}`));

  it('answers a known and an unknown address alike, and mails the known one a link of 30 minutes (AC-1)', async () => {
    const m = await member();
    const started = Date.now();

    const unknown = await requestReset(`nobody-${randomUUID()}@example.test`);
    const known = await requestReset(m.user.email);

    expect(known.status).toBe(200);
    expect(unknown.status).toBe(200);
    expect(unknown.body).toEqual(known.body);
    await vi.waitFor(() => expect(m.resetMails()).toHaveLength(1));
    const [mail] = m.resetMails();
    expect(mail!.to).toBe(m.user.email);
    expect(m.sendSpy.mock.calls).toHaveLength(1);

    const token = mail!.text.match(/reset-password\/([^?\s]+)/)![1]!;
    const [row] = await tokenRows(token);
    const lifetime = row!.expiresAt.getTime() - started;
    expect(lifetime).toBeGreaterThan(29 * 60_000);
    expect(lifetime).toBeLessThanOrEqual(31 * 60_000);
  });

  it('refuses a redirect outside the trusted origins, and sends nothing (AC-1)', async () => {
    const m = await member();

    const response = await requestReset(m.user.email, {
      redirectTo: 'https://evil.example.test/reset-password',
    });

    expect(response.status).toBe(403);
    expect(m.resetMails()).toEqual([]);
  });

  it('refuses the 4th request within a minute from one client address (AC-1)', async () => {
    const ip = uniqueIp();
    const email = `nobody-${randomUUID()}@example.test`;

    for (let attempt = 0; attempt < 3; attempt += 1) {
      await requestReset(email, { ip }).expect(200);
    }

    await requestReset(email, { ip }).expect(429);
  });

  it('sets the new password, ends every session, and verifies nothing (AC-2)', async () => {
    const m = await member();
    const second = request.agent(app.getHttpServer());
    await second
      .post('/api/auth/sign-in/email')
      .set('x-forwarded-for', uniqueIp())
      .send({ email: m.user.email, password: OLD_PASSWORD })
      .expect(200);
    const token = await mailedToken(m.user.email, m.resetMails);

    const opened = await openLink(token).expect(302);
    expect(opened.headers.location).toContain(`token=${token}`);
    await reset(token, NEW_PASSWORD).expect(200);

    await signIn(m.user.email, OLD_PASSWORD).expect(401);
    await signIn(m.user.email, NEW_PASSWORD).expect(200);
    for (const agent of [m.agent, second]) {
      await agent.get('/api/workspaces').expect(401);
    }
    const [user] = await db.select().from(users).where(eq(users.id, m.user.id));
    expect(user!.emailVerified).toBe(true);
    // Only the sign-in with the new password made a session since.
    expect(
      await db.select().from(sessions).where(eq(sessions.userId, m.user.id)),
    ).toHaveLength(1);
  });

  it('leaves an unverified address unverified, and still refuses its sign-in (AC-2)', async () => {
    const m = await member();
    await db
      .update(users)
      .set({ emailVerified: false })
      .where(eq(users.id, m.user.id));
    const token = await mailedToken(m.user.email, m.resetMails);

    await reset(token, NEW_PASSWORD).expect(200);

    const [user] = await db.select().from(users).where(eq(users.id, m.user.id));
    expect(user!.emailVerified).toBe(false);
    await signIn(m.user.email, NEW_PASSWORD).expect(403);
  });

  it('changes nothing for a used, an expired, or an unknown token (AC-2)', async () => {
    const m = await member();
    const used = await mailedToken(m.user.email, m.resetMails);
    await reset(used, NEW_PASSWORD).expect(200);
    const expired = await mailedToken(m.user.email, m.resetMails);
    await db
      .update(verifications)
      .set({ expiresAt: new Date(Date.now() - 1000) })
      .where(
        and(
          eq(verifications.identifier, `reset-password:${expired}`),
          eq(verifications.value, m.user.id),
        ),
      );

    for (const token of [used, expired, randomUUID()]) {
      const response = await reset(token, 'Third789!x').expect(400);
      expect(response.body.code).toBe('INVALID_TOKEN');
      const opened = await openLink(token).expect(302);
      expect(opened.headers.location).toContain('error=INVALID_TOKEN');
    }
    await signIn(m.user.email, 'Third789!x').expect(401);
    await signIn(m.user.email, NEW_PASSWORD).expect(200);
  });
});
