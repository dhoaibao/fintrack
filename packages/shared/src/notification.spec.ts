import { describe, expect, it } from 'vitest';
import {
  alertingBuckets,
  amountDue,
  debtDueKey,
  inReminderWindow,
  isOverAlertShare,
  jarAlertKey,
  usedPercent,
} from './notification.js';
import type { BudgetBucketView, BudgetView } from './schemas/budget.js';
import {
  notificationPayloadSchema,
  updateNotificationSettingInputSchema,
} from './schemas/notification.js';

const ID = 'abcdef00-0000-4000-8000-000000000001';

function bucket(changes: Partial<BudgetBucketView> = {}): BudgetBucketView {
  return {
    id: ID,
    parentId: null,
    key: 'essentials',
    role: 'group',
    name: 'Thiết yếu',
    shareBps: 5500,
    limit: 17_600_000n,
    spent: 15_840_000n,
    expected: 8_800_000n,
    status: 'ahead_of_pace',
    ...changes,
  };
}

function view(
  buckets: BudgetBucketView[],
  changes: Partial<BudgetView> = {},
): BudgetView {
  return {
    plan: {
      method: 'jars',
      status: 'active',
      income: 32_000_000n,
      startDay: 1,
      revision: 1,
    },
    period: { start: '2026-11-01', end: '2026-11-30' },
    pace: { elapsedDays: 15, totalDays: 30 },
    buckets,
    mapping: [],
    unmapped: [],
    unassigned: 0n,
    spentTotal: 0n,
    setAside: 0n,
    salarySuggestion: null,
    closedAt: null,
    ...changes,
  };
}

describe('the jar alert', () => {
  it('starts only past 85 percent, to the đồng', () => {
    expect(isOverAlertShare(850n, 1000n)).toBe(false);
    expect(isOverAlertShare(851n, 1000n)).toBe(true);
    expect(isOverAlertShare(1n, 0n)).toBe(false);
    // 85% of this limit is not a whole đồng, and floats would lose it.
    const limit = 999_999_999_999_999n;
    expect(isOverAlertShare((limit * 85n) / 100n, limit)).toBe(false);
    expect(isOverAlertShare((limit * 85n) / 100n + 1n, limit)).toBe(true);
  });

  it('rounds the used share down, and caps a huge one', () => {
    expect(usedPercent(15_840_000n, 17_600_000n)).toBe(90);
    expect(usedPercent(8599n, 10_000n)).toBe(85);
    expect(usedPercent(10n ** 29n, 1n)).toBe(99_999);
  });

  it('takes the top-level paced buckets of an open active plan', () => {
    const jar = bucket();
    const envelope = bucket({ id: `${ID}-2`, parentId: ID });
    const saving = bucket({ id: `${ID}-3`, key: 'savings', status: null });
    const calm = bucket({ id: `${ID}-4`, spent: 14_960_000n });
    const empty = bucket({ id: `${ID}-5`, limit: 0n });
    const all = [jar, envelope, saving, calm, empty];

    expect(alertingBuckets(view(all))).toEqual([jar]);
    expect(alertingBuckets(view(all, { plan: null }))).toEqual([]);
    expect(
      alertingBuckets(
        view(all, { plan: { ...view([]).plan!, status: 'draft' } }),
      ),
    ).toEqual([]);
    expect(
      alertingBuckets(view(all, { closedAt: '2026-12-01T00:00:00.000Z' })),
    ).toEqual([]);
  });
});

describe('the debt reminder', () => {
  it('runs from 3 days before the due date through it', () => {
    const window = (today: string) => inReminderWindow('2026-12-05', today);
    expect(window('2026-12-01')).toBe(false);
    expect(window('2026-12-02')).toBe(true);
    expect(window('2026-12-05')).toBe(true);
    expect(window('2026-12-06')).toBe(false);
    expect(inReminderWindow('2027-01-02', '2026-12-30')).toBe(true);
  });

  it('asks a card for all it owes, and a loan for its minimum', () => {
    expect(amountDue('credit_card', 6_420_000n, 640_000n)).toBe(6_420_000n);
    expect(amountDue('installment', 17_800_000n, 1_650_000n)).toBe(1_650_000n);
    expect(amountDue('installment', 900_000n, 1_650_000n)).toBe(900_000n);
    expect(amountDue('personal', 2_000_000n, null)).toBe(2_000_000n);
  });

  it('asks a Trả sau for its next row, else its minimum, else all it owes (ADR-076)', () => {
    expect(amountDue('pay_later', 1_158_619n, null, { left: 941_700n })).toBe(
      941_700n,
    );
    expect(amountDue('pay_later', 1_158_619n, 300_000n)).toBe(300_000n);
    expect(amountDue('pay_later', 200_000n, 300_000n)).toBe(200_000n);
    expect(amountDue('pay_later', 1_158_619n, null)).toBe(1_158_619n);
  });

  it('asks a scheduled debt for what is left on its next row, capped at owed', () => {
    const row = { left: 941_700n };
    expect(amountDue('credit_card', 1_158_619n, 941_700n, row)).toBe(941_700n);
    expect(amountDue('installment', 17_800_000n, 1_650_000n, row)).toBe(
      941_700n,
    );
    expect(amountDue('credit_card', 500_000n, 941_700n, row)).toBe(500_000n);
    expect(amountDue('credit_card', 6_420_000n, 640_000n, null)).toBe(
      6_420_000n,
    );
  });
});

describe('the keys and the wire shapes', () => {
  it('keys a jar by period and a debt by due date', () => {
    expect(jarAlertKey(ID, '2026-11-01')).toBe(`${ID}:2026-11-01`);
    expect(debtDueKey(ID, '2026-12-05')).toBe(`${ID}:2026-12-05`);
  });

  it('carries money past the cap of one entry as digits', () => {
    const total = '1999999999999998';
    const payload = notificationPayloadSchema.parse({
      type: 'debt_due',
      debtId: ID,
      debtName: 'Thẻ',
      kind: 'credit_card',
      dueOn: '2026-12-05',
      amount: total,
    });

    expect(payload).toMatchObject({ amount: BigInt(total) });
    expect(notificationPayloadSchema.encode(payload)).toMatchObject({
      amount: total,
    });
  });

  it('takes both switches of a setting, and nothing else', () => {
    const parse = (value: unknown) =>
      updateNotificationSettingInputSchema.safeParse(value).success;
    expect(parse({ inApp: false, email: true })).toBe(true);
    expect(parse({ inApp: false })).toBe(false);
    expect(parse({ inApp: false, email: true, userId: ID })).toBe(false);
  });
});
