/** For the tests of S06: debts as the API gives them, from the canvas samples. */
import type { Debt, DebtsView, DebtStrategyResult } from '@fintrack/shared';
import { id } from '../goals/test-data.js';

export { id };

export function debt(n: number, changes: Partial<Debt> = {}): Debt {
  return {
    id: id(600 + n),
    kind: 'installment',
    name: 'Vay mua xe máy',
    icon: 'vehicle',
    lender: 'FE Credit',
    walletId: null,
    principal: 30_000_000n,
    creditLimit: null,
    owed: 17_800_000n,
    aprBps: 1200,
    minPayment: 1_650_000n,
    statementDay: null,
    dueDay: 15,
    nextDueOn: '2026-12-15',
    paidThisCycle: false,
    schedule: [],
    percent: 40,
    rank: 2,
    lastPayment: null,
    ...changes,
  };
}

export const card = (changes: Partial<Debt> = {}) =>
  debt(1, {
    kind: 'credit_card',
    name: 'Thẻ tín dụng VIB',
    icon: 'card',
    lender: null,
    walletId: id(4),
    principal: null,
    creditLimit: 30_000_000n,
    owed: 6_420_000n,
    aprBps: 2800,
    minPayment: 640_000n,
    statementDay: 20,
    dueDay: 5,
    nextDueOn: '2026-12-05',
    percent: 21,
    rank: 1,
    lastPayment: { amount: 5_800_000n, date: '2026-11-04', categoryId: null },
    ...changes,
  });

export const laptop = (changes: Partial<Debt> = {}) =>
  debt(3, {
    name: 'Trả góp laptop',
    icon: 'book',
    lender: 'Thế Giới Di Động',
    principal: 12_000_000n,
    owed: 4_000_000n,
    aprBps: 0,
    minPayment: 1_000_000n,
    dueDay: 20,
    nextDueOn: '2026-12-20',
    percent: 66,
    rank: 3,
    ...changes,
  });

export const friend = (changes: Partial<Debt> = {}) =>
  debt(4, {
    kind: 'personal',
    name: 'Vay anh Tuấn',
    icon: 'gift',
    lender: null,
    principal: 2_000_000n,
    owed: 2_000_000n,
    aprBps: 0,
    minPayment: null,
    dueDay: null,
    nextDueOn: null,
    percent: 0,
    rank: 4,
    ...changes,
  });

const result = (order: Debt[], totalInterest: bigint): DebtStrategyResult => ({
  order: order.map((each) => each.id),
  debtFreeMonth: '2027-08',
  months: 9,
  totalInterest,
});

/** The four debts of S06, as Avalanche orders them. */
export function sampleView(changes: Partial<DebtsView> = {}): DebtsView {
  const debts = [card(), debt(2), laptop(), friend()];
  const [first, second, third, fourth] = debts as [Debt, Debt, Debt, Debt];
  return {
    debts,
    totals: {
      owed: 30_220_000n,
      minPayment: 3_290_000n,
      paidThisMonth: 3_290_000n,
    },
    plan: { strategy: 'avalanche', extraAmount: 500_000n },
    strategies: {
      avalanche: result(debts, 1_456_251n),
      snowball: result([fourth, third, first, second], 1_687_275n),
    },
    projection: Array.from({ length: 10 }, (_, index) => ({
      month: index < 2 ? `2026-${11 + index}` : `2027-0${index - 1}`,
      owed: (30_220_000n * BigInt(9 - index)) / 9n,
    })),
    monthsWithoutExtra: 10,
    ...changes,
  };
}

export function emptyView(): DebtsView {
  const nothing: DebtStrategyResult = {
    order: [],
    debtFreeMonth: '2026-11',
    months: 0,
    totalInterest: 0n,
  };
  return {
    debts: [],
    totals: { owed: 0n, minPayment: 0n, paidThisMonth: 0n },
    plan: { strategy: 'avalanche', extraAmount: 0n },
    strategies: { avalanche: nothing, snowball: nothing },
    projection: [{ month: '2026-11', owed: 0n }],
    monthsWithoutExtra: 0,
  };
}
