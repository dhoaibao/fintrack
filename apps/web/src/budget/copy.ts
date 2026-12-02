import {
  formatVnd,
  type BucketStatus,
  type BudgetMethod,
} from '@fintrack/shared';

/** What S08 says about each method: S-Empty-Desktop.dc.html:33-49. */
export const METHOD_COPY: Record<
  BudgetMethod,
  {
    name: string;
    description: string;
    forWhom: string;
    /** The ratio bar of the card, in the canvas' order. */
    segments: readonly number[];
  }
> = {
  jars: {
    name: '6 chiếc lọ',
    description:
      'Chia thu nhập vào 6 lọ: thiết yếu, tiết kiệm, giáo dục, hưởng thụ, tự do tài chính, cho đi.',
    forWhom: 'Cân bằng giữa sống hôm nay và để dành.',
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
};

export const METHOD_ORDER: readonly BudgetMethod[] = [
  'jars',
  'fifty_thirty_twenty',
  'envelopes',
  'zero_based',
];

/** The words of each state; a colour or a bar never carries the meaning alone. */
export const STATUS_COPY: Record<
  BucketStatus,
  { label: string; tone: 'success' | 'warning' | 'danger' }
> = {
  on_pace: { label: 'Trong nhịp', tone: 'success' },
  ahead_of_pace: { label: 'Nhanh hơn nhịp', tone: 'warning' },
  over_plan: { label: 'Vượt kế hoạch', tone: 'danger' },
};

/** A short amount, as the pace lines of S04 write it: "2,33 tr". */
export function shortVnd(amount: bigint): string {
  const million = 1_000_000n;
  if (amount < million) return `${formatVnd(amount)} ₫`;
  const whole = amount / million;
  const hundredths = ((amount % million) / 10_000n).toString().padStart(2, '0');
  return `${formatVnd(whole)},${hundredths} tr`;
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
): string {
  if (status === 'over_plan') {
    return `Vượt kế hoạch ${formatVnd(spent - limit)} ₫`;
  }
  if (status === 'ahead_of_pace') {
    return `Vượt nhịp ${formatVnd(spent - expected)} ₫`;
  }
  const under = expected > spent ? expected - spent : 0n;
  return `Còn dư ${shortVnd(under)} so với nhịp`;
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
): string {
  const left = limit > spent ? limit - spent : 0n;
  const days = Math.max(pace.totalDays - pace.elapsedDays + 1, 1);
  const perDay = left / BigInt(days);
  return `Còn ${formatVnd(left)} ₫ · ${formatVnd(perDay)} ₫/ngày`;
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
export const AUTOMATION_COPY = {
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
} as const;

/** "Gồm 6 lọ" and "3 nhóm": what the split divides the income into. */
export function splitTitle(method: BudgetMethod): string {
  return `Ngày lương tự chia vào ${method === 'jars' ? '6 lọ' : '3 nhóm'}`;
}

export function offerText(
  period: { periodStart: string; periodEnd: string },
  amount: bigint,
): string {
  return `Kỳ ${dayLabel(period.periodStart)}–${dayLabel(period.periodEnd)} còn dư ${shortVnd(amount)}`;
}

export function limitText(amount: bigint): string {
  return `Chỉ chuyển được tối đa ${formatVnd(amount)} ₫.`;
}

// The words of S04 and S08 as redesigned (ADR-051). The helpers above also feed
// the overview, which keeps its own wording.

export const BUDGET_COPY = {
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
  retry: 'Thử lại',
  search: 'Tìm kiếm',
  addTransaction: 'Thêm giao dịch',
  addHint: 'Bấm giữ để nhập nhanh',
  paceTitle: 'Nhịp là gì?',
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
} as const;

/** "01/12", as the header of the redesign writes a day. */
export function paddedDay(date: string): string {
  const [, month, day] = date.split('-');
  return `${day}/${month}`;
}

export function periodLine(
  period: { start: string; end: string },
  method: BudgetMethod,
  closed: boolean,
): string {
  const line = `Kỳ ${paddedDay(period.start)} – ${paddedDay(period.end)} · ${METHOD_COPY[method].name}`;
  return closed ? `${line} · kỳ đã chốt` : line;
}

type Pace = { elapsedDays: number; totalDays: number };

/** The days of the period that still count, today among them. */
export function daysLeft(pace: Pace): number {
  return Math.max(pace.totalDays - pace.elapsedDays + 1, 1);
}

/** What is left of a limit for each day that still counts. */
export function perDayText(limit: bigint, spent: bigint, pace: Pace): string {
  const left = limit > spent ? limit - spent : 0n;
  return `${formatVnd(left / BigInt(daysLeft(pace)))} ₫/ngày`;
}

/** The line under the bar of a card; a jar to set aside has no pace. */
export function cardPaceText(
  status: BucketStatus | null,
  spent: bigint,
  limit: bigint,
  expected: bigint,
): string {
  if (status === null) {
    return `Lọ để dành · ${limit > 0n && spent >= limit ? 'đã đủ' : 'chưa đủ'}`;
  }
  if (status === 'on_pace') {
    return `Trong nhịp · còn ${shortVnd(limit > spent ? limit - spent : 0n)}`;
  }
  return paceText(status, spent, limit, expected);
}
