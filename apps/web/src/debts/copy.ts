/** Every string of S06, and the words built from the figures. */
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
  type Language,
} from '@fintrack/shared';
import { defineCopy } from '@fintrack/ui';
import { money, monthText, shortMoney } from '../goals/copy.js';
import { formatShortMonth } from '../lib/date.js';

export const DEBTS_COPY = defineCopy(
  {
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
  },
  {
    title: 'Debts',
    loading: 'Loading debts',
    loadError: "Couldn't load debts. Please try again.",
    retry: 'Try again',
    emptyMember: 'The owner has not added any debts yet.',
    minPerMonth: 'Minimum / month',
    interestLeft: 'Interest left to pay',
    totalOwed: 'Total balance owed',
    debtFreeRow: 'Expected debt-free',
    notYet: 'Not counted yet',
    neverEnds:
      'At the current payments, the debts are never paid off. Pay more each month.',
    nothingOwed: 'You have no debts left.',
    extraTitle: 'Extra payment each month',
    strategyTitle: 'Payoff strategy',
    strategy: 'Strategy',
    inUse: 'In use',
    debtFree: 'Debt-free',
    totalInterest: 'Total interest',
    listLabel: 'Debt list',
    paidOff: 'Paid off',
    minAndDue: 'Minimum · due',
    flexible: 'Flexible',
    personalLoan: 'Personal loan',
    owedHeading: 'Balance owed',
    detailMin: 'Minimum payment',
    detailDue: 'Due date',
    detailStatement: 'Statement day',
    detailBillDay: 'Bill issue day',
    detailLender: 'Lender',
    detailLast: 'Last payment',
    noPayment: 'None yet',
    notFound: 'This debt was not found.',
    backToList: 'Back to the debt list',
    back: 'Go back to the debt list',
    remindMe: 'Remind me',
  },
);

/** The words of a debt's payment schedule (ADR-074). */
export const SCHEDULE_COPY = defineCopy(
  {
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
  },
  {
    title: 'Payment schedule',
    empty: 'No payment schedule yet',
    edit: 'Edit schedule',
    left: (amount) => `${money(amount)} left`,
    paid: 'Paid in full',
    overdue: 'Overdue',
    next: 'Next period',
    line: (n) => `Period ${n}`,
    editTitle: (name) => `Edit payment schedule · ${name}`,
    description: 'Each line is a date and the amount to pay',
    date: 'Payment date',
    amount: 'Amount',
    addRow: 'Add period',
    removeRow: 'Remove period',
    counter: (count, max) => `${count} / ${max}`,
    cap: 'At most 24 periods.',
    save: 'Save schedule',
    saved: 'Payment schedule saved',
    dateTaken: 'This date is already in the schedule.',
    datePast: 'Choose today or a later date.',
    dateEmpty: 'Choose a date.',
    amountError: 'The amount must be greater than 0.',
  },
);

/** The words of "Mua trả sau" (ADR-077). */
export const PURCHASE_COPY = defineCopy(
  {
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
  },
  {
    open: 'Pay later purchase',
    title: (name) => `Pay later purchase · ${name}`,
    description: 'Record the purchase and add its periods to the schedule',
    item: 'Item name',
    category: 'Category',
    categoryEmpty: 'Choose a category',
    price: 'Item price',
    completedOn: 'Order completion date',
    completedHint:
      'The day you confirmed receiving the item, or 3 days after delivery.',
    count: 'Number of periods',
    countOption: (count) => `${count} ${count === 1 ? 'period' : 'periods'}`,
    noBillDay: 'Choose a bill issue day in Edit debt to fill in the dates.',
    total: 'Total of the periods',
    fee: 'Installment fee',
    feeCategory: 'Fee category',
    belowPrice: 'The periods must add up to at least the item price.',
    // The form already holds a sum below the price and the allowed counts, so a
    // refusal it gets on the installments is one of the server's caps.
    overCap:
      "Couldn't add the periods: a schedule has at most 24, and no period or fee may exceed the largest amount.",
    dateTaken: 'This date is already in the order.',
    completedLater: 'Choose today or an earlier date.',
    itemError: 'Enter the item name, at most 80 characters.',
    categoryError: 'Choose an expense category.',
    priceError: 'Enter an item price greater than 0.',
    save: 'Save',
    saved: 'Pay later purchase recorded',
  },
);

interface StrategyWords {
  name: string;
  title: string;
  description: string;
  /** The first debt of its order, on the list and on the debt. */
  topTag: string;
  reason: string;
  phoneLead: string;
}

export const STRATEGIES = defineCopy(
  {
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
  } satisfies Record<DebtStrategy, StrategyWords>,
  {
    avalanche: {
      name: 'Avalanche',
      title: 'Avalanche · highest rate first',
      description:
        'Put spare money into the highest-rate debt. Costs the least interest.',
      topTag: 'Pay first · highest rate',
      reason: 'Highest rate.',
      phoneLead: 'Pay the highest-rate debt first.',
    },
    snowball: {
      name: 'Snowball',
      title: 'Snowball · smallest debt first',
      description: 'Clear the smallest debt first to stay motivated.',
      topTag: 'Pay first · smallest debt',
      reason: 'Smallest balance owed.',
      phoneLead: 'Pay the smallest debt first.',
    },
  },
);

const countEn = (count: number, one: string) =>
  `${count} ${count === 1 ? one : `${one}s`}`;

/** The sentences that the helpers below put figures into. */
const WORDS = defineCopy(
  {
    perYear: (rate: string) => `${rate}/năm`,
    subtitle: (strategy: string) =>
      `Trả theo chiến lược ${strategy} · cập nhật số dư từ sao kê mỗi tháng`,
    totalHeading: (total: string, count: number) => `${total} · ${count} khoản`,
    paidThisMonth: (paid: string) => `−${paid} tháng này`,
    sameInterest: 'Hai cách tốn tiền lãi như nhau',
    saves: (strategy: string, amount: string) =>
      `${strategy} tiết kiệm ${amount} tiền lãi`,
    comparedSaving: (other: string) => `So với ${other}, tiết kiệm`,
    comparedCosting: (other: string) => `So với ${other}, tốn thêm`,
    savedInterest: 'tiền lãi.',
    extraInterest: 'tiền lãi.',
    used: (percent: number) => `Đã dùng ${percent}% hạn mức`,
    repaid: (percent: number) => `Đã trả ${percent}%`,
    usedOf: (percent: number, limit: string) =>
      `Đã dùng ${percent}% hạn mức ${limit}`,
    repaidOf: (percent: number, principal: string) =>
      `Đã trả ${percent}% của ${principal}`,
    payLater: 'Trả sau',
    creditCard: 'Thẻ tín dụng',
    installment: 'Trả góp',
    limit: (kind: string, amount: string) => `${kind} · hạn mức ${amount}`,
    onDay: (day: number) => `ngày ${day}`,
    firstPriority: 'ưu tiên #1',
    flexible: 'linh hoạt',
    dueOnDay: (day: number) => `hạn ngày ${day}`,
    priority: (rank: number, strategy: string) =>
      `Ưu tiên số ${rank} theo ${strategy}`,
    avoid: (reason: string, day: string, interest: string) =>
      `${reason} Trả đủ trước ${day} để không mất ${interest} tiền lãi.`,
    bySchedule: (amount: string) => `Trả ${amount} theo lịch trả.`,
    inFullToAvoid: (amount: string, rate: string) =>
      `Trả đủ ${amount} để không bị tính lãi ${rate}.`,
    inFull: (amount: string) => `Trả đủ ${amount}.`,
    beforeDue: (amount: string) => `Cần trả ${amount} trước hạn.`,
    stillOwed: (amount: string) => `Còn nợ ${amount}.`,
    atLeast: (amount: string) => `Trả tối thiểu ${amount}.`,
    listLine: (strategy: string) => `Thứ tự trả theo ${strategy}`,
    due: (day: string) => `Đến hạn ${day}`,
    daysLeft: (heading: string, days: number) =>
      `${heading} · còn ${days} ngày`,
    extraHelps: 'Trả thêm mỗi tháng giúp hết nợ sớm hơn.',
    canFinish: '→ trả hết được nợ',
    sooner: (months: number) => `→ hết nợ sớm ${months} tháng`,
    notSooner: 'Chưa rút ngắn được thời gian trả',
    limitUsedOf: (name: string) => `Hạn mức đã dùng của ${name}`,
    paidShareOf: (name: string) => `Phần đã trả của ${name}`,
    toNothing: (month: string) => `Dư nợ giảm về 0 vào ${month}`,
    everyMonth: (day: number) => `ngày ${day} hằng tháng`,
  },
  {
    perYear: (rate) => `${rate}/year`,
    subtitle: (strategy) =>
      `Paying by the ${strategy} strategy · update balances from statements each month`,
    totalHeading: (total, count) => `${total} · ${countEn(count, 'debt')}`,
    paidThisMonth: (paid) => `−${paid} this month`,
    sameInterest: 'Both ways cost the same interest',
    saves: (strategy, amount) => `${strategy} saves ${amount} in interest`,
    comparedSaving: (other) => `Compared with ${other}, you save`,
    comparedCosting: (other) => `Compared with ${other}, you pay`,
    savedInterest: 'in interest.',
    extraInterest: 'more in interest.',
    used: (percent) => `${percent}% of the limit used`,
    repaid: (percent) => `${percent}% paid`,
    usedOf: (percent, limit) => `${percent}% of the ${limit} limit used`,
    repaidOf: (percent, principal) => `${percent}% of ${principal} paid`,
    payLater: 'Pay later',
    creditCard: 'Credit card',
    installment: 'Installment',
    limit: (kind, amount) => `${kind} · limit ${amount}`,
    onDay: (day) => `day ${day}`,
    firstPriority: 'priority #1',
    flexible: 'flexible',
    dueOnDay: (day) => `due day ${day}`,
    priority: (rank, strategy) => `Priority ${rank} by ${strategy}`,
    avoid: (reason, day, interest) =>
      `${reason} Pay in full before ${day} to avoid ${interest} of interest.`,
    bySchedule: (amount) => `Pay ${amount} as scheduled.`,
    inFullToAvoid: (amount, rate) =>
      `Pay ${amount} in full to avoid ${rate} interest.`,
    inFull: (amount) => `Pay ${amount} in full.`,
    beforeDue: (amount) => `Pay ${amount} before the due date.`,
    stillOwed: (amount) => `${amount} still owed.`,
    atLeast: (amount) => `Pay at least ${amount}.`,
    listLine: (strategy) => `Payoff order by ${strategy}`,
    due: (day) => `Due ${day}`,
    daysLeft: (heading, days) => `${heading} · ${countEn(days, 'day')} left`,
    extraHelps: 'Paying extra each month clears the debts sooner.',
    canFinish: '→ the debts can be paid off',
    sooner: (months) => `→ debt-free ${countEn(months, 'month')} sooner`,
    notSooner: 'The payoff time is not shorter yet',
    limitUsedOf: (name) => `Limit used of ${name}`,
    paidShareOf: (name) => `Paid share of ${name}`,
    toNothing: (month) => `Balance owed falls to 0 in ${month}`,
    everyMonth: (day) => `day ${day} of each month`,
  },
);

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

export function aprPerYear(aprBps: number, language: Language = 'vi'): string {
  return WORDS[language].perYear(aprText(aprBps));
}

export function subtitle(
  strategy: DebtStrategy,
  language: Language = 'vi',
): string {
  return WORDS[language].subtitle(STRATEGIES[language][strategy].name);
}

export const owingOf = (debts: readonly Debt[]) =>
  debts.filter((debt) => debt.rank !== null);

export function totalHeading(count: number, language: Language = 'vi'): string {
  return WORDS[language].totalHeading(DEBTS_COPY[language].totalOwed, count);
}

/** The badge of what this month's payments took off, if they took anything. */
export function paidThisMonthText(
  paid: bigint,
  language: Language = 'vi',
): string | null {
  return paid > 0n ? WORDS[language].paidThisMonth(money(paid)) : null;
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

export function savingLine(
  view: DebtsView,
  language: Language = 'vi',
): string | null {
  const result = saving(view);
  if (result === null) return null;
  return result === 'same'
    ? WORDS[language].sameInterest
    : WORDS[language].saves(
        STRATEGIES[language][result.cheaper].name,
        money(result.amount),
      );
}

/** The phone's line: the chosen strategy, set against the other one. */
export function phoneSaving(
  view: DebtsView,
  language: Language = 'vi',
): {
  lead: string;
  /** The figure to stress, between the two parts of the sentence. */
  compare: { before: string; amount: string; after: string } | null;
} {
  const { strategy } = view.plan;
  const words = WORDS[language];
  const lead = STRATEGIES[language][strategy].phoneLead;
  const result = saving(view);
  if (result === null) return { lead, compare: null };
  if (result === 'same') {
    return { lead: `${lead} ${words.sameInterest}.`, compare: null };
  }
  const against = STRATEGIES[language][other(strategy)].name;
  const saves = result.cheaper === strategy;
  return {
    lead,
    compare: {
      before: saves
        ? words.comparedSaving(against)
        : words.comparedCosting(against),
      amount: money(result.amount),
      after: saves ? words.savedInterest : words.extraInterest,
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

export function usedLine(debt: Debt, language: Language = 'vi'): string {
  if (!hasShare(debt)) return '—';
  return isWalletDebt(debt.kind)
    ? WORDS[language].used(debt.percent)
    : WORDS[language].repaid(debt.percent);
}

export function detailUsedLine(debt: Debt, language: Language = 'vi'): string {
  const whole = isWalletDebt(debt.kind) ? debt.creditLimit : debt.principal;
  if (whole === null) return usedLine(debt, language);
  return isWalletDebt(debt.kind)
    ? WORDS[language].usedOf(debt.percent, money(whole))
    : WORDS[language].repaidOf(debt.percent, money(whole));
}

/** What names a debt under its title: its kind, and its limit or lender. */
export function sourceLine(debt: Debt, language: Language = 'vi'): string {
  const words = WORDS[language];
  if (isWalletDebt(debt.kind)) {
    const kind = debt.kind === 'pay_later' ? words.payLater : words.creditCard;
    return debt.creditLimit === null
      ? kind
      : words.limit(kind, shortMoney(debt.creditLimit, language));
  }
  const kind =
    debt.kind === 'installment'
      ? words.installment
      : DEBTS_COPY[language].personalLoan;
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
export function nextRowText(
  row: DebtScheduleRow,
  today?: string,
  language: Language = 'vi',
): string {
  const word =
    today !== undefined && isOverdue(row, today)
      ? SCHEDULE_COPY[language].overdue
      : SCHEDULE_COPY[language].next;
  return `${word} ${dayText(row.dueOn)}`;
}

/** "Quá hạn 10/01" when the next row of `debt` is past; null otherwise. */
export function overdueTextOf(
  debt: Debt,
  today: string,
  language: Language = 'vi',
): string | null {
  const next = nextRowOf(debt);
  return next && isOverdue(next, today)
    ? nextRowText(next, today, language)
    : null;
}

/**
 * "640.000 · ngày 5", with a dash and a word for what is not set; a debt with
 * a schedule says its next row.
 */
export function minAndDue(
  debt: Debt,
  today?: string,
  language: Language = 'vi',
): string {
  const minimum = debt.minPayment === null ? '—' : formatVnd(debt.minPayment);
  const next = nextRowOf(debt);
  const due = next
    ? nextRowText(next, today, language)
    : debt.dueDay === null
      ? DEBTS_COPY[language].flexible
      : WORDS[language].onDay(debt.dueDay);
  return `${minimum} · ${due}`;
}

/** "28%/năm · ưu tiên #1", the line of a tile and of a row. */
export function rowLine(
  debt: Debt,
  today?: string,
  language: Language = 'vi',
): string {
  if (debt.rank === null) return DEBTS_COPY[language].paidOff;
  const words = WORDS[language];
  const next = nextRowOf(debt);
  const rest =
    debt.rank === 1
      ? words.firstPriority
      : next
        ? nextRowText(next, today, language)
        : debt.dueDay === null
          ? words.flexible
          : words.dueOnDay(debt.dueDay);
  return `${aprPerYear(debt.aprBps, language)} · ${rest}`;
}

/** Why a debt has its place in the order; null once it is paid off. */
export function priorityOf(
  debt: Debt,
  strategy: DebtStrategy,
  language: Language = 'vi',
): { title: string; text: string | null } | null {
  if (debt.rank === null) return null;
  const words = STRATEGIES[language][strategy];
  const title = WORDS[language].priority(debt.rank, words.name);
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
        ? WORDS[language].avoid(
            words.reason,
            dayText(debt.nextDueOn!),
            money(interest),
          )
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

export function dueText(debt: Debt, language: Language = 'vi'): string {
  const words = WORDS[language];
  const next = nextRowOf(debt);
  if (next) {
    return words.bySchedule(
      money(amountDue(debt.kind, debt.owed, debt.minPayment, next)),
    );
  }
  if (debt.kind === 'credit_card') {
    return debt.aprBps > 0
      ? words.inFullToAvoid(money(debt.owed), aprPerYear(debt.aprBps, language))
      : words.inFull(money(debt.owed));
  }
  if (debt.kind === 'pay_later') {
    return words.beforeDue(
      money(amountDue(debt.kind, debt.owed, debt.minPayment)),
    );
  }
  if (debt.minPayment === null) return words.stillOwed(money(debt.owed));
  const minimum = debt.minPayment < debt.owed ? debt.minPayment : debt.owed;
  return words.atLeast(money(minimum));
}

/**
 * Up to six months of a projection, evenly apart from its first one. `at` is
 * where the month stands along the chart, from 0 to 1.
 */
export function chartMonths(
  projection: DebtsView['projection'],
  language: Language = 'vi',
): { key: string; label: string; at: number }[] {
  const last = projection.length - 1;
  const step = Math.max(1, Math.ceil(last / 5));
  return projection.flatMap(({ month }, position) =>
    position % step === 0
      ? [
          {
            key: month,
            label: formatShortMonth(month, language),
            at: last === 0 ? 0 : position / last,
          },
        ]
      : [],
  );
}

// The words of S06 as redesigned (ADR-053).

export const DEBTS_PAGE = defineCopy(
  {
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
  },
  {
    loadingText: 'Loading…',
    search: 'Search',
    emptyLine: 'No debts yet',
    emptyTitle: 'There are no debts',
    emptyWide:
      'Add a credit card or a loan so FinTrack can remind you of due dates and suggest the best payoff order.',
    emptyPhone: 'Add a credit card or a loan to be reminded of due dates.',
    changeExtra: 'Change amount',
    edit: 'Edit',
    order: 'Order:',
    columns: ['#', 'Debt', 'Rate', 'Progress', 'This period', 'Balance owed'],
    perYear: '/year',
  },
);

export function listLine(
  strategy: DebtStrategy,
  language: Language = 'vi',
): string {
  return WORDS[language].listLine(STRATEGIES[language][strategy].name);
}

function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);
}

/** "đến hạn 19/12 · còn 3 ngày"; on the day itself it counts none. */
export function dueHeading(
  debt: Debt,
  today: string,
  language: Language = 'vi',
): string {
  const next = nextRowOf(debt);
  if (next && isOverdue(next, today)) {
    return `${SCHEDULE_COPY[language].overdue} ${dayText(next.dueOn)}`;
  }
  const day = WORDS[language].due(dayText(debt.nextDueOn!));
  const left = daysBetween(today, debt.nextDueOn!);
  return left > 0 ? WORDS[language].daysLeft(day, left) : day;
}

export function namedDueHeading(
  debt: Debt,
  today: string,
  language: Language = 'vi',
): string {
  const heading = dueHeading(debt, today, language);
  return `${debt.name} ${heading.charAt(0).toLowerCase()}${heading.slice(1)}`;
}

/** Whether the next payment of a debt is a schedule row that is past. */
export function dueIsOverdue(debt: Debt, today: string): boolean {
  const next = nextRowOf(debt);
  return next !== null && isOverdue(next, today);
}

/** What the extra amount saves, in the few words of its card. */
export function extraShort(
  view: DebtsView,
  language: Language = 'vi',
): { text: string; good: boolean } {
  const words = WORDS[language];
  const plain = (text: string) => ({ text, good: false });
  if (view.plan.extraAmount === 0n) return plain(words.extraHelps);
  const { months } = view.strategies[view.plan.strategy];
  if (months === null) return plain(DEBTS_COPY[language].neverEnds);
  const without = view.monthsWithoutExtra;
  if (without === null) return { text: words.canFinish, good: true };
  return without > months
    ? { text: words.sooner(without - months), good: true }
    : plain(words.notSooner);
}

export function debtFreeText(
  month: string | null,
  language: Language = 'vi',
): string {
  return month === null ? DEBTS_COPY[language].notYet : monthText(month);
}

/** The name of a debt's bar. */
export function barLabel(debt: Debt, language: Language = 'vi'): string {
  return isWalletDebt(debt.kind)
    ? WORDS[language].limitUsedOf(debt.name)
    : WORDS[language].paidShareOf(debt.name);
}

/** The name of the projection chart, which ends in `month`. */
export function chartLabel(month: string, language: Language = 'vi'): string {
  return WORDS[language].toNothing(monthText(month));
}

export function everyMonth(day: number, language: Language = 'vi'): string {
  return WORDS[language].everyMonth(day);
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
