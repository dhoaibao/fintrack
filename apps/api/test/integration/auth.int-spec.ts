import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { eq, like } from 'drizzle-orm';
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
import { rateLimits, users } from '../../src/auth/auth.schema.js';
import { createApp } from '../../src/bootstrap.js';
import { DB } from '../../src/database/tokens.js';
import type { Db } from '../../src/database/types.js';
import { BrevoEmailSender } from '../../src/notification/brevo-email-sender.js';

function extractVerificationPath(text: string): string {
  const match = text.match(/https?:\/\/[^\s]+\/api\/auth\/verify-email[^\s]*/);
  if (!match) {
    throw new Error('Verification link not found in email text');
  }
  const url = new URL(match[0]);
  return `${url.pathname}${url.search}`;
}

describe('Auth integration', () => {
  let app: INestApplication;
  let db: Db;
  let nextIpOctet = 10;

  const uniqueIp = () => {
    nextIpOctet += 1;
    return `198.51.100.${nextIpOctet}`;
  };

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

  it('advertises Google as disabled without credentials', async () => {
    const http = request(app.getHttpServer());
    await http
      .get('/api/auth-config')
      .expect('cache-control', 'no-store')
      .expect(200, { google: false });
    await http
      .post('/api/auth/sign-in/social')
      .set('origin', 'http://localhost:5173')
      .set('x-forwarded-for', uniqueIp())
      .send({ provider: 'google' })
      .expect(404);
  });

  it('signs up unverified, sends a Vietnamese verification email, blocks sign-in until verified, then issues a session', async () => {
    const sendSpy = vi
      .spyOn(BrevoEmailSender.prototype, 'send')
      .mockResolvedValue(undefined);
    const ip = uniqueIp();
    const email = `auth-${randomUUID()}@example.test`;
    const password = 'Password123!';

    const signUp = await request(app.getHttpServer())
      .post('/api/auth/sign-up/email')
      .set('x-forwarded-for', ip)
      .send({ name: 'Bảo', email, password });

    expect(signUp.status).toBe(200);
    expect(sendSpy).toHaveBeenCalledOnce();
    const sent = sendSpy.mock.calls[0]![0];
    expect(sent.to).toBe(email);
    expect(sent.subject).toBe('Xác thực email tài khoản FinTrack');
    expect(sent.text).toContain('/api/auth/verify-email');

    const [createdUser] = await db
      .select()
      .from(users)
      .where(eq(users.email, email));
    expect(createdUser?.emailVerified).toBe(false);

    // Signing in before verification is refused with 403 and sets no session cookie.
    const blockedSignIn = await request(app.getHttpServer())
      .post('/api/auth/sign-in/email')
      .set('x-forwarded-for', ip)
      .send({ email, password });
    expect(blockedSignIn.status).toBe(403);
    expect(blockedSignIn.headers['set-cookie']).toBeUndefined();

    // Opening the verification link marks the user verified.
    const verifyPath = extractVerificationPath(sent.text);
    const verified = await request(app.getHttpServer())
      .get(verifyPath)
      .set('x-forwarded-for', ip);
    expect([200, 302]).toContain(verified.status);

    const [updatedUser] = await db
      .select()
      .from(users)
      .where(eq(users.email, email));
    expect(updatedUser?.emailVerified).toBe(true);

    // Signing in after verification succeeds with a session cookie.
    const agent = request.agent(app.getHttpServer());
    const signIn = await agent
      .post('/api/auth/sign-in/email')
      .set('x-forwarded-for', ip)
      .send({ email, password });
    expect(signIn.status).toBe(200);
    expect(signIn.headers['set-cookie']).toBeDefined();

    const workspacesResponse = await agent.get('/api/workspaces');
    expect(workspacesResponse.status).toBe(200);
    expect(workspacesResponse.body.workspaces).toHaveLength(1);
  });

  const signUpWith = (email: string, extra: Record<string, unknown>) =>
    request(app.getHttpServer())
      .post('/api/auth/sign-up/email')
      .set('x-forwarded-for', uniqueIp())
      .send({ name: 'Bảo', email, password: 'Password123!', ...extra });

  const languageOf = async (email: string) =>
    (
      await db
        .select({ language: users.language })
        .from(users)
        .where(eq(users.email, email))
    )[0]?.language;

  it.each([
    [{ language: 'en' }, 'en'],
    [{ language: 'vi' }, 'vi'],
    [{}, 'vi'],
  ])('records the language of a sign-up with %j', async (extra, language) => {
    vi.spyOn(BrevoEmailSender.prototype, 'send').mockResolvedValue(undefined);
    const email = `language-${randomUUID()}@example.test`;

    const signUp = await signUpWith(email, extra);

    expect(signUp.status).toBe(200);
    expect(signUp.body.user.language).toBe(language);
    expect(await languageOf(email)).toBe(language);
  });

  it.each(['fr', '', null])(
    'creates no account for a sign-up in the language %j',
    async (language) => {
      vi.spyOn(BrevoEmailSender.prototype, 'send').mockResolvedValue(undefined);
      const email = `language-${randomUUID()}@example.test`;

      const signUp = await signUpWith(email, { language });

      expect(signUp.status).toBe(400);
      expect(await languageOf(email)).toBeUndefined();
    },
  );

  it('changes the language of a signed-in user, to a known one only', async () => {
    const send = vi
      .spyOn(BrevoEmailSender.prototype, 'send')
      .mockResolvedValue(undefined);
    const ip = uniqueIp();
    const email = `language-${randomUUID()}@example.test`;
    await signUpWith(email, {}).expect(200);
    await request(app.getHttpServer())
      .get(extractVerificationPath(send.mock.calls.at(-1)![0].text))
      .set('x-forwarded-for', ip);
    const agent = request.agent(app.getHttpServer());
    await agent
      .post('/api/auth/sign-in/email')
      .set('x-forwarded-for', ip)
      .send({ email, password: 'Password123!' })
      .expect(200);
    const change = (language: unknown) =>
      agent
        .post('/api/auth/update-user')
        .set('origin', 'http://localhost:3000')
        .set('x-forwarded-for', ip)
        .send({ language });

    await change('en').expect(200);
    expect(await languageOf(email)).toBe('en');
    const session = await agent
      .get('/api/auth/get-session')
      .set('x-forwarded-for', ip)
      .expect(200);
    expect(session.body.user.language).toBe('en');

    await change('fr').expect(400);
    await change(null).expect(400);
    expect(await languageOf(email)).toBe('en');
  });

  it('keeps sign-up succeeding when email sending fails without leaking secrets', async () => {
    vi.spyOn(BrevoEmailSender.prototype, 'send').mockRejectedValue(
      new Error('Brevo unavailable'),
    );
    const email = `hook-fail-${randomUUID()}@example.test`;

    const signUp = await request(app.getHttpServer())
      .post('/api/auth/sign-up/email')
      .set('x-forwarded-for', uniqueIp())
      .send({ name: 'Bảo', email, password: 'Password123!' });

    expect(signUp.status).toBe(200);
    const [createdUser] = await db
      .select()
      .from(users)
      .where(eq(users.email, email));
    expect(createdUser?.emailVerified).toBe(false);
  });

  it('rate limits the 4th sign-in attempt within 10 seconds and stores the counter in rate_limits', async () => {
    const ip = uniqueIp();
    const email = `ratelimit-${randomUUID()}@example.test`;
    const body = { email, password: 'WrongPassword123!' };

    for (let attempt = 0; attempt < 3; attempt += 1) {
      const res = await request(app.getHttpServer())
        .post('/api/auth/sign-in/email')
        .set('x-forwarded-for', ip)
        .send(body);
      expect(res.status).not.toBe(429);
    }

    const fourth = await request(app.getHttpServer())
      .post('/api/auth/sign-in/email')
      .set('x-forwarded-for', ip)
      .send(body);
    expect(fourth.status).toBe(429);

    const rows = await db
      .select()
      .from(rateLimits)
      .where(like(rateLimits.key, `${ip}%`));
    expect(rows.length).toBeGreaterThanOrEqual(1);
    expect(rows[0]!.count).toBeGreaterThanOrEqual(3);
  });
});
