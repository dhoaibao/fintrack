import { describe, expect, it } from 'vitest';
import { rowWords } from './copy.js';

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
