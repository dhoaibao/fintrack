import { generateKeyPairSync, randomUUID, sign } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, expect, it, vi } from 'vitest';
import { AdminUsersService } from '../../src/admin/admin-users.service.js';
import { AppModule } from '../../src/app.module.js';
import { accounts, sessions, users } from '../../src/auth/auth.schema.js';
import { createApp } from '../../src/bootstrap.js';
import { DB } from '../../src/database/tokens.js';
import type { Db } from '../../src/database/types.js';
import { BrevoEmailSender } from '../../src/notification/brevo-email-sender.js';
import { createIpAllocator } from './support/auth-session.js';

const CLIENT_ID = 'integration-google-client';
const APP_ORIGIN = 'http://localhost:5173';
const WEB_CALLBACK = '/api/auth/callback/google';
const GOOGLE_TOKEN = 'https://oauth2.googleapis.com/token';
const GOOGLE_CERTS = 'https://www.googleapis.com/oauth2/v3/certs';
const ip = createIpAllocator('192.0.2', 120);
const { privateKey, publicKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
});

interface GoogleIdentity {
  sub: string;
  email: string;
  email_verified: boolean;
  hd?: string;
}

function identity(overrides: Partial<GoogleIdentity> = {}): GoogleIdentity {
  return {
    sub: randomUUID(),
    email: `${randomUUID()}@gmail.com`,
    email_verified: true,
    ...overrides,
  };
}

function signedToken(profile: GoogleIdentity, audience: string) {
  const json = (value: object) =>
    Buffer.from(JSON.stringify(value)).toString('base64url');
  const seconds = Math.floor(Date.now() / 1000);
  const body = `${json({ alg: 'RS256', kid: 'fixture' })}.${json({
    ...profile,
    aud: audience,
    iss: 'https://accounts.google.com',
    iat: seconds,
    exp: seconds + 300,
    name: 'Tên từ Google',
  })}`;
  return `${body}.${sign('RSA-SHA256', Buffer.from(body), privateKey).toString('base64url')}`;
}

let app: INestApplication;
let db: Db;

beforeAll(async () => {
  vi.stubEnv('GOOGLE_CLIENT_ID', CLIENT_ID);
  vi.stubEnv('GOOGLE_CLIENT_SECRET', 'fixture-google-secret');
  app = await createApp(AppModule, { logger: false });
  await app.init();
  db = app.get<Db>(DB);
});

afterAll(async () => {
  await app?.close();
  vi.unstubAllEnvs();
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function begin(additionalData?: Record<string, unknown>) {
  const client = request.agent(app.getHttpServer());
  const address = ip();
  const response = await client
    .post('/api/auth/sign-in/social')
    .set('origin', APP_ORIGIN)
    .set('x-forwarded-for', address)
    .send({
      provider: 'google',
      callbackURL: `${APP_ORIGIN}/`,
      errorCallbackURL: `${APP_ORIGIN}/sign-up`,
      additionalData,
    })
    .expect(200);
  const url = new URL(response.body.url as string);
  expect(url.origin).toBe('https://accounts.google.com');
  expect(url.searchParams.get('redirect_uri')).toBe(
    `http://localhost:3000${WEB_CALLBACK}`,
  );
  expect(url.searchParams.get('code_challenge_method')).toBe('S256');
  const state = url.searchParams.get('state');
  expect(state).toBeTruthy();
  return {
    client,
    address,
    state: state!,
    challenge: url.searchParams.get('code_challenge'),
  };
}

async function callback(
  profile: GoogleIdentity,
  audience = CLIENT_ID,
  additionalData?: Record<string, unknown>,
) {
  const { client, address, state, challenge } = await begin(additionalData);
  const fetch = vi.fn(
    async (
      input: Parameters<typeof globalThis.fetch>[0],
      init?: RequestInit,
    ) => {
      switch (String(input)) {
        case GOOGLE_TOKEN: {
          const form = new URLSearchParams(String(init?.body));
          expect(form.get('code_verifier')).toBeTruthy();
          const digest = await crypto.subtle.digest(
            'SHA-256',
            new TextEncoder().encode(form.get('code_verifier')!),
          );
          expect(Buffer.from(digest).toString('base64url')).toBe(challenge);
          return Response.json({
            access_token: 'fixture-access',
            refresh_token: 'fixture-refresh',
            id_token: signedToken(profile, audience),
            token_type: 'Bearer',
            expires_in: 3600,
          });
        }
        case GOOGLE_CERTS:
          return Response.json({
            keys: [{ ...publicKey.export({ format: 'jwk' }), kid: 'fixture' }],
          });
        default:
          throw new Error('Unexpected external request in Google test');
      }
    },
  );
  vi.stubGlobal('fetch', fetch);
  const response = await client
    .get(WEB_CALLBACK)
    .set('x-forwarded-for', address)
    .query({ code: 'fixture-code', state });
  expect(fetch.mock.calls.map(([url]) => String(url))).toEqual([
    GOOGLE_TOKEN,
    GOOGLE_CERTS,
  ]);
  return { client, response };
}

async function googleAccounts(subject: string) {
  return db
    .select()
    .from(accounts)
    .where(
      and(eq(accounts.providerId, 'google'), eq(accounts.accountId, subject)),
    );
}

async function userByEmail(email: string) {
  const [user] = await db.select().from(users).where(eq(users.email, email));
  return user;
}

async function passwordUser(email: string, emailVerified: boolean) {
  vi.spyOn(BrevoEmailSender.prototype, 'send').mockResolvedValue(undefined);
  await request(app.getHttpServer())
    .post('/api/auth/sign-up/email')
    .set('x-forwarded-for', ip())
    .send({ name: 'Tên FinTrack', email, password: 'Password123!' })
    .expect(200);
  if (emailVerified)
    await db.update(users).set({ emailVerified }).where(eq(users.email, email));
  return (await userByEmail(email))!;
}

it('advertises only the Google capability', async () => {
  await request(app.getHttpServer())
    .get('/api/auth-config')
    .expect('cache-control', 'no-store')
    .expect(200, { google: true });
});

it('creates one verified Workspace user and workspace, omits tokens, and keeps the same owner when Google changes email', async () => {
  const profile = identity({
    email: `${randomUUID()}@workspace.example`,
    hd: 'workspace.example',
  });
  const { client, response } = await callback(profile);
  expect(response.status).toBe(302);
  expect(response.headers.location).toBe(`${APP_ORIGIN}/`);
  const owner = (await userByEmail(profile.email))!;
  expect(owner.emailVerified).toBe(true);
  expect(await googleAccounts(profile.sub)).toEqual([
    expect.objectContaining({
      userId: owner.id,
      accessToken: null,
      refreshToken: null,
      idToken: null,
      accessTokenExpiresAt: null,
      refreshTokenExpiresAt: null,
    }),
  ]);
  const before = await client.get('/api/workspaces').expect(200);
  expect(before.body.workspaces).toHaveLength(1);

  const other = await passwordUser(identity().email, true);
  const next = await callback({ ...profile, email: other.email });
  expect(next.response.headers.location).toBe(`${APP_ORIGIN}/`);
  const after = await next.client.get('/api/workspaces').expect(200);
  expect(after.body).toEqual(before.body);
  expect(await googleAccounts(profile.sub)).toEqual([
    expect.objectContaining({ userId: owner.id, idToken: null }),
  ]);
  expect(await userByEmail(profile.email)).toEqual(owner);
  expect(await userByEmail(other.email)).toEqual(other);

  await expect(
    db.insert(accounts).values({
      providerId: 'google',
      accountId: profile.sub,
      userId: other.id,
    }),
  ).rejects.toMatchObject({
    cause: expect.objectContaining({
      code: '23505',
      constraint: 'accounts_google_subject_uq',
    }),
  });
});

it.each([
  [{ language: 'en' }, 'en'],
  [{ language: 'fr' }, 'vi'],
  [undefined, 'vi'],
])(
  'creates a Google user started with %j in the language %s',
  async (additionalData, language) => {
    const profile = identity();

    const { response } = await callback(profile, CLIENT_ID, additionalData);

    expect(response.headers.location).toBe(`${APP_ORIGIN}/`);
    expect((await userByEmail(profile.email))?.language).toBe(language);
  },
);

it('keeps the language of an account when Google signs it in again', async () => {
  const profile = identity();
  await callback(profile, CLIENT_ID, { language: 'en' });

  await callback(profile, CLIENT_ID, { language: 'vi' });

  expect((await userByEmail(profile.email))?.language).toBe('en');
});

it.each([
  [true, true],
  [true, false],
  [false, true],
  [false, false],
])(
  'links an email match only with both verifications (local=%s, Google=%s)',
  async (localVerified, googleVerified) => {
    const profile = identity({ email_verified: googleVerified });
    const existing = await passwordUser(profile.email, localVerified);
    const { client, response } = await callback(profile);
    expect(response.status).toBe(302);
    expect(await userByEmail(profile.email)).toEqual(existing);
    const bound = await googleAccounts(profile.sub);
    const userSessions = await db
      .select()
      .from(sessions)
      .where(eq(sessions.userId, existing.id));
    if (localVerified && googleVerified) {
      expect(response.headers.location).toBe(`${APP_ORIGIN}/`);
      expect(bound).toEqual([
        expect.objectContaining({
          userId: existing.id,
          accessToken: null,
          idToken: null,
        }),
      ]);
      expect(userSessions).toHaveLength(1);
      const passwordSignIn = await request(app.getHttpServer())
        .post('/api/auth/sign-in/email')
        .set('x-forwarded-for', ip())
        .send({ email: existing.email, password: 'Password123!' })
        .expect(200);
      expect(passwordSignIn.body.user.id).toBe(existing.id);
    } else {
      expect(response.headers.location).toBe(
        `${APP_ORIGIN}/sign-up?google=failed`,
      );
      expect(bound).toEqual([]);
      expect(userSessions).toEqual([]);
      await client.get('/api/workspaces').expect(401);
    }
  },
);

it.each([
  [identity({ email_verified: false }), CLIENT_ID],
  [identity({ email: `${randomUUID()}@example.test` }), CLIENT_ID],
  [identity(), 'wrong-audience'],
])(
  'rejects a new ineligible mailbox or wrong-audience token',
  async (profile, audience) => {
    const { client, response } = await callback(profile, audience);
    expect(response.headers.location).toBe(
      `${APP_ORIGIN}/sign-up?google=failed`,
    );
    expect(await userByEmail(profile.email)).toBeUndefined();
    expect(await googleAccounts(profile.sub)).toEqual([]);
    await client.get('/api/workspaces').expect(401);
  },
);

const disable = (userId: string) =>
  db.update(users).set({ banned: true }).where(eq(users.id, userId));

const sessionsOf = (userId: string) =>
  db.select().from(sessions).where(eq(sessions.userId, userId));

it('refuses Google sign-in to a disabled user who had linked it (ADR-087)', async () => {
  const profile = identity();
  await callback(profile);
  const owner = (await userByEmail(profile.email))!;
  await db.delete(sessions).where(eq(sessions.userId, owner.id));
  await disable(owner.id);

  const { client, response } = await callback(profile);

  expect(response.headers.location).toBe(`${APP_ORIGIN}/sign-up?google=failed`);
  expect(await sessionsOf(owner.id)).toEqual([]);
  await client.get('/api/workspaces').expect(401);
});

it('refuses Google sign-in to a user disabled by an admin action', async () => {
  const profile = identity();
  await callback(profile);
  const owner = (await userByEmail(profile.email))!;
  await app.get(AdminUsersService).act('disable', null, owner.id);

  const { response } = await callback(profile);

  expect(response.headers.location).toBe(`${APP_ORIGIN}/sign-up?google=failed`);
  expect(await sessionsOf(owner.id)).toEqual([]);
});

it('links no Google account to a disabled user (ADR-087)', async () => {
  const profile = identity();
  const owner = await passwordUser(profile.email, true);
  await disable(owner.id);

  const { response } = await callback(profile);

  expect(response.headers.location).toBe(`${APP_ORIGIN}/sign-up?google=failed`);
  expect(await googleAccounts(profile.sub)).toEqual([]);
  expect(await sessionsOf(owner.id)).toEqual([]);
});

it('gives a Google-only account a password sign-in through the reset', async () => {
  const profile = identity();
  await callback(profile);
  const send = vi
    .spyOn(BrevoEmailSender.prototype, 'send')
    .mockResolvedValue(undefined);
  send.mockClear();
  const server = request(app.getHttpServer());
  const password = 'Another456?';
  const signIn = () =>
    server
      .post('/api/auth/sign-in/email')
      .set('x-forwarded-for', ip())
      .send({ email: profile.email, password });
  await signIn().expect(401);

  await server
    .post('/api/auth/request-password-reset')
    .set('x-forwarded-for', ip())
    .send({ email: profile.email, redirectTo: '/reset-password' })
    .expect(200);
  await vi.waitFor(() => expect(send).toHaveBeenCalledOnce());
  const token = send.mock.calls[0]![0].text.match(
    /\/api\/auth\/reset-password\/([^?\s]+)/,
  )![1]!;
  await server
    .post('/api/auth/reset-password')
    .set('x-forwarded-for', ip())
    .send({ token, newPassword: password })
    .expect(200);

  await signIn().expect(200);
});

it('rejects other origins, missing state, direct ID tokens and the manual linking and unlinking paths without calling Google', async () => {
  const fetch = vi.fn(() => {
    throw new Error('Unexpected external request in Google test');
  });
  vi.stubGlobal('fetch', fetch);
  const http = request(app.getHttpServer());
  await http
    .post('/api/auth/sign-in/social')
    .set('origin', 'https://example.test')
    .set('x-forwarded-for', ip())
    .send({ provider: 'google' })
    .expect(403);
  await http
    .post('/api/auth/sign-in/social')
    .set('origin', APP_ORIGIN)
    .set('x-forwarded-for', ip())
    .send({ provider: 'google', idToken: { token: 'fixture' } })
    .expect(404);
  await http
    .post('/api/auth/link-social')
    .set('origin', APP_ORIGIN)
    .set('x-forwarded-for', ip())
    .send({ provider: 'google' })
    .expect(404);
  await http
    .post('/api/auth/unlink-account')
    .set('origin', APP_ORIGIN)
    .set('x-forwarded-for', ip())
    .send({ providerId: 'google' })
    .expect(404);
  const missingState = await http
    .get(WEB_CALLBACK)
    .set('x-forwarded-for', ip())
    .query({ code: 'fixture' })
    .expect(302);
  expect(missingState.headers.location).toBe(
    'http://localhost:3000/sign-in?google=failed',
  );
  const canceled = await begin();
  await canceled.client
    .get(WEB_CALLBACK)
    .set('x-forwarded-for', canceled.address)
    .query({
      state: canceled.state,
      error: 'access_denied',
      error_description: 'provider detail',
    })
    .expect('location', `${APP_ORIGIN}/sign-up?google=failed`)
    .expect(302);

  const stolen = await begin();
  const wrongBrowser = await http
    .get(WEB_CALLBACK)
    .set('x-forwarded-for', ip())
    .query({ code: 'fixture-code', state: stolen.state })
    .expect(302);
  expect(wrongBrowser.headers.location).toMatch(
    /\/sign-(in|up)\?google=failed$/,
  );
  expect(String(wrongBrowser.headers['set-cookie'] ?? '')).not.toContain(
    'session_token',
  );
  expect(fetch).not.toHaveBeenCalled();
});
