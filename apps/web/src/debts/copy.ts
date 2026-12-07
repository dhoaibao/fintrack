/** Every Vietnamese string of S06, and the words built from the figures. */
import {
  amountDue,
  formatVnd,
  isWalletDebt,
  monthlyInterest,
  nextScheduleRow,
  simulatedDebtOf,
  simulateDebts,
  type Debt,
  type DebtScheduleRow,
  type DebtsView,
  type DebtStrategy,
} from '@fintrack/shared';
import { money, monthText, shortMoney } from '../goals/copy.js';

export const DEBTS_COPY = {
  title: 'Nợ',
  loading: 'Đang tải khoản nợ',
  loadError: 'Không tải được khoản nợ. Vui lòng thử lại.',
  retry: 'Thử lại',
  emptyMember: 'Chủ sở hữu chưa thêm khoản nợ nào.',
  minPerMonth: 'Trả tối thiểu / tháng',
  interestLeft: 'Lãi còn phải trả',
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
  detailBillDay: 'Ngày phát hành hóa đơn',
  detailLender: 'Bên cho vay',
  detailLast: 'Trả kỳ trước',
  noPayment: 'Chưa có',
  notFound: 'Không tìm thấy khoản nợ này.',
  backToList: 'Về danh sách nợ',
  back: 'Quay lại danh sách nợ',
  remindMe: 'Nhắc tôi',
} as const;

/** The words of a debt's payment schedule (ADR-074). */
export const SCHEDULE_COPY = {
  title: 'Lịch trả',
  empty: 'Chưa có lịch trả',
  edit: 'Sửa lịch',
  left: (amount: bigint) => `Còn ${money(amount)}`,
  paid: 'Đã trả đủ',
  overdue: 'Quá hạn',
  next: 'Kỳ tới',
  line: (n: number) => `Kỳ ${n}`,
  editTitle: (name: string) => `Sửa lịch trả · ${name}`,
  description: 'Mỗi dòng là một ngày và số tiền cần trả',
  date: 'Ngày trả',
  amount: 'Số tiền',
  addRow: 'Thêm kỳ',
  removeRow: 'Xóa kỳ',
  counter: (count: number, max: number) => `${count} / ${max}`,
  cap: 'Tối đa 24 kỳ.',
  save: 'Lưu lịch',
  saved: 'Đã lưu lịch trả',
  dateTaken: 'Ngày này đã có trong lịch.',
  datePast: 'Chọn ngày từ hôm nay trở đi.',
  dateEmpty: 'Chọn ngày.',
  amountError: 'Số tiền phải lớn hơn 0.',
} as const;

/** The words of "Mua trả sau" (ADR-077). */
export const PURCHASE_COPY = {
  open: 'Mua trả sau',
  title: (name: string) => `Mua trả sau · ${name}`,
  description: 'Ghi món mua và thêm các kỳ trả vào lịch',
  item: 'Tên món',
  category: 'Danh mục',
  categoryEmpty: 'Chọn danh mục',
  price: 'Giá món',
  completedOn: 'Ngày hoàn thành đơn',
  completedHint:
    'Ngày bấm Đã nhận được hàng, hoặc 3 ngày sau khi giao thành công.',
  count: 'Số kỳ',
  countOption: (count: number) => `${count} kỳ`,
  noBillDay: 'Chọn ngày phát hành hóa đơn ở Sửa khoản nợ để tự tính ngày.',
  total: 'Tổng các kỳ',
  fee: 'Phí trả góp',
  feeCategory: 'Danh mục phí',
  feeCategoryName: 'Phí trả góp',
  belowPrice: 'Tổng các kỳ phải ít nhất bằng giá món.',
  // The form already holds a sum below the price and the allowed counts, so a
  // refusal it gets on the installments is one of the server's caps.
  overCap:
    'Không thêm được các kỳ vào lịch: lịch tối đa 24 kỳ, mỗi kỳ và phí không vượt số tiền tối đa.',
  dateTaken: 'Ngày này đã có trong đơn.',
  completedLater: 'Chọn ngày từ hôm nay trở về trước.',
  itemError: 'Nhập tên món, tối đa 80 ký tự.',
  categoryError: 'Chọn danh mục chi.',
  priceError: 'Nhập giá món lớn hơn 0.',
  save: 'Lưu',
  saved: 'Đã ghi khoản mua trả sau',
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
    description: 'Trả hết khoản nhỏ nhất trước để có động lực.',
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

export const owingOf = (debts: readonly Debt[]) =>
  debts.filter((debt) => debt.rank !== null);

export function totalHeading(count: number): string {
  return `${DEBTS_COPY.totalOwed} · ${count} khoản`;
}

/** The badge of what this month's payments took off, if they took anything. */
export function paidThisMonthText(paid: bigint): string | null {
  return paid > 0n ? `−${money(paid)} tháng này` : null;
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
    : `${STRATEGIES[result.cheaper].name} tiết kiệm ${money(result.amount)} tiền lãi`;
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

/** A chip of a strategy's order: its place and its name. */
export function orderChip(debt: Debt, place: number): string {
  return `${place}. ${debt.name}`;
}

/** A Trả sau with no limit has no share to show (ADR-076). */
export function hasShare(debt: Debt): boolean {
  return !(debt.kind === 'pay_later' && debt.creditLimit === null);
}

export function usedLine(debt: Debt): string {
  if (!hasShare(debt)) return '—';
  return isWalletDebt(debt.kind)
    ? `Đã dùng ${debt.percent}% hạn mức`
    : `Đã trả ${debt.percent}%`;
}

export function detailUsedLine(debt: Debt): string {
  const whole = isWalletDebt(debt.kind) ? debt.creditLimit : debt.principal;
  if (whole === null) return usedLine(debt);
  return isWalletDebt(debt.kind)
    ? `${usedLine(debt)} ${money(whole)}`
    : `${usedLine(debt)} của ${money(whole)}`;
}

/** What names a debt under its title: its kind, and its limit or lender. */
export function sourceLine(debt: Debt): string {
  if (isWalletDebt(debt.kind)) {
    const kind = debt.kind === 'pay_later' ? 'Trả sau' : 'Thẻ tín dụng';
    return debt.creditLimit === null
      ? kind
      : `${kind} · hạn mức ${shortMoney(debt.creditLimit)}`;
  }
  const kind =
    debt.kind === 'installment' ? 'Trả góp' : DEBTS_COPY.personalLoan;
  return debt.lender === null ? kind : `${kind} · ${debt.lender}`;
}

/** `YYYY-MM-DD` as "10/01/2027". */
export function fullDateText(day: string): string {
  const [year, month, date] = day.split('-');
  return `${date}/${month}/${year}`;
}

/** The next schedule row with something left (ADR-074); null with none. */
export function nextRowOf(debt: Debt): DebtScheduleRow | null {
  return nextScheduleRow(debt.schedule);
}

/** A schedule row that is past and still has something left. */
export function isOverdue(row: DebtScheduleRow, today: string): boolean {
  return row.left > 0n && row.dueOn < today;
}

/** "Kỳ tới 10/01", or "Quá hạn 10/01" for a row that is past. */
export function nextRowText(row: DebtScheduleRow, today?: string): string {
  const word =
    today !== undefined && isOverdue(row, today)
      ? SCHEDULE_COPY.overdue
      : SCHEDULE_COPY.next;
  return `${word} ${dayText(row.dueOn)}`;
}

/** "Quá hạn 10/01" when the next row of `debt` is past; null otherwise. */
export function overdueTextOf(debt: Debt, today: string): string | null {
  const next = nextRowOf(debt);
  return next && isOverdue(next, today) ? nextRowText(next, today) : null;
}

/**
 * "640.000 · ngày 5", with a dash and a word for what is not set; a debt with
 * a schedule says its next row.
 */
export function minAndDue(debt: Debt, today?: string): string {
  const minimum = debt.minPayment === null ? '—' : formatVnd(debt.minPayment);
  const next = nextRowOf(debt);
  const due = next
    ? nextRowText(next, today)
    : debt.dueDay === null
      ? DEBTS_COPY.flexible
      : `ngày ${debt.dueDay}`;
  return `${minimum} · ${due}`;
}

/** "28%/năm · ưu tiên #1", the line of a tile and of a row. */
export function rowLine(debt: Debt, today?: string): string {
  if (debt.rank === null) return DEBTS_COPY.paidOff;
  const next = nextRowOf(debt);
  const rest =
    debt.rank === 1
      ? 'ưu tiên #1'
      : next
        ? nextRowText(next, today)
        : debt.dueDay === null
          ? 'linh hoạt'
          : `hạn ngày ${debt.dueDay}`;
  return `${aprPerYear(debt.aprBps)} · ${rest}`;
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
  // A card or a Trả sau cleared by its due date is charged no interest
  // (ADR-078).
  const interest =
    isWalletDebt(debt.kind) && debt.nextDueOn !== null
      ? monthlyInterest(debt.owed, debt.aprBps)
      : 0n;
  // A debt with no interest is not first for its rate (ADR-074).
  const reason =
    strategy === 'avalanche' && debt.aprBps === 0 ? null : words.reason;
  return {
    title,
    text:
      interest > 0n
        ? `${words.reason} Trả đủ trước ${dayText(debt.nextDueOn!)} để không mất ${money(interest)} tiền lãi.`
        : reason,
  };
}

/** The debt with the nearest due date that this cycle has not paid. */
export function dueDebtOf(debts: readonly Debt[]): Debt | null {
  const [first] = owingOf(debts)
    .filter((debt) => debt.nextDueOn !== null && !debt.paidThisCycle)
    .sort((a, b) => a.nextDueOn!.localeCompare(b.nextDueOn!));
  return first ?? null;
}

export function dueText(debt: Debt): string {
  const next = nextRowOf(debt);
  if (next) {
    return `Trả ${money(amountDue(debt.kind, debt.owed, debt.minPayment, next))} theo lịch trả.`;
  }
  if (debt.kind === 'credit_card') {
    return debt.aprBps > 0
      ? `Trả đủ ${money(debt.owed)} để không bị tính lãi ${aprPerYear(debt.aprBps)}.`
      : `Trả đủ ${money(debt.owed)}.`;
  }
  if (debt.kind === 'pay_later') {
    return `Cần trả ${money(amountDue(debt.kind, debt.owed, debt.minPayment))} trước hạn.`;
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

// The words of S06 as redesigned (ADR-053).

export const DEBTS_PAGE = {
  loadingText: 'Đang tải…',
  search: 'Tìm kiếm',
  emptyLine: 'Chưa có khoản nợ nào',
  emptyTitle: 'Không có khoản nợ nào',
  emptyWide:
    'Thêm thẻ tín dụng hoặc khoản vay để FinTrack nhắc hạn trả và gợi ý thứ tự trả có lợi nhất.',
  emptyPhone: 'Thêm thẻ tín dụng hoặc khoản vay để được nhắc hạn trả.',
  changeExtra: 'Đổi số tiền',
  edit: 'Sửa',
  order: 'Thứ tự:',
  columns: ['#', 'Khoản nợ', 'Lãi suất', 'Tiến độ', 'Kỳ này', 'Dư nợ'],
  perYear: '/năm',
} as const;

export function listLine(strategy: DebtStrategy): string {
  return `Thứ tự trả theo ${STRATEGIES[strategy].name}`;
}

function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);
}

/** "đến hạn 19/12 · còn 3 ngày"; on the day itself it counts none. */
export function dueHeading(debt: Debt, today: string): string {
  const next = nextRowOf(debt);
  if (next && isOverdue(next, today)) {
    return `${SCHEDULE_COPY.overdue} ${dayText(next.dueOn)}`;
  }
  const day = `Đến hạn ${dayText(debt.nextDueOn!)}`;
  const left = daysBetween(today, debt.nextDueOn!);
  return left > 0 ? `${day} · còn ${left} ngày` : day;
}

export function namedDueHeading(debt: Debt, today: string): string {
  const heading = dueHeading(debt, today);
  return `${debt.name} ${heading.charAt(0).toLowerCase()}${heading.slice(1)}`;
}

/** Whether the next payment of a debt is a schedule row that is past. */
export function dueIsOverdue(debt: Debt, today: string): boolean {
  const next = nextRowOf(debt);
  return next !== null && isOverdue(next, today);
}

/** What the extra amount saves, in the few words of its card. */
export function extraShort(view: DebtsView): { text: string; good: boolean } {
  const plain = (text: string) => ({ text, good: false });
  if (view.plan.extraAmount === 0n) {
    return plain('Trả thêm mỗi tháng giúp hết nợ sớm hơn.');
  }
  const { months } = view.strategies[view.plan.strategy];
  if (months === null) return plain(DEBTS_COPY.neverEnds);
  const without = view.monthsWithoutExtra;
  if (without === null) return { text: '→ trả hết được nợ', good: true };
  return without > months
    ? { text: `→ hết nợ sớm ${without - months} tháng`, good: true }
    : plain('Chưa rút ngắn được thời gian trả');
}

export function debtFreeText(month: string | null): string {
  return month === null ? DEBTS_COPY.notYet : monthText(month);
}

/**
 * The month the debts would be gone with another extra amount, by the
 * simulation that the API itself runs over them.
 */
export function debtFreeWith(
  view: DebtsView,
  extra: bigint,
  today: string,
): string | null {
  return simulateDebts({
    // The view holds them in the order of the strategy, ties by creation,
    // which a stable sort by the same strategy keeps.
    debts: view.debts.map(simulatedDebtOf),
    strategy: view.plan.strategy,
    extra,
    today,
  }).debtFreeMonth;
}
