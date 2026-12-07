import { describe, expect, it } from 'vitest';
import {
  aprText,
  chartMonths,
  dueDebtOf,
  dueText,
  debtFreeWith,
  dueHeading,
  dueIsOverdue,
  extraShort,
  minAndDue,
  namedDueHeading,
  paidThisMonthText,
  phoneSaving,
  rowLine,
  priorityOf,
  savingLine,
  sourceLine,
  detailUsedLine,
  usedLine,
} from './copy.js';
import { card, debt, friend, laptop, sampleView } from './test-data.js';

/** The SPayLater case of ADR-074: three bills, the first on 10/01/2027. */
const scheduled = (changes: Parameters<typeof card>[0] = {}) =>
  card({
    aprBps: 0,
    owed: 1_158_619n,
    minPayment: 941_700n,
    dueDay: 10,
    nextDueOn: '2027-01-10',
    schedule: [
      { dueOn: '2027-01-10', amount: 941_700n, left: 941_700n },
      { dueOn: '2027-02-10', amount: 100_000n, left: 100_000n },
      { dueOn: '2027-03-10', amount: 116_919n, left: 116_919n },
    ],
    ...changes,
  });

describe('the words of a scheduled debt (ADR-074)', () => {
  it('says what the next row asks, not all that is owed', () => {
    expect(dueText(scheduled())).toBe('Trả 941.700 ₫ theo lịch trả.');
    // What is left on a part-paid row, and never more than is owed.
    expect(
      dueText(
        scheduled({
          schedule: [{ dueOn: '2027-01-10', amount: 941_700n, left: 441_700n }],
        }),
      ),
    ).toBe('Trả 441.700 ₫ theo lịch trả.');
    expect(
      dueText(
        scheduled({
          owed: 300_000n,
          schedule: [{ dueOn: '2027-01-10', amount: 941_700n, left: 941_700n }],
        }),
      ),
    ).toBe('Trả 300.000 ₫ theo lịch trả.');
  });

  it('falls back to the day-of-month words once every row is covered', () => {
    const covered = scheduled({
      aprBps: 2800,
      schedule: [{ dueOn: '2027-01-10', amount: 941_700n, left: 0n }],
    });
    expect(dueText(covered)).toBe(
      'Trả đủ 1.158.619 ₫ để không bị tính lãi 28%/năm.',
    );
    expect(minAndDue(covered)).toBe('941.700 · ngày 10');
  });

  it('shows the next row on the list in place of the due day', () => {
    expect(minAndDue(scheduled(), '2026-12-07')).toBe('941.700 · Kỳ tới 10/01');
    expect(rowLine(scheduled({ rank: 2 }), '2026-12-07')).toBe(
      '0%/năm · Kỳ tới 10/01',
    );
    // The first of the order keeps its place in the order.
    expect(rowLine(scheduled(), '2026-12-07')).toBe('0%/năm · ưu tiên #1');
  });

  it('calls a past row that has something left overdue', () => {
    const late = scheduled({
      nextDueOn: '2026-11-10',
      schedule: [{ dueOn: '2026-11-10', amount: 941_700n, left: 941_700n }],
    });
    expect(dueHeading(late, '2026-11-20')).toBe('Quá hạn 10/11');
    expect(namedDueHeading(late, '2026-11-20')).toBe(
      'Thẻ tín dụng VIB quá hạn 10/11',
    );
    expect(minAndDue(late, '2026-11-20')).toBe('941.700 · Quá hạn 10/11');
    expect(rowLine(late, '2026-11-20')).toBe('0%/năm · ưu tiên #1');
    expect(dueIsOverdue(late, '2026-11-20')).toBe(true);
    // On its day it is due, not past.
    expect(dueHeading(late, '2026-11-10')).toBe('Đến hạn 10/11');
    expect(dueIsOverdue(late, '2026-11-10')).toBe(false);
    expect(dueIsOverdue(card(), '2026-11-20')).toBe(false);
  });

  it('counts the days to the next row', () => {
    expect(dueHeading(scheduled(), '2026-12-07')).toBe(
      'Đến hạn 10/01 · còn 34 ngày',
    );
  });
});

describe('the words of S06', () => {
  it('writes a rate in percent', () => {
    expect([2800, 1250, 1205, 5, 0, 10_000].map(aprText)).toEqual([
      '28%',
      '12,5%',
      '12,05%',
      '0,05%',
      '0%',
      '100%',
    ]);
  });

  it('shows the badge of this month only when something was paid', () => {
    expect(paidThisMonthText(3_290_000n)).toBe('−3.290.000 ₫ tháng này');
    expect(paidThisMonthText(0n)).toBeNull();
  });

  it('counts the days to a payment, and none on its day', () => {
    expect(dueHeading(card(), '2026-11-20')).toBe(
      'Đến hạn 05/12 · còn 15 ngày',
    );
    expect(namedDueHeading(card(), '2026-12-05')).toBe(
      'Thẻ tín dụng VIB đến hạn 05/12',
    );
  });

  it('says what the extra amount saves', () => {
    const view = sampleView();
    expect(extraShort(view)).toEqual({
      text: '→ hết nợ sớm 1 tháng',
      good: true,
    });
    expect(extraShort({ ...view, monthsWithoutExtra: 9 })).toEqual({
      text: 'Chưa rút ngắn được thời gian trả',
      good: false,
    });
    expect(extraShort({ ...view, monthsWithoutExtra: null }).text).toBe(
      '→ trả hết được nợ',
    );
    expect(
      extraShort({ ...view, plan: { ...view.plan, extraAmount: 0n } }).text,
    ).toBe('Trả thêm mỗi tháng giúp hết nợ sớm hơn.');
  });

  it('simulates the month the debts would be gone with another amount', () => {
    const view = sampleView({
      debts: [friend({ owed: 3_000_000n, minPayment: 1_000_000n })],
    });
    expect(debtFreeWith(view, 0n, '2026-11-20')).toBe('2027-02');
    expect(debtFreeWith(view, 500_000n, '2026-11-20')).toBe('2027-01');
    // Nothing paid never ends.
    expect(
      debtFreeWith(sampleView({ debts: [friend()] }), 0n, '2026-11-20'),
    ).toBeNull();
  });

  it('follows the payment schedule of a debt, as the API does (ADR-075, AC-6)', () => {
    const spay = card({
      aprBps: 0,
      owed: 1_158_619n,
      minPayment: 941_700n,
      nextDueOn: '2027-01-10',
      schedule: [
        { dueOn: '2027-01-10', amount: 941_700n, left: 941_700n },
        { dueOn: '2027-02-10', amount: 100_000n, left: 100_000n },
        { dueOn: '2027-03-10', amount: 116_919n, left: 116_919n },
      ],
    });
    const view = sampleView({ debts: [spay] });

    // Three bills end in March; the minimum alone would end in January.
    expect(debtFreeWith(view, 0n, '2026-12-07')).toBe('2027-03');
    expect(
      debtFreeWith(
        sampleView({ debts: [{ ...spay, schedule: [] }] }),
        0n,
        '2026-12-07',
      ),
    ).toBe('2027-02');
    // The extra does not pay a scheduled debt's rows early.
    expect(debtFreeWith(view, 500_000n, '2026-12-07')).toBe('2027-03');
  });

  it('compares the interest of the two strategies', () => {
    const view = sampleView();
    expect(savingLine(view)).toBe('Avalanche tiết kiệm 231.024 ₫ tiền lãi');
    expect(phoneSaving(view).compare).toEqual({
      before: 'So với Snowball, tiết kiệm',
      amount: '231.024 ₫',
      after: 'tiền lãi.',
    });
    const snowball = {
      ...view,
      plan: { ...view.plan, strategy: 'snowball' as const },
    };
    expect(phoneSaving(snowball).compare!.before).toBe(
      'So với Avalanche, tốn thêm',
    );

    const same = {
      ...view,
      strategies: {
        ...view.strategies,
        snowball: view.strategies.avalanche,
      },
    };
    expect(savingLine(same)).toBe('Hai cách tốn tiền lãi như nhau');
    expect(phoneSaving(same).lead).toContain('như nhau');

    const endless = {
      ...view,
      strategies: {
        ...view.strategies,
        snowball: { ...view.strategies.snowball, totalInterest: null },
      },
    };
    expect(savingLine(endless)).toBeNull();
    expect(phoneSaving(endless).compare).toBeNull();
  });

  it('names a debt and what it asks each month', () => {
    expect(sourceLine(card())).toBe('Thẻ tín dụng · hạn mức 30 tr');
    expect(sourceLine(debt(2))).toBe('Trả góp · FE Credit');
    expect(sourceLine(friend())).toBe('Vay cá nhân');
    expect(minAndDue(card())).toBe('640.000 · ngày 5');
    expect(minAndDue(friend())).toBe('— · Linh hoạt');
    expect([card(), debt(2), friend()].map((each) => rowLine(each))).toEqual([
      '28%/năm · ưu tiên #1',
      '12%/năm · hạn ngày 15',
      '0%/năm · linh hoạt',
    ]);
  });

  it('picks the nearest due date that is not paid yet', () => {
    const debts = [card(), debt(2), laptop(), friend()];
    expect(dueDebtOf(debts)!.name).toBe('Thẻ tín dụng VIB');
    expect(dueDebtOf([card({ paidThisCycle: true }), debt(2)])!.name).toBe(
      'Vay mua xe máy',
    );
    expect(dueDebtOf([friend(), card({ rank: null, owed: 0n })])).toBeNull();
  });

  it('says what the due debt asks, by its kind', () => {
    expect(dueText(card())).toBe(
      'Trả đủ 6.420.000 ₫ để không bị tính lãi 28%/năm.',
    );
    expect(dueText(card({ aprBps: 0 }))).toBe('Trả đủ 6.420.000 ₫.');
    expect(dueText(debt(2))).toBe('Trả tối thiểu 1.650.000 ₫.');
    expect(dueText(debt(2, { owed: 900_000n }))).toBe(
      'Trả tối thiểu 900.000 ₫.',
    );
    expect(dueText(friend({ nextDueOn: '2026-12-01' }))).toBe(
      'Còn nợ 2.000.000 ₫.',
    );
  });

  it('explains the place of a debt in the order', () => {
    expect(priorityOf(card(), 'avalanche')).toEqual({
      title: 'Ưu tiên số 1 theo Avalanche',
      text: 'Lãi cao nhất. Trả đủ trước 05/12 để không mất 149.800 ₫ tiền lãi.',
    });
    expect(priorityOf(friend({ rank: 1 }), 'snowball')).toEqual({
      title: 'Ưu tiên số 1 theo Snowball',
      text: 'Dư nợ nhỏ nhất.',
    });
    expect(priorityOf(debt(2), 'avalanche')).toEqual({
      title: 'Ưu tiên số 2 theo Avalanche',
      text: null,
    });
    expect(priorityOf(card({ rank: null }), 'avalanche')).toBeNull();
  });

  it('leaves out the highest rate for a first debt that has none (AC-8)', () => {
    const free = card({ aprBps: 0 });
    expect(priorityOf(free, 'avalanche')).toEqual({
      title: 'Ưu tiên số 1 theo Avalanche',
      text: null,
    });
    // Snowball ranks by size, so its reason stands at 0%.
    expect(priorityOf(free, 'snowball')?.text).toBe('Dư nợ nhỏ nhất.');
    // With interest the Avalanche reason stands.
    expect(priorityOf(card({ aprBps: 100 }), 'avalanche')?.text).toContain(
      'Lãi cao nhất.',
    );
  });

  it('gives a Trả sau with a rate the interest it can avoid (ADR-078)', () => {
    const later = (changes: Parameters<typeof card>[0] = {}) =>
      card({ kind: 'pay_later', creditLimit: null, ...changes });
    expect(priorityOf(later(), 'avalanche')).toEqual({
      title: 'Ưu tiên số 1 theo Avalanche',
      text: 'Lãi cao nhất. Trả đủ trước 05/12 để không mất 149.800 ₫ tiền lãi.',
    });
    // At 0% there is nothing to avoid.
    expect(priorityOf(later({ aprBps: 0 }), 'avalanche')?.text).toBeNull();
    expect(priorityOf(later({ aprBps: 0 }), 'snowball')?.text).toBe(
      'Dư nợ nhỏ nhất.',
    );
    // Without a due date there is no day to name.
    expect(priorityOf(later({ nextDueOn: null }), 'snowball')?.text).toBe(
      'Dư nợ nhỏ nhất.',
    );
  });

  it('labels up to six months, evenly apart from the first', () => {
    const months = (count: number) =>
      Array.from({ length: count }, (_, index) => ({
        month: `${2026 + Math.floor((10 + index) / 12)}-${String(((10 + index) % 12) + 1).padStart(2, '0')}`,
        owed: 0n,
      }));
    const labels = (count: number) =>
      chartMonths(months(count)).map((month) => month.label);

    expect(labels(11)).toEqual(['T11', 'T1', 'T3', 'T5', 'T7', 'T9']);
    expect(labels(3)).toEqual(['T11', 'T12', 'T1']);
    expect(labels(1)).toEqual(['T11']);
    expect(labels(10)).toEqual(['T11', 'T1', 'T3', 'T5', 'T7']);
    expect(labels(61)).toHaveLength(6);
    expect(chartMonths(months(10)).map((month) => month.at)).toEqual([
      0,
      2 / 9,
      4 / 9,
      6 / 9,
      8 / 9,
    ]);
  });
});

describe('the words of a Trả sau (ADR-076)', () => {
  const later = (changes: Parameters<typeof card>[0] = {}) =>
    card({
      kind: 'pay_later',
      name: 'Shopee SPayLater',
      creditLimit: null,
      owed: 1_158_619n,
      aprBps: 0,
      minPayment: null,
      statementDay: null,
      dueDay: null,
      nextDueOn: null,
      percent: 0,
      ...changes,
    });

  it('has no share without a limit, and a card share with one', () => {
    expect(usedLine(later())).toBe('—');
    expect(detailUsedLine(later())).toBe('—');
    expect(sourceLine(later())).toBe('Trả sau');
    const limited = later({ creditLimit: 20_000_000n, percent: 5 });
    expect(usedLine(limited)).toBe('Đã dùng 5% hạn mức');
    expect(detailUsedLine(limited)).toBe('Đã dùng 5% hạn mức 20.000.000 ₫');
    expect(sourceLine(limited)).toBe('Trả sau · hạn mức 20 tr');
  });

  it('asks for its minimum, or all it owes, before the due date', () => {
    expect(dueText(later({ dueDay: 10, nextDueOn: '2026-12-10' }))).toBe(
      'Cần trả 1.158.619 ₫ trước hạn.',
    );
    expect(
      dueText(
        later({ minPayment: 300_000n, dueDay: 10, nextDueOn: '2026-12-10' }),
      ),
    ).toBe('Cần trả 300.000 ₫ trước hạn.');
  });

  it('keeps the words of a card', () => {
    expect(usedLine(card())).toBe('Đã dùng 21% hạn mức');
    expect(sourceLine(card())).toBe('Thẻ tín dụng · hạn mức 30 tr');
  });
});
