import { describe, expect, it } from 'vitest';
import { TYPE_COPY, rowWords } from './copy.js';

const due = {
  type: 'debt_due',
  debtId: '11111111-1111-4111-8111-111111111111',
  debtName: 'Shopee SPayLater',
  dueOn: '2027-01-10',
  amount: 941_700n,
} as const;

describe('the words of a debt reminder', () => {
  it.each([
    ['credit_card', 'Trả đủ 941.700 ₫ để không bị tính lãi.'],
    ['installment', 'Trả tối thiểu 941.700 ₫.'],
    ['personal', 'Trả tối thiểu 941.700 ₫.'],
    // A Trả sau has no minimum to name (ADR-076).
    ['pay_later', 'Cần trả 941.700 ₫ trước hạn.'],
  ] as const)('tells what a %s asks for', (kind, text) => {
    expect(rowWords({ ...due, kind })).toEqual({
      title: 'Shopee SPayLater đến hạn 10/01',
      text,
    });
  });
});

describe('the words of a jar alert', () => {
  const alert = {
    type: 'jar_alert',
    bucketName: 'Thiết yếu',
    periodStart: '2026-11-01',
    periodEnd: '2026-11-30',
    spent: 15_840_000n,
    limit: 17_600_000n,
    percent: 90,
  } as const;
  // An alert of the earlier version, whose period was no calendar month.
  const older = { periodStart: '2026-11-25', periodEnd: '2026-12-24' };

  it('names the month, and keeps the dates that are no month', () => {
    expect(rowWords(alert).text).toBe(
      'Đã chi 15.840.000 ₫ / 17.600.000 ₫ trong tháng 11.',
    );
    expect(rowWords(alert, 'en').text).toBe(
      'Spent 15.840.000 ₫ / 17.600.000 ₫ in November.',
    );
    expect(rowWords({ ...alert, ...older }).text).toBe(
      'Đã chi 15.840.000 ₫ / 17.600.000 ₫ từ 25/11 đến 24/12.',
    );
    expect(rowWords({ ...alert, ...older }, 'en').text).toBe(
      'Spent 15.840.000 ₫ / 17.600.000 ₫ from 25/11 to 24/12.',
    );
  });

  it('says that the alert comes once a month', () => {
    expect(TYPE_COPY.vi.jar_alert.description).toContain('một lần mỗi tháng');
    expect(TYPE_COPY.en.jar_alert.description).toContain('once a month');
  });
});
