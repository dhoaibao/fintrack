import { describe, expect, it } from 'vitest';
import { loadEmailEnv } from '../config/env.js';
import { buildNotificationEmail } from './notification-email.js';

describe('the email of a notification', () => {
  it('tells a jar alert in Vietnamese', () => {
    const message = buildNotificationEmail('a@example.com', {
      type: 'jar_alert',
      bucketName: 'Thiết yếu',
      periodStart: '2026-11-01',
      periodEnd: '2026-11-30',
      spent: 15_840_000n,
      limit: 17_600_000n,
      percent: 90,
    });

    expect(message.to).toBe('a@example.com');
    expect(message.subject).toBe('FinTrack: Lọ Thiết yếu đã dùng 90%');
    expect(message.text).toContain(
      'Đã chi 15.840.000 ₫ / 17.600.000 ₫ trong kỳ 01/11–30/11.',
    );
  });

  it.each([
    ['credit_card', 'Trả đủ 6.420.000 ₫ để không bị tính lãi.'],
    ['installment', 'Trả tối thiểu 6.420.000 ₫.'],
  ] as const)('tells what a %s asks for', (kind, words) => {
    const message = buildNotificationEmail('a@example.com', {
      type: 'debt_due',
      debtId: 'abcdef00-0000-4000-8000-000000000001',
      debtName: 'VIB',
      kind,
      dueOn: '2026-12-05',
      amount: 6_420_000n,
    });

    expect(message.subject).toBe('FinTrack: VIB đến hạn 05/12');
    expect(message.text).toContain(words);
    expect(message.html).toContain(words);
  });

  it('escapes a typed name in HTML, and keeps the subject on one line', () => {
    const message = buildNotificationEmail('a@example.com', {
      type: 'debt_due',
      debtId: 'abcdef00-0000-4000-8000-000000000001',
      debtName: '<a href="x">\r\nBcc: y</a>',
      kind: 'personal',
      dueOn: '2026-12-05',
      amount: 1n,
    });

    expect(message.html).not.toContain('<a href');
    expect(message.html).toContain('&lt;a href=&quot;x&quot;&gt;');
    expect(message.subject).not.toMatch(/[\r\n]/);
  });
});

describe('the email settings of the worker', () => {
  const values = {
    BREVO_API_KEY: 'a-key',
    EMAIL_FROM: 'noreply@fintrack.test',
  };

  it('are there only with both values', () => {
    expect(loadEmailEnv(values)).toEqual({
      apiKey: 'a-key',
      fromEmail: 'noreply@fintrack.test',
    });
    expect(loadEmailEnv({})).toBeNull();
    expect(loadEmailEnv({ ...values, BREVO_API_KEY: ' ' })).toBeNull();
    expect(loadEmailEnv({ ...values, EMAIL_FROM: 'no' })).toBeNull();
  });
});
