import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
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
import { createApp } from '../../src/bootstrap.js';
import { BrevoEmailSender } from '../../src/notification/brevo-email-sender.js';

function extractVerificationUrl(text: string): URL {
  const match = text.match(/https?:\/\/[^\s]+\/api\/auth\/verify-email[^\s]*/);
  if (!match) {
    throw new Error('Verification link not found in email text');
  }
  return new URL(match[0]);
}

describe('Auth origin and callbackURL checks', () => {
  let app: INestApplication;
  let nextIpOctet = 200;

  const uniqueIp = () => {
    nextIpOctet += 1;
    return `198.51.100.${nextIpOctet}`;
  };

  beforeAll(async () => {
    app = await createApp(AppModule, { logger: false });
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('allows sign-up from a trusted Vite origin and redirects email verification back to the web callbackURL', async () => {
    const sendSpy = vi
      .spyOn(BrevoEmailSender.prototype, 'send')
      .mockResolvedValue(undefined);
    const ip = uniqueIp();
    const email = `origin-ok-${randomUUID()}@example.test`;
    const callbackURL = 'http://127.0.0.1:5173/verify-email';

    const signUp = await request(app.getHttpServer())
      .post('/api/auth/sign-up/email')
      .set('x-forwarded-for', ip)
      .set('origin', 'http://127.0.0.1:5173')
      .set('sec-fetch-site', 'same-origin')
      .send({
        name: 'Bảo',
        email,
        password: 'Password123!',
        callbackURL,
      });

    expect(signUp.status).toBe(200);
    expect(sendSpy).toHaveBeenCalledOnce();
    const verifyUrl = extractVerificationUrl(sendSpy.mock.calls[0]![0].text);
    expect(verifyUrl.searchParams.get('callbackURL')).toBe(callbackURL);

    const verified = await request(app.getHttpServer())
      .get(`${verifyUrl.pathname}${verifyUrl.search}`)
      .set('x-forwarded-for', ip);
    expect(verified.status).toBe(302);
    expect(verified.headers.location).toBe(callbackURL);
    expect(verified.headers['set-cookie']).toBeDefined();
  });

  it('rejects sign-up from an untrusted Origin with 403 INVALID_ORIGIN', async () => {
    const sendSpy = vi
      .spyOn(BrevoEmailSender.prototype, 'send')
      .mockResolvedValue(undefined);

    const signUp = await request(app.getHttpServer())
      .post('/api/auth/sign-up/email')
      .set('x-forwarded-for', uniqueIp())
      .set('origin', 'http://evil.example')
      .set('sec-fetch-site', 'cross-site')
      .send({
        name: 'Bảo',
        email: `origin-bad-${randomUUID()}@example.test`,
        password: 'Password123!',
        callbackURL: 'http://127.0.0.1:5173/verify-email',
      });

    expect(signUp.status).toBe(403);
    expect(signUp.body.code).toBe('INVALID_ORIGIN');
    expect(sendSpy).not.toHaveBeenCalled();
  });

  it('rejects sign-up with an untrusted callbackURL with 403', async () => {
    const sendSpy = vi
      .spyOn(BrevoEmailSender.prototype, 'send')
      .mockResolvedValue(undefined);

    const signUp = await request(app.getHttpServer())
      .post('/api/auth/sign-up/email')
      .set('x-forwarded-for', uniqueIp())
      .set('origin', 'http://127.0.0.1:5173')
      .set('sec-fetch-site', 'same-origin')
      .send({
        name: 'Bảo',
        email: `callback-bad-${randomUUID()}@example.test`,
        password: 'Password123!',
        callbackURL: 'http://evil.example/verify-email',
      });

    expect(signUp.status).toBe(403);
    expect(sendSpy).not.toHaveBeenCalled();
  });

  it('does not enable credentialed CORS on API routes for trusted origins', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/health')
      .set('origin', 'http://127.0.0.1:5173');

    expect(res.status).toBe(200);
    expect(res.headers['access-control-allow-credentials']).toBeUndefined();
  });
});
