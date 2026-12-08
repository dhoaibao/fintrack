import { Inject, Injectable, Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadAppOrigin, loadEmailEnv } from '../config/env.js';
import { buildNotificationEmail } from './notification-email.js';
import { APP_ORIGIN } from './email-sender.js';
import { NotificationModule } from './notification.module.js';

const ORIGIN = 'https://fintrack.test';
const DEBT_ID = 'abcdef00-0000-4000-8000-000000000001';

const JAR_ALERT = {
  type: 'jar_alert',
  bucketName: 'Thiết yếu',
  periodStart: '2026-11-01',
  periodEnd: '2026-11-30',
  spent: 15_840_000n,
  limit: 17_600_000n,
  percent: 90,
} as const;

const DEBT_DUE = {
  type: 'debt_due',
  debtId: DEBT_ID,
  debtName: 'VIB',
  kind: 'credit_card',
  dueOn: '2026-12-05',
  amount: 6_420_000n,
} as const;

describe('the email of a notification', () => {
  it('tells a jar alert in Vietnamese', () => {
    const message = buildNotificationEmail('a@example.com', JAR_ALERT, ORIGIN);

    expect(message.to).toBe('a@example.com');
    expect(message.subject).toBe('FinTrack: Lọ Thiết yếu đã dùng 90%');
    expect(message.html).toContain('Lọ Thiết yếu đã dùng 90% hạn mức</h1>');
    expect(message.text).toContain(
      'Đã chi 15.840.000 ₫ / 17.600.000 ₫ trong kỳ 01/11–30/11.',
    );
    expect(message.text).toContain('cho mục “Lọ dùng quá 85%”');
  });

  it.each([
    ['credit_card', 'Trả đủ 6.420.000 ₫ để không bị tính lãi.'],
    ['installment', 'Trả tối thiểu 6.420.000 ₫.'],
    // A Trả sau has no minimum to name (ADR-076).
    ['pay_later', 'Cần trả 6.420.000 ₫ trước hạn.'],
  ] as const)('tells what a %s asks for', (kind, words) => {
    const message = buildNotificationEmail(
      'a@example.com',
      { ...DEBT_DUE, kind },
      ORIGIN,
    );

    expect(message.subject).toBe('FinTrack: VIB đến hạn 05/12');
    expect(message.text).toContain(words);
    expect(message.html).toContain(words);
    expect(message.text).toContain('cho mục “Nhắc hạn trả nợ”');
  });

  it.each([
    [JAR_ALERT, 'Xem ngân sách', `${ORIGIN}/budget`],
    [DEBT_DUE, 'Xem khoản nợ', `${ORIGIN}/debts/${DEBT_ID}`],
  ] as const)('opens the page of a $type', (payload, label, url) => {
    const message = buildNotificationEmail('a@example.com', payload, ORIGIN);

    expect(message.html).toContain(`<img src="${ORIGIN}/icon-192.png"`);
    expect(message.html).toContain(`>${label}</a>`);
    expect(message.html.split(`href="${url}"`)).toHaveLength(3);
    expect(message.html).toContain(`>${url}</a>`);
    expect(message.text.split('\n')).toContain(url);
  });

  it.each([
    [JAR_ALERT, 'Mở trang Ngân sách của FinTrack để xem chi tiết.'],
    [DEBT_DUE, 'Trả xong, hãy ghi nhận ở trang Nợ của FinTrack.'],
  ] as const)('has no link for a $type with no origin', (payload, words) => {
    const message = buildNotificationEmail('a@example.com', payload, null);

    expect(message.html).not.toContain('<a ');
    expect(message.html).not.toContain('<img');
    expect(message.html).toContain(words);
    expect(message.text).toContain(words);
    expect(message.text).not.toMatch(/https?:|\/budget|\/debts/);
  });

  it('escapes a typed name in HTML, and keeps the subject on one line', () => {
    const message = buildNotificationEmail(
      'a@example.com',
      { ...DEBT_DUE, debtName: '<b>"x"\r\nBcc: y</b>', kind: 'personal' },
      ORIGIN,
    );

    expect(message.html).not.toContain('<b>');
    expect(message.html).toContain('<title>FinTrack: &lt;b&gt;&quot;x&quot;');
    expect(message.html).toMatch(/<h1[^>]*>&lt;b&gt;&quot;x&quot;/);
    expect(message.subject).not.toMatch(/[\r\n]/);
  });
});

describe('the email settings of the worker', () => {
  const values = {
    BREVO_API_KEY: 'a-key',
    EMAIL_FROM: 'noreply@fintrack.test',
  };

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('are there only with both values', () => {
    expect(loadEmailEnv(values)).toEqual({
      apiKey: 'a-key',
      fromEmail: 'noreply@fintrack.test',
    });
    expect(loadEmailEnv({})).toBeNull();
    expect(loadEmailEnv({ ...values, BREVO_API_KEY: ' ' })).toBeNull();
    expect(loadEmailEnv({ ...values, EMAIL_FROM: 'no' })).toBeNull();
  });

  it('give an origin only for a good BETTER_AUTH_URL', () => {
    expect(loadAppOrigin({ BETTER_AUTH_URL: ORIGIN })).toBe(ORIGIN);
    for (const bad of [undefined, '', 'fintrack.test', `${ORIGIN}/app`]) {
      expect(loadAppOrigin({ BETTER_AUTH_URL: bad })).toBeNull();
    }
  });

  it('start without an origin', async () => {
    vi.stubEnv('BETTER_AUTH_URL', '');

    @Injectable()
    class Reader {
      constructor(@Inject(APP_ORIGIN) readonly origin: string | null) {}
    }

    @Module({ imports: [NotificationModule], providers: [Reader] })
    class ReaderModule {}

    const app = await NestFactory.createApplicationContext(ReaderModule, {
      logger: false,
    });
    expect(app.get(Reader).origin).toBeNull();
    await app.close();
  });
});
