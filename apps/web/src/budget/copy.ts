import {
  formatVnd,
  type BucketStatus,
  type BudgetMethod,
  type Language,
} from '@fintrack/shared';
import { defineCopy } from '@fintrack/ui';

/** What S08 says about each method: S-Empty-Desktop.dc.html:33-49. */
export const METHOD_COPY = defineCopy(
  {
    jars: {
      name: '6 chiếc lọ',
      description:
        'Chia thu nhập vào 6 lọ: thiết yếu, tiết kiệm, giáo dục, hưởng thụ, tự do tài chính, cho đi.',
      forWhom: 'Cân bằng giữa sống hôm nay và để dành.',
      /** The ratio bar of the card, in the canvas' order. */
      segments: [55, 10, 10, 10, 10, 5],
    },
    fifty_thirty_twenty: {
      name: '50/30/20',
      description: '50% nhu cầu, 30% mong muốn, 20% tiết kiệm và trả nợ.',
      forWhom: 'Người mới bắt đầu quản lý tiền.',
      segments: [50, 30, 20],
    },
    envelopes: {
      name: 'Phong bì',
      description: 'Mỗi nhóm danh mục một phong bì. Hết phong bì là dừng chi.',
      forWhom: 'Người hay chi lố ở vài danh mục.',
      segments: [30, 20, 15, 15, 20],
    },
    zero_based: {
      name: 'Zero-based',
      description: 'Giao việc cho từng đồng tới khi còn 0 ₫ chưa phân bổ.',
      forWhom: 'Người thích kiểm soát chi tiết.',
      segments: [40, 25, 20, 15],
    },
  },
  {
    jars: {
      name: '6 jars',
      description:
        'Split income into 6 jars: essentials, savings, education, enjoyment, financial freedom, giving.',
      forWhom: 'Balancing life today with saving.',
      segments: [55, 10, 10, 10, 10, 5],
    },
    fifty_thirty_twenty: {
      name: '50/30/20',
      description: '50% needs, 30% wants, 20% savings and debt repayment.',
      forWhom: 'People new to managing money.',
      segments: [50, 30, 20],
    },
    envelopes: {
      name: 'Envelopes',
      description:
        'One envelope per category group. When it is empty, spending stops.',
      forWhom: 'People who often overspend in a few categories.',
      segments: [30, 20, 15, 15, 20],
    },
    zero_based: {
      name: 'Zero-based',
      description: 'Give every dong a job until 0 ₫ is left unassigned.',
      forWhom: 'People who like detailed control.',
      segments: [40, 25, 20, 15],
    },
  },
);

export const METHOD_ORDER: readonly BudgetMethod[] = [
  'jars',
  'fifty_thirty_twenty',
  'envelopes',
  'zero_based',
];

/** The words of each state; a colour or a bar never carries the meaning alone. */
export const STATUS_COPY = defineCopy(
  {
    on_pace: 'Trong nhịp',
    ahead_of_pace: 'Nhanh hơn nhịp',
    over_plan: 'Vượt kế hoạch',
  },
  {
    on_pace: 'On pace',
    ahead_of_pace: 'Ahead of pace',
    over_plan: 'Over plan',
  },
);

export const STATUS_TONES: Record<
  BucketStatus,
  'success' | 'warning' | 'danger'
> = {
  on_pace: 'success',
  ahead_of_pace: 'warning',
  over_plan: 'danger',
};

/** The sentences that the helpers below put figures into. */
const WORDS = defineCopy(
  {
    million: ' tr',
    overPlan: (amount: string) => `Vượt kế hoạch ${amount} ₫`,
    aheadOfPace: (amount: string) => `Vượt nhịp ${amount} ₫`,
    underPace: (amount: string) => `Còn dư ${amount} so với nhịp`,
    remaining: (left: string, perDay: string) =>
      `Còn ${left} ₫ · ${perDay} ₫/ngày`,
    split: (jars: boolean) =>
      `Ngày lương tự chia vào ${jars ? '6 lọ' : '3 nhóm'}`,
    offer: (from: string, to: string, amount: string) =>
      `Kỳ ${from}–${to} còn dư ${amount}`,
    limit: (amount: string) => `Chỉ chuyển được tối đa ${amount} ₫.`,
    period: (from: string, to: string, method: string) =>
      `Kỳ ${from} – ${to} · ${method}`,
    periodClosed: 'kỳ đã chốt',
    perDay: (amount: string) => `${amount} ₫/ngày`,
    setAside: (full: boolean) => `Lọ để dành · ${full ? 'đã đủ' : 'chưa đủ'}`,
    onPaceLeft: (amount: string) => `Trong nhịp · còn ${amount}`,
  },
  {
    million: 'm',
    overPlan: (amount) => `Over plan by ${amount} ₫`,
    aheadOfPace: (amount) => `Ahead of pace by ${amount} ₫`,
    underPace: (amount) => `${amount} under pace`,
    remaining: (left, perDay) => `${left} ₫ left · ${perDay} ₫/day`,
    split: (jars) => `On payday, split into ${jars ? '6 jars' : '3 groups'}`,
    offer: (from, to, amount) => `Period ${from}–${to} has ${amount} left over`,
    limit: (amount) => `You can move at most ${amount} ₫.`,
    period: (from, to, method) => `Period ${from} – ${to} · ${method}`,
    periodClosed: 'period closed',
    perDay: (amount) => `${amount} ₫/day`,
    setAside: (full) => `Savings jar · ${full ? 'full' : 'not full yet'}`,
    onPaceLeft: (amount) => `On pace · ${amount} left`,
  },
);

/** A short amount, as the pace lines of S04 write it: "2,33 tr". */
export function shortVnd(amount: bigint, language: Language = 'vi'): string {
  const million = 1_000_000n;
  if (amount < million) return `${formatVnd(amount)} ₫`;
  const whole = amount / million;
  const hundredths = ((amount % million) / 10_000n).toString().padStart(2, '0');
  return `${formatVnd(whole)},${hundredths}${WORDS[language].million}`;
}

/** "25/11" from a calendar day. */
export function dayLabel(date: string): string {
  const [, month, day] = date.split('-');
  return `${Number(day)}/${Number(month)}`;
}

/**
 * How a bucket stands, said in words. The under-pace distance is measured from
 * the part of the limit that the elapsed days allow, not from the whole limit.
 */
export function paceText(
  status: BucketStatus,
  spent: bigint,
  limit: bigint,
  expected: bigint,
  language: Language = 'vi',
): string {
  const words = WORDS[language];
  if (status === 'over_plan') {
    return words.overPlan(formatVnd(spent - limit));
  }
  if (status === 'ahead_of_pace') {
    return words.aheadOfPace(formatVnd(spent - expected));
  }
  const under = expected > spent ? expected - spent : 0n;
  return words.underPace(shortVnd(under, language));
}

/** The fixed chart order of the canvas, for the jars and the ratio strip. */
export const SEGMENT_COLORS = [
  'bg-chart-1',
  'bg-chart-7',
  'bg-chart-3',
  'bg-chart-4',
  'bg-chart-2',
  'bg-chart-5',
  'bg-chart-6',
] as const;

/** A share in basis points as the words of a card say it: "16,67%". */
export function shareLabel(shareBps: number): string {
  const whole = Math.trunc(shareBps / 100);
  const hundredths = shareBps % 100;
  return hundredths === 0
    ? `${whole}%`
    : `${whole},${hundredths.toString().padStart(2, '0')}%`;
}

/** Reads a typed percentage into basis points, or null when it is not one. */
export function parseShareBps(text: string): number | null {
  const normalized = text.replace(',', '.').trim();
  if (!/^\d{1,3}(\.\d{0,2})?$/.test(normalized)) return null;
  const [whole, fraction = ''] = normalized.split('.');
  return Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
}

/** The footer of a card: what is left, and what that allows per remaining day. */
export function remainingText(
  limit: bigint,
  spent: bigint,
  pace: { elapsedDays: number; totalDays: number },
  language: Language = 'vi',
): string {
  const left = limit > spent ? limit - spent : 0n;
  const days = Math.max(pace.totalDays - pace.elapsedDays + 1, 1);
  const perDay = left / BigInt(days);
  return WORDS[language].remaining(formatVnd(left), formatVnd(perDay));
}

/** A whole percentage of a limit, for a bar that never overflows it. */
export function percentOf(part: bigint, whole: bigint): number {
  if (whole <= 0n) return 0;
  const percent = Number((part * 100n) / whole);
  return Math.min(Math.max(percent, 0), 100);
}

/** How much of the period has passed, in whole percent. */
export function pacePercent(pace: {
  elapsedDays: number;
  totalDays: number;
}): number {
  if (pace.totalDays <= 0) return 0;
  return Math.round((pace.elapsedDays * 100) / pace.totalDays);
}

/** The words of the automation block of S04 (ADR-040). */
export const AUTOMATION_COPY = defineCopy(
  {
    title: 'Quy tắc tự động',
    loading: 'Đang tải quy tắc tự động',
    loadError: 'Không tải được quy tắc tự động.',
    retry: 'Thử lại',
    memberNote: 'Chỉ chủ sở hữu đổi được các quy tắc này.',
    splitText: 'Lấy thu nhập của kỳ từ khoản Lương, một lần mỗi kỳ',
    splitDone: 'Kỳ này đã chia theo lương',
    alertTitle: 'Báo khi lọ dùng quá 85%',
    alertText: 'Bật hoặc tắt trong cài đặt thông báo của bạn',
    leftoverTitle: 'Tiền thừa cuối kỳ sang Tiết kiệm',
    leftoverText: 'Gợi ý khi kỳ đóng, chỉ chuyển khi bạn xác nhận',
    offerAction: 'Chuyển tiền dư',
    sheetText:
      'Chỉ ghi một giao dịch chuyển ví khi bạn xác nhận. Hạn mức và kỳ đã đóng không đổi.',
    amount: 'Số tiền',
    atMost: (amount: string) => `Tối đa ${amount} ₫`,
    from: 'Từ ví',
    to: 'Về ví',
    walletEmpty: 'Chọn ví',
    submit: 'Chuyển',
    cancel: 'Huỷ',
    sameWallet: 'Chọn hai ví khác nhau.',
    needWallet: 'Chọn ví.',
    needAmount: 'Nhập số tiền.',
    conflict: 'Gợi ý này đã cũ hoặc đã được chuyển.',
    failed: 'Không lưu được. Vui lòng thử lại.',
    noWallets: 'Cần ít nhất hai ví, không tính thẻ tín dụng.',
  },
  {
    title: 'Automation rules',
    loading: 'Loading the automation rules',
    loadError: "Couldn't load the automation rules.",
    retry: 'Try again',
    memberNote: 'Only the owner can change these rules.',
    splitText: "Takes the period's income from Salary, once a period",
    splitDone: 'This period is already split from the salary',
    alertTitle: 'Alert when a jar is over 85% used',
    alertText: 'Turn on or off in your notification settings',
    leftoverTitle: 'Move period-end leftover to Savings',
    leftoverText:
      'Suggested when the period closes, moved only when you confirm',
    offerAction: 'Move leftover',
    sheetText:
      'A transfer is recorded only when you confirm. Limits and closed periods do not change.',
    amount: 'Amount',
    atMost: (amount) => `At most ${amount} ₫`,
    from: 'From wallet',
    to: 'To wallet',
    walletEmpty: 'Choose a wallet',
    submit: 'Transfer',
    cancel: 'Cancel',
    sameWallet: 'Choose two different wallets.',
    needWallet: 'Choose a wallet.',
    needAmount: 'Enter an amount.',
    conflict: 'This suggestion is out of date or was already moved.',
    failed: "Couldn't save. Please try again.",
    noWallets: 'You need at least two wallets, not counting credit cards.',
  },
);

/** "Gồm 6 lọ" and "3 nhóm": what the split divides the income into. */
export function splitTitle(
  method: BudgetMethod,
  language: Language = 'vi',
): string {
  return WORDS[language].split(method === 'jars');
}

export function offerText(
  period: { periodStart: string; periodEnd: string },
  amount: bigint,
  language: Language = 'vi',
): string {
  return WORDS[language].offer(
    dayLabel(period.periodStart),
    dayLabel(period.periodEnd),
    shortVnd(amount, language),
  );
}

export function limitText(amount: bigint, language: Language = 'vi'): string {
  return WORDS[language].limit(formatVnd(amount));
}

// The words of S04 and S08 as redesigned (ADR-051). The helpers above also feed
// the overview, which keeps its own wording.

export const BUDGET_COPY = defineCopy(
  {
    title: 'Ngân sách',
    setupTitle: 'Thiết lập ngân sách',
    /** The line of a phone, as its board writes it. */
    setupShort: 'Chọn cách chia thu nhập',
    setupLine:
      'Chọn cách chia thu nhập. Đổi được bất kỳ lúc nào, dữ liệu chi tiêu giữ nguyên.',
    methods: 'Phương pháp',
    loading: 'Đang tải ngân sách',
    loadingText: 'Đang tải…',
    loadError: 'Không tải được ngân sách. Vui lòng thử lại.',
    saveError: 'Không lưu được ngân sách. Vui lòng thử lại.',
    retry: 'Thử lại',
    search: 'Tìm kiếm',
    paceTitle: 'Nhịp là gì?',
    paceText: (elapsed: number, total: number, percent: number) =>
      `Hôm nay là ngày ${elapsed}/${total}, nếu chi đều tay thì mỗi lọ đã dùng khoảng ${percent}%. Vạch dọc trên thanh đánh dấu mức đó.`,
    settingsTitle: 'Thiết lập kỳ',
    unmappedTitle: 'Chưa phân loại',
    unmappedText:
      'Những danh mục này chưa thuộc lọ nào, nên đứng riêng thay vì bị gộp vào Khác. Số đã chi ở trên đã tính cả chúng.',
    saving: 'Để dành',
    editLimit: 'Sửa hạn mức',
    stopEditing: 'Thôi sửa',
    saveLimit: 'Lưu hạn mức',
    newLimit: 'Hạn mức mới',
    envelopeLimit: 'Hạn mức của phong bì',
    cancel: 'Huỷ',
    coverFrom: (source: string) => `Bù từ ${source}`,
    coverTitle: (amount: bigint, bucket: string, source: string) =>
      `Bù ${formatVnd(amount)} ₫ cho ${bucket} từ ${source}?`,
    coverText:
      'Chỉ hai hạn mức đổi, tổng không đổi và không có giao dịch nào được ghi.',
    coverConfirm: 'Xác nhận bù',
    closedNotice: 'Đã chốt kỳ. Kế hoạch đang mở vẫn là kỳ hiện tại.',
    categoriesLoading: 'Đang tải danh mục',
    categoriesError: 'Không tải được danh mục.',
    walletsLoading: 'Đang tải ví',
    walletsError: 'Không tải được ví.',
    // The figures and the status of the open period.
    leftThisPeriod: 'Còn lại kỳ này',
    perDayLeft: (amount: string, days: number) =>
      `${amount} ₫/ngày · còn ${days} ngày`,
    income: 'Thu nhập',
    spent: 'Đã chi',
    setAside: 'Đã để dành',
    unassigned: 'Chưa phân bổ',
    planActive: 'Kế hoạch đang chạy',
    planDraft: 'Bản nháp · còn tiền chưa phân bổ',
    paceDay: (percent: number, elapsed: number, total: number) =>
      `Nhịp ${percent}% · ngày ${elapsed}/${total}`,
  },
  {
    title: 'Budget',
    setupTitle: 'Set up budget',
    setupShort: 'Choose how to split income',
    setupLine:
      'Choose how to split income. You can change it at any time; spending data stays.',
    methods: 'Method',
    loading: 'Loading the budget',
    loadingText: 'Loading…',
    loadError: "Couldn't load the budget. Please try again.",
    saveError: "Couldn't save the budget. Please try again.",
    retry: 'Try again',
    search: 'Search',
    paceTitle: 'What is pace?',
    paceText: (elapsed, total, percent) =>
      `Today is day ${elapsed}/${total}. Spending evenly, each jar would be about ${percent}% used. The vertical mark on a bar shows that level.`,
    settingsTitle: 'Period setup',
    unmappedTitle: 'Uncategorized',
    unmappedText:
      'These categories belong to no jar yet, so they stand apart instead of being added to Other. The spent figure above already includes them.',
    saving: 'Saving',
    editLimit: 'Edit limit',
    stopEditing: 'Stop editing',
    saveLimit: 'Save limit',
    newLimit: 'New limit',
    envelopeLimit: 'Envelope limit',
    cancel: 'Cancel',
    coverFrom: (source) => `Cover from ${source}`,
    coverTitle: (amount, bucket, source) =>
      `Cover ${formatVnd(amount)} ₫ for ${bucket} from ${source}?`,
    coverText:
      'Only the two limits change. The total stays the same and no transaction is recorded.',
    coverConfirm: 'Confirm cover',
    closedNotice: 'Period closed. The open plan is still the current period.',
    categoriesLoading: 'Loading categories',
    categoriesError: "Couldn't load categories.",
    walletsLoading: 'Loading wallets',
    walletsError: "Couldn't load wallets.",
    leftThisPeriod: 'Left this period',
    perDayLeft: (amount, days) =>
      `${amount} ₫/day · ${days} ${days === 1 ? 'day' : 'days'} left`,
    income: 'Income',
    spent: 'Spent',
    setAside: 'Set aside',
    unassigned: 'Unassigned',
    planActive: 'Plan is running',
    planDraft: 'Draft · money still unassigned',
    paceDay: (percent, elapsed, total) =>
      `Pace ${percent}% · day ${elapsed}/${total}`,
  },
);

/** "01/12", as the header of the redesign writes a day. */
export function paddedDay(date: string): string {
  const [, month, day] = date.split('-');
  return `${day}/${month}`;
}

export function periodLine(
  period: { start: string; end: string },
  method: BudgetMethod,
  closed: boolean,
  language: Language = 'vi',
): string {
  const words = WORDS[language];
  const line = words.period(
    paddedDay(period.start),
    paddedDay(period.end),
    METHOD_COPY[language][method].name,
  );
  return closed ? `${line} · ${words.periodClosed}` : line;
}

type Pace = { elapsedDays: number; totalDays: number };

/** The days of the period that still count, today among them. */
export function daysLeft(pace: Pace): number {
  return Math.max(pace.totalDays - pace.elapsedDays + 1, 1);
}

/** What is left of a limit for each day that still counts. */
export function perDayText(
  limit: bigint,
  spent: bigint,
  pace: Pace,
  language: Language = 'vi',
): string {
  const left = limit > spent ? limit - spent : 0n;
  return WORDS[language].perDay(formatVnd(left / BigInt(daysLeft(pace))));
}

/** The line under the bar of a card; a jar to set aside has no pace. */
export function cardPaceText(
  status: BucketStatus | null,
  spent: bigint,
  limit: bigint,
  expected: bigint,
  language: Language = 'vi',
): string {
  const words = WORDS[language];
  if (status === null) {
    return words.setAside(limit > 0n && spent >= limit);
  }
  if (status === 'on_pace') {
    const left = limit > spent ? limit - spent : 0n;
    return words.onPaceLeft(shortVnd(left, language));
  }
  return paceText(status, spent, limit, expected, language);
}
