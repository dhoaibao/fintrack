import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import request from 'supertest';
import { expect, vi } from 'vitest';
import { users } from '../../../src/auth/auth.schema.js';
import type { Db } from '../../../src/database/types.js';
import { BrevoEmailSender } from '../../../src/notification/brevo-email-sender.js';

function extractVerificationPath(text: string): string {
  const match = text.match(/https?:\/\/[^\s]+\/api\/auth\/verify-email[^\s]*/);
  if (!match) {
    throw new Error('Verification link not found in email text');
  }
  const url = new URL(match[0]);
  return `${url.pathname}${url.search}`;
}

export function createIpAllocator(prefix: string, startOctet = 10) {
  let octet = startOctet;
  return () => {
    octet += 1;
    return `${prefix}.${octet}`;
  };
}

export async function signUpAndSignIn(options: {
  app: INestApplication;
  db: Db;
  name: string;
  ip: string;
  language?: 'vi' | 'en';
}) {
  const { app, db, name, ip, language } = options;
  const sendSpy = vi
    .spyOn(BrevoEmailSender.prototype, 'send')
    .mockResolvedValue(undefined);
  sendSpy.mockClear();

  const email = `user-${randomUUID()}@example.test`;
  const password = 'Password123!';

  const signUp = await request(app.getHttpServer())
    .post('/api/auth/sign-up/email')
    .set('x-forwarded-for', ip)
    .send({ name, email, password, language });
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
