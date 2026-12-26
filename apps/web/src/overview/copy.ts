/** The words of S01, and the ones built from its figures. */
import {
  formatVnd,
  type BudgetBucketView,
  type BudgetPace,
  type BudgetPeriod,
  type Goal,
  type Language,
  type OverviewCategory,
  type OverviewSpendingCategory,
  type OverviewSuggestion,
  type UpcomingPayment,
} from '@fintrack/shared';
import { defineCopy } from '@fintrack/ui';
import { dayLabel } from '../budget/copy.js';
import {
  GOALS_COPY,
  fundHeading,
  fundProjection,
  money,
  monthText,
} from '../goals/copy.js';
import {
  formatMonthChipLabel,
  formatShortMonth,
  getMonthBounds,
} from '../lib/date.js';
import type { OverviewBlock } from './layout-store.js';

export { money };

export const OVERVIEW_COPY = defineCopy(
  {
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
    goalsTitle: GOALS_COPY.vi.title,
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
    spentThisMonth: 'Đã chi tháng này',
    provisionalIncome: (month: string) =>
      `Thu nhập tạm tính theo ${formatMonthChipLabel(month).toLowerCase()}`,
    jarNoLimit: 'Chưa có hạn mức',
    paceLegend: 'Vạch dọc là nhịp chi đều đến hôm nay',
    customizeIntro:
      'Chọn khối hiện trên Tổng quan. Lựa chọn được lưu trên trình duyệt này.',
    customizeReset: 'Khôi phục mặc định',
    account: 'Tài khoản',
    you: 'bạn',
    up: 'Tăng',
    down: 'Giảm',
    totalWithWallets: (count: number) => `Tổng tài sản · ${count} ví`,
    incomeOfMonth: (month: string) =>
      `Thu ${formatMonthChipLabel(month).toLowerCase()}`,
    expenseOfMonth: (month: string) =>
      `Chi ${formatMonthChipLabel(month).toLowerCase()}`,
    debtCount: (count: number) => `${count} khoản nợ`,
    perDay: (amount: string) => `${amount}/ngày`,
    sourceAi: 'AI',
    recentCount: (count: number, days: number) =>
      `${count} giao dịch trong ${days} ngày gần nhất`,
    transactionCount: (count: number) => `${count} giao dịch`,
    seriesMonths: (series: string, count: number) => `${series} ${count} tháng`,
    monthUntil: (month: string, day: string) =>
      `${formatMonthChipLabel(month)} · đến ${day}`,
    chartSubtitle: (count: number) => `Thu và chi ${count} tháng gần nhất`,
    goalsSaved: (amount: string, count: number) =>
      `Đang để dành ${amount} · ${count} mục tiêu`,
    goalsSummary: (count: number, behind: number) =>
      `${count} mục tiêu${behind > 0 ? ` · ${behind} cần góp thêm` : ''}`,
    jarsPeriod: (period: string) => `Ngân sách ${period}`,
    allJars: (count: number) => `Cả ${count} lọ`,
    jarsDays: (elapsed: number, total: number, pace: number, perDay: string) =>
      `Ngày ${elapsed}/${total} · nhịp ${pace}% · còn ${perDay}/ngày`,
    upcomingMonth: (month: string) => `TH ${Number(month.slice(5, 7))}`,
    upcomingTotal: (count: number) => `Tổng ${count} khoản sắp tới`,
    upcomingNone: 'Không có khoản nào trong 14 ngày',
    topCategory: (name: string, percent: bigint) =>
      `${name} nhiều nhất · ${percent}%`,
  },
  {
    loading: 'Loading the overview',
    loadError: "Couldn't load the overview right now.",
    retry: 'Try again',
    customize: 'Customize',
    customizeRow: 'Choose what shows on Overview',
    customizeTitle: 'Customize Overview',
    customizeDone: 'Done',
    addTransaction: 'Add transaction',
    totalAssets: 'Total assets',
    manageWallets: 'Manage wallets',
    newWallet: 'Add wallet',
    thisMonth: 'this month',
    add: 'Add',
    transfer: 'Transfer',
    quickAdd: 'Quick add',
    chartLoading: 'Loading the cash flow chart',
    chartError: "Couldn't load the chart.",
    chartRange: 'Chart time range',
    chartEmpty: 'No income or spending yet.',
    income: 'Income',
    expense: 'Expense',
    savingsRate: 'Savings rate',
    jarsTitle: 'Budget',
    jarsLoading: 'Loading the budget on the overview',
    jarsError: "Couldn't load the budget.",
    jarsLink: 'View budget',
    jarsAll: 'View all',
    noPlanTitle: 'No budget plan yet',
    noPlanText: 'Set it up once to see how much each part has left to spend.',
    noPlanAction: 'Set up budget',
    noBuckets: 'The plan has no limits yet.',
    recentTitle: 'Recent transactions',
    recentAll: 'View all',
    todayTitle: "Today's transactions",
    todayAll: 'All',
    today: 'Today',
    yesterday: 'Yesterday',
    todayEmpty: 'No transactions today yet.',
    transactionsLoading: 'Loading transactions on the overview',
    transactionsError: "Couldn't load transactions.",
    earlierError: "Couldn't load the earlier days.",
    categoriesTitle: 'Spending by category',
    categoriesLoading: 'Loading spending by category',
    categoriesError: "Couldn't load spending by category.",
    categoriesEmpty: 'Nothing spent this month yet.',
    otherCategories: 'Other',
    suggestionTitle: 'Suggestion',
    suggestionError: "Couldn't load the suggestion.",
    suggestionLater: 'Later',
    goalsTitle: 'Goals & funds',
    goalsLink: 'All goals',
    goalsLoading: 'Loading goals on the overview',
    goalsError: "Couldn't load goals.",
    goalsEmpty: 'No goals yet.',
    goalsCreate: 'Open goals & funds',
    upcomingTitle: 'Coming up',
    upcomingLoading: 'Loading upcoming payments',
    upcomingError: "Couldn't load upcoming payments.",
    upcomingEmpty: 'Nothing is due in the next 14 days.',
    more: 'See more',
    rowLoading: 'Loading',
    rowError: "Couldn't load",
    blockLoading: 'Loading…',
    blockFailed: "Couldn't load this block",
    search: 'Search',
    addWallet: 'Transfer',
    recurring: 'Recurring',
    thisMonthTitle: 'This month',
    wallets: 'Wallets',
    walletsLoading: 'Loading wallets on the overview',
    walletsError: "Couldn't load wallets.",
    debtsLoading: 'Loading debts on the overview',
    debtsError: "Couldn't load debts.",
    budgetLeft: 'Budget left',
    debtOwed: 'Debt left',
    incomeShare: 'of income',
    noPlanShort: 'No plan yet',
    onPace: 'On pace',
    aheadOfPace: 'Ahead of pace',
    overPlan: 'Over plan',
    noDebts: 'No debts left',
    chartTitle: 'Cash flow',
    filters: 'Filter transactions',
    filterAll: 'All',
    filterExpense: 'Expense',
    filterIncome: 'Income',
    filterTransfer: 'Transfer',
    filterEmpty: 'No transactions in this group',
    columnTitle: 'Transaction',
    columnWallet: 'Wallet',
    columnTime: 'Time',
    columnAmount: 'Amount',
    spentThisMonth: 'Spent this month',
    provisionalIncome: (month) =>
      `Income estimated from ${formatMonthChipLabel(month, 'en')}`,
    jarNoLimit: 'No limit yet',
    paceLegend: 'The vertical mark is even spending up to today',
    customizeIntro:
      'Choose the blocks shown on Overview. The choice is saved in this browser.',
    customizeReset: 'Restore defaults',
    account: 'Account',
    you: 'friend',
    up: 'Up',
    down: 'Down',
    totalWithWallets: (count) =>
      `Total assets · ${count} ${count === 1 ? 'wallet' : 'wallets'}`,
    incomeOfMonth: (month) => `${formatMonthChipLabel(month, 'en')} income`,
    expenseOfMonth: (month) => `${formatMonthChipLabel(month, 'en')} expenses`,
    debtCount: (count) => `${count} ${count === 1 ? 'debt' : 'debts'}`,
    perDay: (amount) => `${amount}/day`,
    sourceAi: 'AI',
    recentCount: (count, days) =>
      `${count} ${count === 1 ? 'transaction' : 'transactions'} in the last ${days === 1 ? 'day' : `${days} days`}`,
    transactionCount: (count) =>
      `${count} ${count === 1 ? 'transaction' : 'transactions'}`,
    seriesMonths: (series, count) =>
      `${series}, ${count} ${count === 1 ? 'month' : 'months'}`,
    monthUntil: (month, day) =>
      `${formatMonthChipLabel(month, 'en')} · to ${day}`,
    chartSubtitle: (count) =>
      `Income and spending, last ${count === 1 ? 'month' : `${count} months`}`,
    goalsSaved: (amount, count) =>
      `Setting aside ${amount} · ${count} ${count === 1 ? 'goal' : 'goals'}`,
    goalsSummary: (count, behind) =>
      `${count} ${count === 1 ? 'goal' : 'goals'}${behind > 0 ? ` · ${behind} behind` : ''}`,
    jarsPeriod: (period) => `Budget for ${period}`,
    allJars: (count) => `All ${count} jars`,
    jarsDays: (elapsed, total, pace, perDay) =>
      `Day ${elapsed}/${total} · pace ${pace}% · ${perDay}/day left`,
    upcomingMonth: (month) => formatShortMonth(month, 'en'),
    upcomingTotal: (count) =>
      `Total of ${count} upcoming ${count === 1 ? 'payment' : 'payments'}`,
    upcomingNone: 'Nothing due in 14 days',
    topCategory: (name, percent) => `${name} is the largest · ${percent}%`,
  },
);

/** The card of a workspace that is not set up yet (ADR-083). */
export const GETTING_STARTED_COPY = defineCopy(
  {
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
  },
  {
    title: 'Get started with FinTrack',
    progress: (done) => `${done}/3 required steps done`,
    done: 'Done',
    optional: 'Optional',
    wallet: 'Create a wallet',
    walletLine: 'The default wallet counts too.',
    transaction: 'Record your first transaction',
    transactionLine: 'Income, spending, or a transfer.',
    budget: 'Choose a budget method',
    budgetLine: 'Split your income the way that suits you.',
    ai: 'Connect AI',
    aiLine: 'Quick add with a natural sentence.',
  },
);

export const WALLET_TYPE_LABELS = defineCopy(
  {
    cash: 'Tiền mặt',
    bank: 'Ngân hàng',
    ewallet: 'Ví điện tử',
    savings: 'Tiết kiệm',
    credit: 'Thẻ tín dụng',
  },
  {
    cash: 'Cash',
    bank: 'Bank',
    ewallet: 'E-wallet',
    savings: 'Savings',
    credit: 'Credit card',
  },
);

const blockLabels = (
  language: Language,
  transactions: string,
): Record<OverviewBlock, string> => ({
  jars: OVERVIEW_COPY[language].jarsTitle,
  transactions,
  categories: OVERVIEW_COPY[language].categoriesTitle,
  suggestion: OVERVIEW_COPY[language].suggestionTitle,
  goals: OVERVIEW_COPY[language].goalsTitle,
  upcoming: OVERVIEW_COPY[language].upcomingTitle,
});

export const BLOCK_LABELS = defineCopy(
  blockLabels('vi', 'Giao dịch'),
  blockLabels('en', 'Transactions'),
);

/** The words of the helpers below, which put figures into sentences. */
const WORDS = defineCopy(
  {
    morning: 'Chào buổi sáng',
    afternoon: 'Chào buổi chiều',
    evening: 'Chào buổi tối',
    million: ' tr',
    lastDayOfMonth: 'ngày cuối tháng',
    daysLeft: (days: number) => `còn ${days} ngày`,
    otherIncome: 'khác',
    autoPay: (day: string) => `Tự trừ ${day}`,
    dueToday: (day: string) => `Hạn hôm nay · ${day}`,
    dueIn: (day: string, days: number) => `Hạn ${day} · còn ${days} ngày`,
    periodMonth: (month: string) => `tháng ${Number(month.slice(5))}`,
    setAside: 'đã để dành đủ',
    settingAside: 'để dành · chưa đủ',
    over: 'vượt kế hoạch',
    noLimit: 'chưa có hạn mức',
    nearlyUsed: (days: number) => `sắp hết · ${days} ngày`,
    nearlyUsedLastDay: 'sắp hết · ngày cuối tháng',
    leftToSpend: 'còn lại để tiêu',
    neededPerMonth: (amount: string) => `Cần ${amount} mỗi tháng`,
    due: (month: string) => `Hạn ${month}`,
    since: (day: string) => `so với ${day}`,
    aboutSame: (before: string) => `Gần bằng ${before}`,
    percentAgainst: (percent: string, before: string) =>
      `${percent}% so với ${before}`,
    rose: (percent: string, before: string) =>
      ` tăng ${percent}% so với cùng kỳ ${before}`,
    unchanged: (words: string) => `Không đổi ${words}`,
    debtDue: (name: string, day: string) => `${name} đến hạn ${day}`,
    payCard: (amount: string) => `Trả đủ ${amount} trước hạn để tránh lãi.`,
    payDebt: (amount: string) => `Cần trả ${amount} trước hạn.`,
    viewDebt: 'Xem khoản nợ',
    bucketHigh: (name: string, percent: string) =>
      `${name} đã dùng ${percent}%`,
    bucketSpent: (spent: string, limit: string) =>
      `Đã chi ${spent} trên hạn mức ${limit}.`,
    viewBudget: 'Xem ngân sách',
    goalBehind: (name: string) => `${name} cần góp thêm`,
    goalProgress: (
      saved: string,
      target: string,
      deadline: string,
      needed: string,
    ) =>
      `Đã có ${saved} trên ${target}, hạn ${deadline}. Cần góp ${needed} mỗi tháng.`,
    viewGoal: 'Xem mục tiêu',
    categoryUp: (name: string, percent: string) =>
      `${name} tháng này nhiều hơn ${percent}%`,
    categorySpent: (spent: string, average: string) =>
      `Đã chi ${spent}. Trung bình các tháng trước là ${average}.`,
  },
  {
    morning: 'Good morning',
    afternoon: 'Good afternoon',
    evening: 'Good evening',
    million: 'm',
    lastDayOfMonth: 'last day of the month',
    daysLeft: (days) => `${days} ${days === 1 ? 'day' : 'days'} left`,
    otherIncome: 'other',
    autoPay: (day) => `Auto-paid ${day}`,
    dueToday: (day) => `Due today · ${day}`,
    dueIn: (day, days) =>
      `Due ${day} · in ${days} ${days === 1 ? 'day' : 'days'}`,
    periodMonth: (month) => formatMonthChipLabel(month, 'en'),
    setAside: 'fully set aside',
    settingAside: 'set aside · not enough yet',
    over: 'over plan',
    noLimit: 'no limit yet',
    nearlyUsed: (days) =>
      `almost used · ${days} ${days === 1 ? 'day' : 'days'}`,
    nearlyUsedLastDay: 'almost used · last day',
    leftToSpend: 'left to spend',
    neededPerMonth: (amount) => `Needs ${amount} a month`,
    due: (month) => `Due ${month}`,
    since: (day) => `vs ${day}`,
    aboutSame: (before) => `About the same as ${before}`,
    percentAgainst: (percent, before) => `${percent}% vs ${before}`,
    rose: (percent, before) =>
      ` is up ${percent}% from the same days of ${before}`,
    unchanged: (words) => `No change ${words}`,
    debtDue: (name, day) => `${name} is due ${day}`,
    payCard: (amount) =>
      `Pay the full ${amount} before the due date to avoid interest.`,
    payDebt: (amount) => `Pay ${amount} before the due date.`,
    viewDebt: 'View debt',
    bucketHigh: (name, percent) => `${name} is ${percent}% used`,
    bucketSpent: (spent, limit) => `Spent ${spent} of the ${limit} limit.`,
    viewBudget: 'View budget',
    goalBehind: (name) => `${name} needs more`,
    goalProgress: (saved, target, deadline, needed) =>
      `${saved} of ${target} saved, due ${deadline}. Add ${needed} a month.`,
    viewGoal: 'View goal',
    categoryUp: (name, percent) => `${name} is up ${percent}% this month`,
    categorySpent: (spent, average) =>
      `Spent ${spent}. Earlier months averaged ${average}.`,
  },
);

/** By the hour on the workspace's clock. */
export function greeting(hour: number, language: Language = 'vi'): string {
  const words = WORDS[language];
  if (hour < 12) return words.morning;
  return hour < 18 ? words.afternoon : words.evening;
}

/**
 * "5,2 tr" and "640k" as the legends and summary rows write amounts: rounded to
 * the nearest 10.000 ₫ from a million on, and to the nearest 1.000 ₫ below.
 * Only for a glance: a row or the pill beside it says the exact figure.
 */
export function compactMoney(
  amount: bigint,
  language: Language = 'vi',
): string {
  if (amount < 1_000n) return money(amount);
  const thousands = (amount + 500n) / 1_000n;
  if (thousands < 1_000n) return `${thousands}k`;
  const hundredths = (amount + 5_000n) / 10_000n;
  const decimals = (hundredths % 100n)
    .toString()
    .padStart(2, '0')
    .replace(/0+$/, '');
  const whole = formatVnd(hundredths / 100n);
  return `${whole}${decimals && `,${decimals}`}${WORDS[language].million}`;
}

/** The days of the month after today. */
export function daysLeftText(today: string, language: Language = 'vi'): string {
  const last = Number(getMonthBounds(today.slice(0, 7)).to.slice(8));
  const left = last - Number(today.slice(8));
  const words = WORDS[language];
  return left === 0 ? words.lastDayOfMonth : words.daysLeft(left);
}

/** "Lương 28 tr · Freelance 2,5 tr · khác 1,5 tr", the largest first. */
export function incomeBreakdown(
  categories: readonly OverviewCategory[],
  language: Language = 'vi',
): string {
  const part = (name: string, amount: bigint) =>
    `${name} ${compactMoney(amount, language)}`;
  if (categories.length <= 3) {
    return categories.map((each) => part(each.name, each.amount)).join(' · ');
  }
  const rest = categories.slice(2).reduce((sum, each) => sum + each.amount, 0n);
  return [
    ...categories.slice(0, 2).map((each) => part(each.name, each.amount)),
    part(WORDS[language].otherIncome, rest),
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

export function upcomingLine(
  payment: UpcomingPayment,
  today: string,
  language: Language = 'vi',
): string {
  const words = WORDS[language];
  const day = shortDay(payment.dueOn);
  if (payment.type === 'recurring') return words.autoPay(day);
  const left = daysFrom(today, payment.dueOn);
  return left <= 0 ? words.dueToday(day) : words.dueIn(day, left);
}

/** "tháng 11" for a calendar month, and the two days for any other period. */
export function periodText(
  period: BudgetPeriod,
  language: Language = 'vi',
): string {
  const month = period.start.slice(0, 7);
  const bounds = getMonthBounds(month);
  return period.start === bounds.from && period.end === bounds.to
    ? WORDS[language].periodMonth(month)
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
export function jarState(
  bucket: BudgetBucketView,
  pace: BudgetPace,
  language: Language = 'vi',
): JarState {
  const words = WORDS[language];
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
      limit > 0n && spent >= limit ? words.setAside : words.settingAside,
    );
  }
  if (spent > limit) return state(spent - limit, words.over, true);
  if (limit === 0n) return state(0n, words.noLimit);
  if (spent * 100n > limit * 85n) {
    const days = pace.totalDays - pace.elapsedDays;
    return state(
      limit - spent,
      days > 0 ? words.nearlyUsed(days) : words.nearlyUsedLastDay,
      true,
    );
  }
  return state(limit - spent, words.leftToSpend);
}

/** The third line of a goal; the fund's one follows S05. */
export function goalLine(goal: Goal, language: Language = 'vi'): string {
  if (goal.kind === 'emergency') {
    const projection = fundProjection(goal, language);
    if (projection !== null) return projection;
    return goal.runwayTenths === null
      ? GOALS_COPY[language].noBasis
      : fundHeading(goal, language);
  }
  if (goal.status === 'behind' && goal.neededPerMonth !== null) {
    return WORDS[language].neededPerMonth(money(goal.neededPerMonth));
  }
  return WORDS[language].due(monthText(goal.deadline!));
}

const signOf = (amount: bigint) => (amount > 0n ? '+' : amount < 0n ? '−' : '');

const sizeOf = (amount: bigint) => (amount < 0n ? -amount : amount);

/**
 * How the total moved since a day of last month (ADR-069): the percent of the
 * pill, to one decimal toward zero, and the amount with that day. Without
 * anything held then, there is no percent.
 */
export function totalChange(
  change: {
    day: string;
    previous: bigint;
    amount: bigint;
  },
  language: Language = 'vi',
): { up: boolean; percent: string | null; amount: string; since: string } {
  const { previous, amount } = change;
  const tenths = previous > 0n ? (sizeOf(amount) * 1_000n) / previous : null;
  return {
    up: amount >= 0n,
    percent:
      tenths === null ? null : `${formatVnd(tenths / 10n)},${tenths % 10n}%`,
    amount: `${signOf(amount)}${money(sizeOf(amount))}`,
    since: WORDS[language].since(shortDay(change.day)),
  };
}

/** What moved in a wallet since day 1, short, as its card and row say it. */
export function walletChange(
  amount: bigint,
  language: Language = 'vi',
): string {
  return `${signOf(amount)}${compactMoney(sizeOf(amount), language)} ${OVERVIEW_COPY[language].thisMonth}`;
}

/** The month before `YYYY-MM`'s, as "T10". */
function monthBefore(month: string, language: Language): string {
  const before = ((Number(month.slice(5)) + 10) % 12) + 1;
  return formatShortMonth(`${month.slice(0, 4)}-${before}`, language);
}

/** How spending compares with the month before over the same days. */
export function spendingChange(
  total: bigint,
  previous: bigint,
  month: string,
  language: Language = 'vi',
): { text: string; lower: boolean } | null {
  if (previous === 0n) return null;
  const before = monthBefore(month, language);
  // Toward zero, so that a change under 1% reads as none.
  const percent = ((total - previous) * 100n) / previous;
  if (percent === 0n) {
    return { text: WORDS[language].aboutSame(before), lower: false };
  }
  const sign = percent < 0n ? '−' : '+';
  const size = formatVnd(percent < 0n ? -percent : percent);
  return {
    text: WORDS[language].percentAgainst(`${sign}${size}`, before),
    lower: percent < 0n,
  };
}

/**
 * The category whose spending rose the most in đồng against the same days of
 * last month, among those with something to compare with and a rise of 1% or
 * more (ADR-068). The percent is rounded down.
 */
export function categoryRise(
  categories: readonly OverviewSpendingCategory[],
  month: string,
  language: Language = 'vi',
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
    rest: WORDS[language].rose(
      formatVnd(percent),
      monthBefore(month, language),
    ),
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
  language: Language = 'vi',
): Comparison | null {
  if (previous === 0n) return null;
  const before = monthBefore(month, language);
  const percent = (sizeOf(total - previous) * 100n) / previous;
  if (percent === 0n) {
    return { chip: null, words: WORDS[language].aboutSame(before) };
  }
  const up = total > previous;
  return {
    chip: { up, text: `${formatVnd(percent)}%`, good: up === (good === 'up') },
    words: WORDS[language].since(before),
  };
}

/**
 * What is owed against the end of last month, in short amounts; less is good
 * news. Null with fewer than two points.
 */
export function debtComparison(
  points: readonly { owed: bigint }[],
  month: string,
  language: Language = 'vi',
): Comparison | null {
  const before = points.at(-2);
  if (!before) return null;
  const moved = points.at(-1)!.owed - before.owed;
  const words = WORDS[language].since(monthBefore(month, language));
  if (moved === 0n) {
    return { chip: null, words: WORDS[language].unchanged(words) };
  }
  const up = moved > 0n;
  return {
    chip: { up, text: compactMoney(sizeOf(moved), language), good: !up },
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
  language: Language = 'vi',
): SuggestionWords {
  const words = WORDS[language];
  switch (suggestion.type) {
    case 'debt_due': {
      const day = shortDay(suggestion.dueOn);
      return {
        title: words.debtDue(suggestion.debtName, day),
        text:
          suggestion.kind === 'credit_card'
            ? words.payCard(money(suggestion.amount))
            : words.payDebt(money(suggestion.amount)),
        action: words.viewDebt,
      };
    }
    case 'bucket_high':
      return {
        title: words.bucketHigh(suggestion.bucketName, `${suggestion.percent}`),
        text: words.bucketSpent(
          money(suggestion.spent),
          money(suggestion.limit),
        ),
        action: words.viewBudget,
      };
    case 'goal_behind':
      return {
        title: words.goalBehind(suggestion.goalName),
        text: words.goalProgress(
          money(suggestion.saved),
          money(suggestion.target),
          monthText(suggestion.deadline),
          money(suggestion.neededPerMonth),
        ),
        action: words.viewGoal,
      };
    case 'category_up':
      return {
        title: words.categoryUp(
          suggestion.categoryName,
          `${suggestion.percent}`,
        ),
        text: words.categorySpent(
          money(suggestion.spent),
          money(suggestion.average),
        ),
        action: words.viewBudget,
      };
  }
}
