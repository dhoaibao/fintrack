/** For the tests of S05: goals as the API gives them, from the canvas samples. */
import type { Goal } from '@fintrack/shared';

export const id = (n: number) =>
  `abcdef00-0000-4000-8000-${String(n).padStart(12, '0')}`;

export function fund(changes: Partial<Goal> = {}): Goal {
  return {
    id: id(900),
    kind: 'emergency',
    name: 'Quỹ khẩn cấp',
    icon: null,
    walletId: id(3),
    saved: 52_000_000n,
    target: 87_000_000n,
    deadline: null,
    months: 6,
    percent: 59,
    auto: {
      amount: 3_200_000n,
      day: 5,
      walletId: id(1),
      enabled: true,
      nextOn: '2026-12-05',
    },
    neededPerMonth: null,
    status: null,
    projectedMonth: '2027-06',
    monthsLate: null,
    runwayTenths: 36,
    ...changes,
  };
}

export function sinking(n: number, changes: Partial<Goal> = {}): Goal {
  return {
    id: id(900 + n),
    kind: 'sinking',
    name: 'Tết 2027',
    icon: 'gift',
    walletId: id(3 + n),
    saved: 8_500_000n,
    target: 15_000_000n,
    deadline: '2027-01',
    months: null,
    percent: 56,
    auto: {
      amount: 1_500_000n,
      day: 5,
      walletId: id(1),
      enabled: true,
      nextOn: '2026-12-05',
    },
    neededPerMonth: 3_250_000n,
    status: 'behind',
    projectedMonth: '2027-04',
    monthsLate: 3,
    runwayTenths: null,
    ...changes,
  };
}
