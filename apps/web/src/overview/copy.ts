/** The words of S01, and the ones built from its figures. */
import {
  formatVnd,
  type BudgetBucketView,
  type BudgetPace,
  type BudgetPeriod,
  type Goal,
  type OverviewCategory,
  type OverviewSpendingCategory,
  type OverviewSuggestion,
  type UpcomingPayment,
} from '@fintrack/shared';
import { dayLabel } from '../budget/copy.js';
import {
  GOALS_COPY,
  fundHeading,
  fundProjection,
  money,
  monthText,
} from '../goals/copy.js';
import { getMonthBounds } from '../lib/date.js';
import type { OverviewBlock } from './layout-store.js';

export { money };

export const OVERVIEW_COPY = {
  loading: 'Đang tải tổng quan',
  loadError: 'Không thể tải dữ liệu tổng quan lúc này.',
  retry: 'Thử lại',
  customize: 'Tùy chỉnh',
  customizeRow: 'Chọn mục hiện trên Tổng quan',
  customizeTitle: 'Tùy chỉnh Tổng quan',
  customizeDone: 'Xong',
  addTransaction: 'Thêm giao dịch',
  totalAssets: 'Tổng tài sản',
  manageWallets: 'Quản lý ví',
  newWallet: 'Thêm ví',
  thisMonth: 'tháng này',
  add: 'Thêm',
  transfer: 'Chuyển',
  quickAdd: 'Nhập AI',
  chartLoading: 'Đang tải biểu đồ dòng tiền',
  chartError: 'Không tải được biểu đồ.',
  chartRange: 'Khoảng thời gian của biểu đồ',
  chartEmpty: 'Chưa có khoản thu hay chi nào.',
  income: 'Thu',
  expense: 'Chi',
  savingsRate: 'Tỉ lệ tiết kiệm',
  jarsTitle: 'Ngân sách',
  jarsLoading: 'Đang tải ngân sách trên tổng quan',
  jarsError: 'Không tải được ngân sách.',
  jarsLink: 'Xem ngân sách',
  jarsAll: 'Xem tất cả',
  noPlanTitle: 'Chưa có kế hoạch ngân sách',
  noPlanText: 'Thiết lập một lần để biết mỗi khoản còn được chi bao nhiêu.',
  noPlanAction: 'Thiết lập ngân sách',
  noBuckets: 'Kế hoạch chưa có hạn mức nào.',
  recentTitle: 'Giao dịch gần đây',
  recentAll: 'Xem tất cả',
  todayTitle: 'Giao dịch hôm nay',
  todayAll: 'Tất cả',
  today: 'Hôm nay',
  yesterday: 'Hôm qua',
  todayEmpty: 'Hôm nay chưa có giao dịch nào.',
  transactionsLoading: 'Đang tải giao dịch trên tổng quan',
  transactionsError: 'Không tải được giao dịch.',
  earlierError: 'Không tải được những ngày trước.',
  categoriesTitle: 'Chi theo danh mục',
  categoriesLoading: 'Đang tải chi theo danh mục',
  categoriesError: 'Không tải được chi theo danh mục.',
  categoriesEmpty: 'Tháng này chưa chi khoản nào.',
  otherCategories: 'Khác',
  suggestionTitle: 'Gợi ý',
  suggestionError: 'Không tải được gợi ý.',
  suggestionLater: 'Để sau',
  goalsTitle: GOALS_COPY.title,
  goalsLink: 'Tất cả mục tiêu',
  goalsLoading: 'Đang tải mục tiêu trên tổng quan',
  goalsError: 'Không tải được mục tiêu.',
  goalsEmpty: 'Chưa có mục tiêu nào.',
  goalsCreate: 'Mở mục tiêu & quỹ',
  upcomingTitle: 'Sắp đến hạn',
  upcomingLoading: 'Đang tải khoản sắp đến hạn',
  upcomingError: 'Không tải được khoản sắp đến hạn.',
  upcomingEmpty: 'Không có khoản nào đến hạn trong 14 ngày tới.',
  more: 'Xem thêm',
  rowLoading: 'Đang tải',
  rowError: 'Không tải được',
  blockLoading: 'Đang tải…',
  blockFailed: 'Không tải được khối này',
  search: 'Tìm kiếm',
  addWallet: 'Chuyển ví',
  recurring: 'Định kỳ',
  thisMonthTitle: 'Tháng này',
  wallets: 'Ví',
  walletsLoading: 'Đang tải ví trên tổng quan',
  walletsError: 'Không tải được ví.',
  debtsLoading: 'Đang tải nợ trên tổng quan',
  debtsError: 'Không tải được khoản nợ.',
  budgetLeft: 'Ngân sách còn lại',
  debtOwed: 'Nợ còn lại',
  incomeShare: 'thu nhập',
  noPlanShort: 'Chưa có kế hoạch',
  onPace: 'Trong nhịp',
  aheadOfPace: 'Vượt nhịp',
  overPlan: 'Vượt kế hoạch',
  noDebts: 'Không còn khoản nợ',
  chartTitle: 'Dòng tiền',
  filters: 'Lọc giao dịch',
  filterAll: 'Tất cả',
  filterExpense: 'Chi',
  filterIncome: 'Thu',
  filterTransfer: 'Chuyển ví',
  filterEmpty: 'Không có giao dịch thuộc nhóm này',
  columnTitle: 'Giao dịch',
  columnWallet: 'Ví',
  columnTime: 'Giờ',
  columnAmount: 'Số tiền',
  spentThisPeriod: 'Đã chi kỳ này',
  paceLegend: 'Vạch dọc là nhịp chi đều đến hôm nay',
  customizeIntro:
    'Chọn khối hiện trên Tổng quan. Lựa chọn được lưu trên trình duyệt này.',
  customizeReset: 'Khôi phục mặc định',
} as const;

/** The card of a workspace that is not set up yet (ADR-083). */
export const GETTING_STARTED_COPY = {
  title: 'Bắt đầu với FinTrack',
  progress: (done: number) => `Đã xong ${done}/3 bước cần thiết`,
  done: 'Đã xong',
  optional: 'Không bắt buộc',
  wallet: 'Tạo ví',
  walletLine: 'Ví mặc định cũng được tính.',
  transaction: 'Ghi giao dịch đầu tiên',
  transactionLine: 'Một khoản thu, chi hoặc chuyển ví.',
  budget: 'Chọn phương pháp ngân sách',
  budgetLine: 'Chia thu nhập theo cách hợp với bạn.',
  ai: 'Kết nối AI',
  aiLine: 'Nhập nhanh bằng câu tự nhiên.',
} as const;

export const WALLET_TYPE_LABELS = {
  cash: 'Tiền mặt',
  bank: 'Ngân hàng',
  ewallet: 'Ví điện tử',
  savings: 'Tiết kiệm',
  credit: 'Thẻ tín dụng',
} as const;

export const BLOCK_LABELS: Record<OverviewBlock, string> = {
  jars: OVERVIEW_COPY.jarsTitle,
  transactions: 'Giao dịch',
  categories: OVERVIEW_COPY.categoriesTitle,
  suggestion: OVERVIEW_COPY.suggestionTitle,
  goals: OVERVIEW_COPY.goalsTitle,
  upcoming: OVERVIEW_COPY.upcomingTitle,
};

/** By the hour on the workspace's clock. */
export function greeting(hour: number): string {
  if (hour < 12) return 'Chào buổi sáng';
  return hour < 18 ? 'Chào buổi chiều' : 'Chào buổi tối';
}

/**
 * "5,2 tr" and "640k" as the legends and summary rows write amounts: rounded to
 * the nearest 10.000 ₫ from a million on, and to the nearest 1.000 ₫ below.
 * Only for a glance: a row or the pill beside it says the exact figure.
 */
export function compactMoney(amount: bigint): string {
  if (amount < 1_000n) return money(amount);
  const thousands = (amount + 500n) / 1_000n;
  if (thousands < 1_000n) return `${thousands}k`;
  const hundredths = (amount + 5_000n) / 10_000n;
  const decimals = (hundredths % 100n)
    .toString()
    .padStart(2, '0')
    .replace(/0+$/, '');
  const whole = formatVnd(hundredths / 100n);
  return `${whole}${decimals && `,${decimals}`} tr`;
}

/** The days of the month after today. */
export function daysLeftText(today: string): string {
  const last = Number(getMonthBounds(today.slice(0, 7)).to.slice(8));
  const left = last - Number(today.slice(8));
  return left === 0 ? 'ngày cuối tháng' : `còn ${left} ngày`;
}

/** "Lương 28 tr · Freelance 2,5 tr · khác 1,5 tr", the largest first. */
export function incomeBreakdown(
  categories: readonly OverviewCategory[],
): string {
  const part = (name: string, amount: bigint) =>
    `${name} ${compactMoney(amount)}`;
  if (categories.length <= 3) {
    return categories.map((each) => part(each.name, each.amount)).join(' · ');
  }
  const rest = categories.slice(2).reduce((sum, each) => sum + each.amount, 0n);
  return [
    ...categories.slice(0, 2).map((each) => part(each.name, each.amount)),
    part('khác', rest),
  ].join(' · ');
}

/** `YYYY-MM-DD` as "05/12". */
export function shortDay(date: string): string {
  const [, month, day] = date.split('-');
  return `${day}/${month}`;
}

function daysFrom(from: string, to: string): number {
  return Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);
}

export function upcomingLine(payment: UpcomingPayment, today: string): string {
  const day = shortDay(payment.dueOn);
  if (payment.type === 'recurring') return `Tự trừ ${day}`;
  const left = daysFrom(today, payment.dueOn);
  return left <= 0 ? `Hạn hôm nay · ${day}` : `Hạn ${day} · còn ${left} ngày`;
}

/** "tháng 11" for a calendar month, and the two days for any other period. */
export function periodText(period: BudgetPeriod): string {
  const month = period.start.slice(0, 7);
  const bounds = getMonthBounds(month);
  return period.start === bounds.from && period.end === bounds.to
    ? `tháng ${Number(month.slice(5))}`
    : `${dayLabel(period.start)} – ${dayLabel(period.end)}`;
}

export interface JarState {
  /** Percent of the limit used, rounded down; it may pass 100. */
  percent: bigint;
  amount: bigint;
  caption: string;
  urgent: boolean;
}

/**
 * What a jar tile says. Above 85% a paced jar is nearly used up, the line that
 * the suggestion of a full jar also draws. A jar to set aside has no pace and
 * says what is in it, as on S04.
 */
export function jarState(bucket: BudgetBucketView, pace: BudgetPace): JarState {
  const { spent, limit } = bucket;
  const percent = limit > 0n ? (spent * 100n) / limit : spent > 0n ? 100n : 0n;
  const state = (amount: bigint, caption: string, urgent = false) => ({
    percent,
    amount,
    caption,
    urgent,
  });
  if (bucket.status === null) {
    return state(
      spent,
      limit > 0n && spent >= limit ? 'đã để dành đủ' : 'để dành · chưa đủ',
    );
  }
  if (spent > limit) return state(spent - limit, 'vượt kế hoạch', true);
  if (limit === 0n) return state(0n, 'chưa có hạn mức');
  if (spent * 100n > limit * 85n) {
    const days = pace.totalDays - pace.elapsedDays;
    return state(
      limit - spent,
      days > 0 ? `sắp hết · ${days} ngày` : 'sắp hết · ngày cuối kỳ',
      true,
    );
  }
  return state(limit - spent, 'còn lại để tiêu');
}

/** The third line of a goal; the fund's one follows S05. */
export function goalLine(goal: Goal): string {
  if (goal.kind === 'emergency') {
    const projection = fundProjection(goal);
    if (projection !== null) return projection;
    return goal.runwayTenths === null ? GOALS_COPY.noBasis : fundHeading(goal);
  }
  if (goal.status === 'behind' && goal.neededPerMonth !== null) {
    return `Cần ${money(goal.neededPerMonth)} mỗi tháng`;
  }
  return `Hạn ${monthText(goal.deadline!)}`;
}

const signOf = (amount: bigint) => (amount > 0n ? '+' : amount < 0n ? '−' : '');

const sizeOf = (amount: bigint) => (amount < 0n ? -amount : amount);

/**
 * How the total moved since a day of last month (ADR-069): the percent of the
 * pill, to one decimal toward zero, and the amount with that day. Without
 * anything held then, there is no percent.
 */
export function totalChange(change: {
  day: string;
  previous: bigint;
  amount: bigint;
}): { up: boolean; percent: string | null; amount: string; since: string } {
  const { previous, amount } = change;
  const tenths = previous > 0n ? (sizeOf(amount) * 1_000n) / previous : null;
  return {
    up: amount >= 0n,
    percent:
      tenths === null ? null : `${formatVnd(tenths / 10n)},${tenths % 10n}%`,
    amount: `${signOf(amount)}${money(sizeOf(amount))}`,
    since: `so với ${shortDay(change.day)}`,
  };
}

/** What moved in a wallet since day 1, short, as its card and row say it. */
export function walletChange(amount: bigint): string {
  return `${signOf(amount)}${compactMoney(sizeOf(amount))} ${OVERVIEW_COPY.thisMonth}`;
}

/** The month before `YYYY-MM`'s, as "T10". */
function monthBefore(month: string): string {
  return `T${((Number(month.slice(5)) + 10) % 12) + 1}`;
}

/** How spending compares with the month before over the same days. */
export function spendingChange(
  total: bigint,
  previous: bigint,
  month: string,
): { text: string; lower: boolean } | null {
  if (previous === 0n) return null;
  const before = monthBefore(month);
  // Toward zero, so that a change under 1% reads as none.
  const percent = ((total - previous) * 100n) / previous;
  if (percent === 0n) return { text: `Gần bằng ${before}`, lower: false };
  const sign = percent < 0n ? '−' : '+';
  const size = formatVnd(percent < 0n ? -percent : percent);
  return { text: `${sign}${size}% so với ${before}`, lower: percent < 0n };
}

/**
 * The category whose spending rose the most in đồng against the same days of
 * last month, among those with something to compare with and a rise of 1% or
 * more (ADR-068). The percent is rounded down.
 */
export function categoryRise(
  categories: readonly OverviewSpendingCategory[],
  month: string,
): { name: string; rest: string } | null {
  const [top] = categories
    .filter(
      ({ amount, previous }) =>
        previous > 0n && (amount - previous) * 100n >= previous,
    )
    .sort((a, b) => {
      const difference = b.amount - b.previous - (a.amount - a.previous);
      if (difference !== 0n) return difference > 0n ? 1 : -1;
      return a.name.localeCompare(b.name);
    });
  if (!top) return null;
  const percent = ((top.amount - top.previous) * 100n) / top.previous;
  return {
    name: top.name,
    rest: ` tăng ${formatVnd(percent)}% so với cùng kỳ ${monthBefore(month)}`,
  };
}

/**
 * What is left of the income, in percent to one decimal, rounded down; nothing
 * to say without income.
 */
export function savingsRate(
  income: bigint,
  expense: bigint,
): { text: string; saved: boolean } | null {
  if (income === 0n) return null;
  const left = (income - expense) * 1_000n;
  let tenths = left / income;
  // Division rounds toward zero, which for a loss is up.
  if (left < 0n && left % income !== 0n) tenths -= 1n;
  const size = tenths < 0n ? -tenths : tenths;
  return {
    text: `${tenths < 0n ? '−' : ''}${formatVnd(size / 10n)},${size % 10n}%`,
    saved: tenths >= 0n,
  };
}

/** A figure set against an earlier one, as a chip of a card says it. */
export interface Comparison {
  /** The arrow and the number of the chip; null where nothing moved. */
  chip: { up: boolean; text: string; good: boolean } | null;
  /** The words after the chip, or in its place. */
  words: string;
}

/**
 * "Thu" or "Chi" against the same days of last month, in whole percent toward
 * zero (ADR-069). `good` is the way that is good news. Null with nothing to
 * compare with.
 */
export function monthComparison(
  total: bigint,
  previous: bigint,
  month: string,
  good: 'up' | 'down',
): Comparison | null {
  if (previous === 0n) return null;
  const before = monthBefore(month);
  const percent = (sizeOf(total - previous) * 100n) / previous;
  if (percent === 0n) return { chip: null, words: `Gần bằng ${before}` };
  const up = total > previous;
  return {
    chip: { up, text: `${formatVnd(percent)}%`, good: up === (good === 'up') },
    words: `so với ${before}`,
  };
}

/**
 * What is owed against the end of last month, in short amounts; less is good
 * news. Null with fewer than two points.
 */
export function debtComparison(
  points: readonly { owed: bigint }[],
  month: string,
): Comparison | null {
  const before = points.at(-2);
  if (!before) return null;
  const moved = points.at(-1)!.owed - before.owed;
  const words = `so với ${monthBefore(month)}`;
  if (moved === 0n) return { chip: null, words: `Không đổi ${words}` };
  const up = moved > 0n;
  return {
    chip: { up, text: compactMoney(sizeOf(moved)), good: !up },
    words,
  };
}

/** A share of a total in whole percent, rounded to the nearest. */
export function sharePercent(amount: bigint, total: bigint): bigint {
  return total > 0n ? (amount * 200n + total) / (total * 2n) : 0n;
}

export interface SuggestionWords {
  title: string;
  text: string;
  action: string;
}

export function suggestionWords(
  suggestion: OverviewSuggestion,
): SuggestionWords {
  switch (suggestion.type) {
    case 'debt_due': {
      const day = shortDay(suggestion.dueOn);
      return {
        title: `${suggestion.debtName} đến hạn ${day}`,
        text:
          suggestion.kind === 'credit_card'
            ? `Trả đủ ${money(suggestion.amount)} trước hạn để tránh lãi.`
            : `Cần trả ${money(suggestion.amount)} trước hạn.`,
        action: 'Xem khoản nợ',
      };
    }
    case 'bucket_high':
      return {
        title: `${suggestion.bucketName} đã dùng ${suggestion.percent}%`,
        text: `Đã chi ${money(suggestion.spent)} trên hạn mức ${money(suggestion.limit)}.`,
        action: 'Xem ngân sách',
      };
    case 'goal_behind':
      return {
        title: `${suggestion.goalName} cần góp thêm`,
        text: `Đã có ${money(suggestion.saved)} trên ${money(suggestion.target)}, hạn ${monthText(suggestion.deadline)}. Cần góp ${money(suggestion.neededPerMonth)} mỗi tháng.`,
        action: 'Xem mục tiêu',
      };
    case 'category_up':
      return {
        title: `${suggestion.categoryName} kỳ này nhiều hơn ${suggestion.percent}%`,
        text: `Đã chi ${money(suggestion.spent)}. Trung bình các kỳ trước là ${money(suggestion.average)}.`,
        action: 'Xem ngân sách',
      };
  }
}
