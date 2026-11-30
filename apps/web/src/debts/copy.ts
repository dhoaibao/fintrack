/** Every Vietnamese string of S06, and the words built from the figures. */
import {
  monthlyInterest,
  monthOf,
  monthsBetween,
  type Debt,
  type DebtsView,
  type DebtStrategy,
} from '@fintrack/shared';
import { money, monthText, shortMoney } from '../goals/copy.js';

export const DEBTS_COPY = {
  title: 'Nợ',
  loading: 'Đang tải khoản nợ',
  loadError: 'Không tải được khoản nợ. Vui lòng thử lại.',
  retry: 'Thử lại',
  emptyTitle: 'Chưa có khoản nợ nào',
  emptyOwner:
    'Danh sách nợ cho biết nên trả khoản nào trước và khi nào hết nợ.',
  emptyMember: 'Chủ sở hữu chưa thêm khoản nợ nào.',
  minPerMonth: 'Trả tối thiểu / tháng',
  interestLeft: 'Lãi còn phải trả',
  forecast: 'Dự kiến hết nợ',
  totalOwed: 'Tổng dư nợ',
  debtFreeRow: 'Hết nợ dự kiến',
  notYet: 'Chưa tính được',
  neverEnds:
    'Với số tiền trả hiện tại, nợ chưa trả hết được. Hãy trả thêm mỗi tháng.',
  nothingOwed: 'Bạn không còn khoản nợ nào.',
  extraTitle: 'Trả thêm mỗi tháng',
  strategyTitle: 'Chiến lược trả nợ',
  strategy: 'Chiến lược',
  inUse: 'Đang dùng',
  debtFree: 'Hết nợ',
  totalInterest: 'Tổng lãi',
  orderLabel: 'Thứ tự trả',
  listLabel: 'Các khoản nợ',
  paidOff: 'Đã trả xong',
  minAndDue: 'Tối thiểu · hạn',
  flexible: 'Linh hoạt',
  personalLoan: 'Vay cá nhân',
  owedHeading: 'Dư nợ',
  detailMin: 'Trả tối thiểu',
  detailDue: 'Ngày đến hạn',
  detailStatement: 'Ngày sao kê',
  detailLender: 'Bên cho vay',
  detailLast: 'Trả kỳ trước',
  noPayment: 'Chưa có',
  notFound: 'Không tìm thấy khoản nợ này.',
  backToList: 'Về danh sách nợ',
  back: 'Quay lại danh sách nợ',
  remindMe: 'Nhắc tôi',
} as const;

export const STRATEGIES: Record<
  DebtStrategy,
  {
    name: string;
    title: string;
    description: string;
    /** The first debt of its order, on the list and on the debt. */
    topTag: string;
    reason: string;
    phoneLead: string;
  }
> = {
  avalanche: {
    name: 'Avalanche',
    title: 'Avalanche · lãi cao trước',
    description: 'Dồn tiền dư vào khoản lãi cao nhất. Tốn ít tiền lãi nhất.',
    topTag: 'Trả trước · lãi cao nhất',
    reason: 'Lãi cao nhất.',
    phoneLead: 'Trả khoản lãi cao nhất trước.',
  },
  snowball: {
    name: 'Snowball',
    title: 'Snowball · nợ nhỏ trước',
    description:
      'Trả hết khoản nhỏ nhất trước để thấy tiến bộ sớm, có động lực.',
    topTag: 'Trả trước · nợ nhỏ nhất',
    reason: 'Dư nợ nhỏ nhất.',
    phoneLead: 'Trả khoản nhỏ nhất trước.',
  },
};

export const STRATEGY_KEYS = ['avalanche', 'snowball'] as const;

const other = (strategy: DebtStrategy): DebtStrategy =>
  strategy === 'avalanche' ? 'snowball' : 'avalanche';

/** `YYYY-MM-DD` as "05/12". */
export function dayText(day: string): string {
  const [, month, date] = day.split('-');
  return `${date}/${month}`;
}

/** 2800 basis points as "28%", and 1250 as "12,5%". */
export function aprText(aprBps: number): string {
  const rest = String(aprBps % 100)
    .padStart(2, '0')
    .replace(/0+$/, '');
  return `${Math.floor(aprBps / 100)}${rest && `,${rest}`}%`;
}

export function aprPerYear(aprBps: number): string {
  return `${aprText(aprBps)}/năm`;
}

export function subtitle(strategy: DebtStrategy): string {
  return `Trả theo chiến lược ${STRATEGIES[strategy].name} · cập nhật số dư từ sao kê mỗi tháng`;
}

export function listTitle(strategy: DebtStrategy): string {
  return `Các khoản nợ · thứ tự trả theo ${STRATEGIES[strategy].name}`;
}

export const owingOf = (debts: readonly Debt[]) =>
  debts.filter((debt) => debt.rank !== null);

export function totalHeading(count: number): string {
  return `${DEBTS_COPY.totalOwed} · ${count} khoản`;
}

/** The badge of what this month's payments took off, if they took anything. */
export function paidThisMonthText(paid: bigint): string | null {
  return paid > 0n ? `−${money(paid)} tháng này` : null;
}

/** "09/2027 · còn 10 tháng", or null when the plan never ends. */
export function forecastBadge(view: DebtsView, today: string): string | null {
  const { debtFreeMonth } = view.strategies[view.plan.strategy];
  if (debtFreeMonth === null) return null;
  const left = monthsBetween(monthOf(today), debtFreeMonth);
  return left > 0
    ? `${monthText(debtFreeMonth)} · còn ${left} tháng`
    : monthText(debtFreeMonth);
}

/** What the extra amount saves in time, with the chosen strategy. */
export function extraNote(view: DebtsView): string {
  const extra = view.plan.extraAmount;
  if (extra === 0n) return 'Trả thêm mỗi tháng giúp hết nợ sớm hơn.';
  const { months } = view.strategies[view.plan.strategy];
  if (months === null) return DEBTS_COPY.neverEnds;
  const without = view.monthsWithoutExtra;
  if (without === null) return `Thêm ${money(extra)} → trả hết được nợ`;
  return without > months
    ? `Thêm ${money(extra)} → hết nợ sớm ${without - months} tháng`
    : `Thêm ${money(extra)} chưa rút ngắn được thời gian trả`;
}

/** Which strategy costs less interest and by how much; null if unknown. */
function saving(
  view: DebtsView,
): { cheaper: DebtStrategy; amount: bigint } | 'same' | null {
  const avalanche = view.strategies.avalanche.totalInterest;
  const snowball = view.strategies.snowball.totalInterest;
  if (avalanche === null || snowball === null) return null;
  if (avalanche === snowball) return 'same';
  return avalanche < snowball
    ? { cheaper: 'avalanche', amount: snowball - avalanche }
    : { cheaper: 'snowball', amount: avalanche - snowball };
}

const SAME_INTEREST = 'Hai cách tốn tiền lãi như nhau';

export function savingLine(view: DebtsView): string | null {
  const result = saving(view);
  if (result === null) return null;
  return result === 'same'
    ? SAME_INTEREST
    : `${STRATEGIES[result.cheaper].name} tiết kiệm ${money(result.amount)} lãi`;
}

/** The phone's line: the chosen strategy, set against the other one. */
export function phoneSaving(view: DebtsView): {
  lead: string;
  /** The figure to stress, between the two parts of the sentence. */
  compare: { before: string; amount: string; after: string } | null;
} {
  const { strategy } = view.plan;
  const lead = STRATEGIES[strategy].phoneLead;
  const result = saving(view);
  if (result === null) return { lead, compare: null };
  if (result === 'same') {
    return { lead: `${lead} ${SAME_INTEREST}.`, compare: null };
  }
  const than = `So với ${STRATEGIES[other(strategy)].name},`;
  return {
    lead,
    compare: {
      before:
        result.cheaper === strategy ? `${than} tiết kiệm` : `${than} tốn thêm`,
      amount: money(result.amount),
      after: 'tiền lãi.',
    },
  };
}

/** A chip of a strategy's order; Avalanche says the rate it sorts by. */
export function orderChip(debt: Debt, strategy: DebtStrategy): string {
  return strategy === 'avalanche' && debt.aprBps > 0
    ? `${debt.name} ${aprText(debt.aprBps)}`
    : debt.name;
}

export function usedLine(debt: Debt): string {
  return debt.kind === 'credit_card'
    ? `Đã dùng ${debt.percent}% hạn mức`
    : `Đã trả ${debt.percent}%`;
}

export function detailUsedLine(debt: Debt): string {
  const whole = debt.kind === 'credit_card' ? debt.creditLimit : debt.principal;
  if (whole === null) return usedLine(debt);
  return debt.kind === 'credit_card'
    ? `${usedLine(debt)} ${money(whole)}`
    : `${usedLine(debt)} của ${money(whole)}`;
}

/** What names a debt under its title on a wide screen. */
export function sourceLine(debt: Debt): string {
  if (debt.kind === 'credit_card') {
    return debt.creditLimit === null
      ? ''
      : `Hạn mức ${shortMoney(debt.creditLimit)}`;
  }
  return debt.lender ?? DEBTS_COPY.personalLoan;
}

/** "640.000 ₫ · 05/12", with a dash and a word for what is not set. */
export function minAndDue(debt: Debt): string {
  const minimum = debt.minPayment === null ? '—' : money(debt.minPayment);
  const due =
    debt.nextDueOn === null ? DEBTS_COPY.flexible : dayText(debt.nextDueOn);
  return `${minimum} · ${due}`;
}

/** "28%/năm · hạn 05/12", the phone row's line. */
export function phoneLine(debt: Debt): string {
  if (debt.rank === null) return DEBTS_COPY.paidOff;
  const due =
    debt.nextDueOn === null ? DEBTS_COPY.flexible : dayText(debt.nextDueOn);
  return `${aprPerYear(debt.aprBps)} · hạn ${due}`;
}

export function detailHeading(debt: Debt): string {
  if (debt.rank === null) return DEBTS_COPY.paidOff;
  return debt.nextDueOn === null
    ? DEBTS_COPY.owedHeading
    : `${DEBTS_COPY.owedHeading} · hạn ${dayText(debt.nextDueOn)}`;
}

/** Why a debt has its place in the order; null once it is paid off. */
export function priorityOf(
  debt: Debt,
  strategy: DebtStrategy,
): { title: string; text: string | null } | null {
  if (debt.rank === null) return null;
  const words = STRATEGIES[strategy];
  const title = `Ưu tiên số ${debt.rank} theo ${words.name}`;
  if (debt.rank !== 1) return { title, text: null };
  const interest =
    debt.kind === 'credit_card' && debt.nextDueOn !== null
      ? monthlyInterest(debt.owed, debt.aprBps)
      : 0n;
  return {
    title,
    text:
      interest > 0n
        ? `${words.reason} Trả đủ trước ${dayText(debt.nextDueOn!)} để không mất ${money(interest)} tiền lãi.`
        : words.reason,
  };
}

/** The debt with the nearest due date that this cycle has not paid. */
export function dueDebtOf(debts: readonly Debt[]): Debt | null {
  const [first] = owingOf(debts)
    .filter((debt) => debt.nextDueOn !== null && !debt.paidThisCycle)
    .sort((a, b) => a.nextDueOn!.localeCompare(b.nextDueOn!));
  return first ?? null;
}

export function dueTitle(debt: Debt): string {
  return `${debt.name} đến hạn ${dayText(debt.nextDueOn!)}`;
}

export function dueText(debt: Debt): string {
  if (debt.kind === 'credit_card') {
    return debt.aprBps > 0
      ? `Trả đủ ${money(debt.owed)} để không bị tính lãi ${aprPerYear(debt.aprBps)}.`
      : `Trả đủ ${money(debt.owed)}.`;
  }
  if (debt.minPayment === null) return `Còn nợ ${money(debt.owed)}.`;
  const minimum = debt.minPayment < debt.owed ? debt.minPayment : debt.owed;
  return `Trả tối thiểu ${money(minimum)}.`;
}

/**
 * Up to six months of a projection, evenly apart from its first one. `at` is
 * where the month stands along the chart, from 0 to 1.
 */
export function chartMonths(
  projection: DebtsView['projection'],
): { key: string; label: string; at: number }[] {
  const last = projection.length - 1;
  const step = Math.max(1, Math.ceil(last / 5));
  return projection.flatMap(({ month }, position) =>
    position % step === 0
      ? [
          {
            key: month,
            label: `T${Number(month.slice(5))}`,
            at: last === 0 ? 0 : position / last,
          },
        ]
      : [],
  );
}
