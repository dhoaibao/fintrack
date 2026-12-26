import { Inject, Injectable, Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadAppOrigin, loadEmailEnv } from '../config/env.js';
import { buildNotificationEmail } from './notification-email.js';
import { APP_ORIGIN } from './email-sender.js';
import { NotificationModule } from './notification.module.js';

const ORIGIN = 'https://fintrack.test';
const DEBT_ID = 'abcdef00-0000-4000-8000-000000000001';
// 09:00 on 28/11/2026 in Vietnam, a week before DEBT_DUE.
const NOW = new Date('2026-11-28T02:00:00Z');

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
  it('tells a jar alert as a receipt', () => {
    const message = buildNotificationEmail(
      'a@example.com',
      JAR_ALERT,
      ORIGIN,
      NOW,
    );

    expect(message.to).toBe('a@example.com');
    expect(message.subject).toBe('FinTrack: Lọ Thiết yếu đã dùng 90%');
    expect(message.html).toContain('>Cảnh báo ngân sách</p>');
    expect(message.html).toContain('>09:00, 28/11/2026</p>');
    expect(message.html).toContain('Lọ Thiết yếu đã dùng 90% hạn mức</h1>');
    expect(message.text).toContain(
      'Đã chi trong tháng: 15.840.000 ₫\nHạn mức 17.600.000 ₫ · 90% hạn mức',
    );
    expect(message.text).toContain(
      [
        'Lọ: Thiết yếu',
        'Tháng: 11/2026',
        'Hạn mức: 17.600.000 ₫',
        'Đã chi: 15.840.000 ₫',
        'Còn lại: 1.760.000 ₫',
      ].join('\n'),
    );
    expect(message.html).toContain('background-color:#fff4ec;');
    expect(message.html).toContain(
      '<td width="90%" height="6" bgcolor="#c2410c"',
    );
    expect(message.text).toContain('cho mục “Lọ dùng quá 85%”');
  });

  it.each([
    ['vi', 'Thời gian: 25/11/2026 – 24/12/2026'],
    ['en', 'Dates: 25/11/2026 – 24/12/2026'],
  ] as const)(
    'keeps the dates of an older alert that are no month, in %s',
    (language, dates) => {
      const { text } = buildNotificationEmail(
        'a@example.com',
        { ...JAR_ALERT, periodStart: '2026-11-25', periodEnd: '2026-12-24' },
        ORIGIN,
        NOW,
        language,
      );

      expect(text).toContain(dates);
      expect(text).not.toMatch(
        /trong tháng|in the month|Tháng:|Month:|Kỳ|eriod/,
      );
    },
  );

  it('tells a jar over its limit what it went over by, in danger', () => {
    const message = buildNotificationEmail(
      'a@example.com',
      { ...JAR_ALERT, spent: 19_360_000n, percent: 110 },
      ORIGIN,
      NOW,
    );

    expect(message.text).toContain('Vượt: 1.760.000 ₫');
    expect(message.text).not.toContain('Còn lại');
    expect(message.text).toContain('· 110% hạn mức');
    expect(message.html).toContain('background-color:#fee2e2;');
    expect(message.html).toContain(
      '<td width="100%" height="6" bgcolor="#b91c1c"',
    );
  });

  it('puts a jar at its limit in danger, with nothing left', () => {
    const message = buildNotificationEmail(
      'a@example.com',
      { ...JAR_ALERT, spent: JAR_ALERT.limit, percent: 100 },
      ORIGIN,
      NOW,
    );

    expect(message.text).toContain('Còn lại: 0 ₫');
    expect(message.html).toContain('bgcolor="#b91c1c"');
  });

  it.each([
    [
      'credit_card',
      'Trả đủ 6.420.000 ₫ để không bị tính lãi.',
      'Thẻ tín dụng',
      'Số tiền cần trả',
      'Cần trả',
    ],
    [
      'installment',
      'Trả tối thiểu 6.420.000 ₫.',
      'Vay trả góp',
      'Trả tối thiểu',
      'Trả tối thiểu',
    ],
    [
      'personal',
      'Trả tối thiểu 6.420.000 ₫.',
      'Vay cá nhân',
      'Trả tối thiểu',
      'Trả tối thiểu',
    ],
    // A Trả sau has no minimum to name (ADR-076).
    [
      'pay_later',
      'Cần trả 6.420.000 ₫ trước hạn.',
      'Trả sau',
      'Số tiền cần trả',
      'Cần trả',
    ],
  ] as const)(
    'tells what a %s asks for',
    (kind, words, kindName, lead, ask) => {
      const message = buildNotificationEmail(
        'a@example.com',
        { ...DEBT_DUE, kind },
        ORIGIN,
        NOW,
      );

      expect(message.subject).toBe('FinTrack: VIB đến hạn 05/12');
      expect(message.html).toContain('>Nhắc hạn trả nợ</p>');
      expect(message.text).toContain(words);
      expect(message.html).toContain(words);
      expect(message.text).toContain(
        `${lead}: 6.420.000 ₫\nHạn trả 05/12/2026 · Còn 7 ngày`,
      );
      expect(message.text).toContain(
        [
          'Khoản nợ: VIB',
          `Loại: ${kindName}`,
          'Hạn trả: 05/12/2026',
          `${ask}: 6.420.000 ₫`,
        ].join('\n'),
      );
      expect(message.html).not.toContain('height="6"');
      expect(message.text).toContain('cho mục “Nhắc hạn trả nợ”');
    },
  );

  it.each([
    // 2026-12-04 17:30 in UTC is already the due day in Vietnam.
    ['2026-12-04T17:30:00Z', 'Hạn hôm nay', '#fff4ec'],
    ['2026-12-04T16:30:00Z', 'Còn 1 ngày', '#fff4ec'],
    ['2026-12-07T03:00:00Z', 'Quá hạn 2 ngày', '#fee2e2'],
  ] as const)('marks a debt sent at %s with %s', (sent, badge, ground) => {
    const message = buildNotificationEmail(
      'a@example.com',
      DEBT_DUE,
      ORIGIN,
      new Date(sent),
    );

    expect(message.html).toContain(`>${badge}</span>`);
    expect(message.html).toContain(`background-color:${ground};`);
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
    const settings = `${ORIGIN}/settings/notifications`;
    expect(message.html).toContain(`href="${settings}"`);
    expect(message.html).toContain('>Quản lý thông báo</a>');
    expect(message.text.split('\n')).toContain(settings);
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

describe('the email of a notification in English', () => {
  /** No Vietnamese is left once the names that were passed in are gone. */
  const expectEnglish = (
    message: ReturnType<typeof buildNotificationEmail>,
    name: string,
  ) => {
    expect(message.html).toContain('<html lang="en">');
    for (const body of [message.subject, message.text, message.html]) {
      const rest = body.replaceAll(name, '');
      expect(rest).not.toMatch(/[À-ỹ]/);
      expect(rest).not.toMatch(/\b(cho|xem|trang|sau)\b/i);
    }
  };

  it('tells a jar alert, with the bucket name as stored', () => {
    const message = buildNotificationEmail(
      'a@example.com',
      JAR_ALERT,
      ORIGIN,
      NOW,
      'en',
    );

    expect(message.subject).toBe('FinTrack: Thiết yếu jar is 90% used');
    expect(message.html).toContain('>Budget alert</p>');
    expect(message.html).toContain('jar has used 90% of its limit</h1>');
    expect(message.text).toContain(
      'Spent in the month: 15.840.000 ₫\nLimit 17.600.000 ₫ · 90% of limit',
    );
    expect(message.text).toContain(
      [
        'Jar: Thiết yếu',
        'Month: 11/2026',
        'Limit: 17.600.000 ₫',
        'Spent: 15.840.000 ₫',
        'Remaining: 1.760.000 ₫',
      ].join('\n'),
    );
    expect(message.text).toContain('See the details on the Budget page.');
    expect(message.html).toContain('>View budget</a>');
    expect(message.html).toContain('>Manage notifications</a>');
    expect(message.text).toContain('for “Jar over 85% used”');
    expectEnglish(message, JAR_ALERT.bucketName);
  });

  it.each([
    [
      'credit_card',
      'Pay 6.420.000 ₫ in full to avoid interest.',
      'Credit card',
      'Amount due',
      'To pay',
    ],
    [
      'installment',
      'Pay at least 6.420.000 ₫.',
      'Installment loan',
      'Minimum payment',
      'Minimum payment',
    ],
    [
      'personal',
      'Pay at least 6.420.000 ₫.',
      'Personal loan',
      'Minimum payment',
      'Minimum payment',
    ],
    [
      'pay_later',
      'Pay 6.420.000 ₫ before the due date.',
      'Pay later',
      'Amount due',
      'To pay',
    ],
  ] as const)(
    'tells what a %s asks for',
    (kind, words, kindName, lead, ask) => {
      const message = buildNotificationEmail(
        'a@example.com',
        { ...DEBT_DUE, kind, debtName: 'Thẻ của Bảo' },
        ORIGIN,
        NOW,
        'en',
      );

      expect(message.subject).toBe('FinTrack: Thẻ của Bảo is due 05/12');
      expect(message.html).toContain('>Debt due reminder</p>');
      expect(message.text).toContain(words);
      expect(message.text).toContain(
        `${lead}: 6.420.000 ₫\nDue date 05/12/2026 · 7 days left`,
      );
      expect(message.text).toContain(
        [
          'Debt: Thẻ của Bảo',
          `Type: ${kindName}`,
          'Due date: 05/12/2026',
          `${ask}: 6.420.000 ₫`,
        ].join('\n'),
      );
      expect(message.html).toContain('>View debt</a>');
      expect(message.text).toContain('for “Debt due reminders”');
      expectEnglish(message, 'Thẻ của Bảo');
    },
  );

  it.each([
    ['2026-12-04T17:30:00Z', 'Due today'],
    ['2026-12-04T16:30:00Z', '1 day left'],
    ['2026-12-06T03:00:00Z', '1 day overdue'],
    ['2026-12-07T03:00:00Z', '2 days overdue'],
  ] as const)('marks a debt sent at %s with %s', (sent, badge) => {
    const message = buildNotificationEmail(
      'a@example.com',
      DEBT_DUE,
      ORIGIN,
      new Date(sent),
      'en',
    );

    expect(message.html).toContain(`>${badge}</span>`);
  });

  it.each([
    [JAR_ALERT, 'Open the Budget page of FinTrack to see the details.'],
    [DEBT_DUE, 'record it on the Debts page of FinTrack.'],
  ] as const)('has no link for a $type with no origin', (payload, words) => {
    const message = buildNotificationEmail(
      'a@example.com',
      payload,
      null,
      NOW,
      'en',
    );

    expect(message.html).not.toContain('<a ');
    expect(message.text).toContain(words);
    expectEnglish(message, JAR_ALERT.bucketName);
  });

  it('stays Vietnamese when asked for it or for nothing', () => {
    for (const payload of [JAR_ALERT, DEBT_DUE]) {
      expect(
        buildNotificationEmail('a@example.com', payload, ORIGIN, NOW, 'vi'),
      ).toEqual(buildNotificationEmail('a@example.com', payload, ORIGIN, NOW));
    }
  });
});
