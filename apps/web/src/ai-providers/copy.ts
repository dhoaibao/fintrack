/** The words and formats of screen S07 (ADR-020). */
import {
  MAX_AI_PROVIDERS,
  type AiLastCall,
  type AiProtocol,
  type AiProvider,
  type AiProviderTest,
  type QuickAddFigures,
} from '@fintrack/shared';

export interface ProtocolInfo {
  value: AiProtocol;
  /** On the protocol segments. */
  shortLabel: string;
  /** On the badge of a profile. */
  badge: string;
  tint: string;
  /** What the base URL field is filled with. */
  baseUrl: string;
  /** What that address holds (ADR-019). */
  baseUrlHint: string;
}

const BARE_ORIGIN_HINT = 'Chỉ tên miền, không thêm /v1.';

export const PROTOCOLS: readonly ProtocolInfo[] = [
  {
    value: 'openai',
    shortLabel: 'OpenAI',
    badge: 'OpenAI-compatible',
    tint: 'bg-tint-violet-bg text-tint-violet-fg',
    baseUrl: 'https://api.openai.com/v1',
    baseUrlHint: 'Gồm cả phần phiên bản, ví dụ /v1.',
  },
  {
    value: 'anthropic',
    shortLabel: 'Anthropic',
    badge: 'Anthropic Messages',
    tint: 'bg-tint-peach-bg text-tint-peach-fg',
    baseUrl: 'https://api.anthropic.com',
    baseUrlHint: BARE_ORIGIN_HINT,
  },
  {
    value: 'gemini',
    shortLabel: 'Gemini',
    badge: 'Google Gemini',
    tint: 'bg-tint-sky-bg text-tint-sky-fg',
    baseUrl: 'https://generativelanguage.googleapis.com',
    baseUrlHint: BARE_ORIGIN_HINT,
  },
];

export function protocolInfo(protocol: AiProtocol): ProtocolInfo {
  return PROTOCOLS.find(({ value }) => value === protocol)!;
}

// A server can send any number, and the screen has room for few digits.
const MAX_SECONDS = 999;

/** 1234 ms as "1,2". */
export function formatSeconds(ms: number): string {
  const seconds = Math.min(Math.max(ms, 0) / 1000, MAX_SECONDS);
  return String(Math.round(seconds * 10) / 10).replace('.', ',');
}

const COUNT = new Intl.NumberFormat('vi-VN');

/** 1234567 as "1.234.567". */
export const formatCount = (count: number) => COUNT.format(count);

/**
 * A part in whole percent, or null of nothing. Rounding gives 100 only to the
 * whole, and 0 only to nothing.
 */
export function formatShare(part: number, total: number): string | null {
  if (total === 0) return null;
  const rounded = Math.round((part / total) * 100);
  if (part === 0 || part === total) return `${rounded}%`;
  return `${Math.min(Math.max(rounded, 1), 99)}%`;
}

/** The average time of a parse: the rule engine alone takes a few ms. */
export function formatAverage(ms: number): string {
  const seconds = formatSeconds(ms);
  return seconds === '0' ? 'Dưới 0,1 giây' : `${seconds} giây`;
}

const NO_VALUE = 'Chưa có';

export interface Figure {
  title: string;
  value: string;
  note: string;
}

/** The three cards of the month, in the words of ADR-024. */
export function describeFigures(figures: QuickAddFigures): Figure[] {
  const { saved, correctFirstTry, averageLatencyMs } = figures;
  return [
    {
      title: `Lượt phân tích tháng ${Number(figures.month.slice(5))}`,
      value: formatCount(figures.parses),
      note: `${formatCount(saved)} lượt tạo giao dịch thành công`,
    },
    {
      title: 'Đúng ngay, không cần sửa',
      value: formatShare(correctFirstTry, saved) ?? NO_VALUE,
      note:
        saved === 0
          ? 'Chưa có lượt nào được lưu trong tháng này'
          : `${formatCount(saved - correctFirstTry)} trong ${formatCount(saved)} lượt đã lưu phải sửa hoặc bỏ bớt khoản`,
    },
    {
      title: 'Thời gian trung bình',
      value:
        averageLatencyMs === null ? NO_VALUE : formatAverage(averageLatencyMs),
      note: `Dự phòng được dùng ${formatCount(figures.firstProviderFailed)} lần`,
    },
  ];
}

/** The three figures in the one card of a phone, in fewer words. */
export function describeCompactFigures(figures: QuickAddFigures) {
  const { saved, correctFirstTry, averageLatencyMs } = figures;
  return {
    title: `Tháng ${Number(figures.month.slice(5))}`,
    columns: [
      {
        title: 'Lượt phân tích',
        value: formatCount(figures.parses),
        note: `${formatCount(saved)} thành công`,
      },
      {
        title: 'Đúng ngay',
        value: formatShare(correctFirstTry, saved) ?? NO_VALUE,
        note:
          saved === 0
            ? 'Chưa lưu lượt nào'
            : `${formatCount(saved - correctFirstTry)} lượt phải sửa`,
      },
      {
        title: 'Trung bình',
        value:
          averageLatencyMs === null
            ? NO_VALUE
            : formatAverage(averageLatencyMs),
        note: `${formatCount(figures.firstProviderFailed)} lần dự phòng`,
      },
    ] satisfies Figure[],
  };
}

/** The line under the name of a profile in the list from 768px. */
export function providerLine(provider: AiProvider): string {
  return [
    protocolInfo(provider.protocol).badge,
    provider.model,
    `•••• ${provider.keyLast4}`,
    provider.baseUrl,
  ].join(' · ');
}

/** The words of the screen itself (ADR-054). */
export const PAGE = {
  title: 'Nhà cung cấp AI',
  settings: 'Cài đặt',
  line: 'Dùng API key của bạn để AI hiểu câu nhập nhanh.',
  lineProtocols:
    'Dùng API key của bạn để AI hiểu câu nhập nhanh. Hỗ trợ OpenAI-compatible, Anthropic Messages và Google Gemini.',
  add: 'Thêm nhà cung cấp',
  back: 'Quay lại',
  retry: 'Thử lại',
  loading: 'Đang tải',
  loadFailed: 'Không tải được danh sách nhà cung cấp.',
  figuresFailed: 'Không tải được số liệu của tháng.',
  fullList: `Tối đa ${MAX_AI_PROVIDERS} nhà cung cấp`,
  chain: 'Thứ tự dự phòng',
  chainWide: 'Thứ tự dự phòng khi nhập nhanh',
  drag: 'Kéo để đổi thứ tự',
  hold: 'Giữ và kéo',
  list: 'Nhà cung cấp đã thêm',
  listCount: (count: number) =>
    `Đang dùng ${count} trên tối đa ${MAX_AI_PROVIDERS} nhà cung cấp`,
  listShort: (count: number) => `Đã thêm · ${count}/${MAX_AI_PROVIDERS}`,
  emptyTitle: 'Chưa kết nối AI',
  emptyWide:
    'Nhập nhanh vẫn chạy bằng bộ quy tắc có sẵn (“35k”, “2tr5”, “3 củ”). Thêm API key để AI đọc những câu khó và tự chia tiền.',
  emptyPhone:
    'Nhập nhanh vẫn chạy bằng bộ quy tắc. Thêm API key để AI đọc những câu khó.',
  steps: [
    {
      title: 'Lấy API key',
      text: 'Từ Google AI Studio, OpenAI, Anthropic hoặc dịch vụ cùng chuẩn.',
    },
    {
      title: 'Thêm nhà cung cấp',
      text: 'Dán key, chọn model, bấm Kiểm tra kết nối.',
    },
    {
      title: 'Gõ như nhắn tin',
      text: '“cf 35k momo” sẽ thành giao dịch Cà phê · MoMo.',
    },
  ],
  step: (index: number) => `Bước ${index + 1}`,
} as const;

export type StatusTone = 'success' | 'danger' | 'neutral';

export interface Status {
  label: string;
  /** For a profile in the list of a phone. */
  compactLabel: string;
  /** For a row of the chain on a phone. */
  shortLabel: string;
  tone: StatusTone;
}

const NOT_TESTED: Status = {
  label: 'Chưa kiểm tra',
  compactLabel: 'Chưa kiểm tra',
  shortLabel: 'Chưa thử',
  tone: 'neutral',
};

const FAILED_LABELS = {
  timeout: 'Quá thời gian',
  refused_address: 'Địa chỉ bị chặn',
  schema_mismatch: 'Sai định dạng',
  network_error: 'Không kết nối được',
  key_unreadable: 'Cần nhập lại key',
} as const;

/** How the last call ended, in a few words. */
export function describeStatus(lastCall: AiLastCall | null): Status {
  if (lastCall === null) return NOT_TESTED;
  const { outcome, httpStatus, latencyMs } = lastCall;
  if (outcome === 'success') {
    const seconds = formatSeconds(latencyMs);
    return {
      label: `Hoạt động · ${seconds} giây`,
      compactLabel: `Hoạt động · ${seconds}s`,
      shortLabel: `${seconds}s`,
      tone: 'success',
    };
  }
  const label =
    outcome === 'http_error'
      ? httpStatus === null
        ? 'Lỗi'
        : `Lỗi ${httpStatus}`
      : FAILED_LABELS[outcome];
  return { label, compactLabel: label, shortLabel: label, tone: 'danger' };
}

/** Whether only a new key can mend the failure. */
export function needsNewKey({ outcome, httpStatus }: AiLastCall): boolean {
  return (
    outcome === 'key_unreadable' ||
    (outcome === 'http_error' && (httpStatus === 401 || httpStatus === 403))
  );
}

function describeHttpError(status: number | null): string {
  if (status === 401 || status === 403) {
    return 'API key không hợp lệ, hết hạn hoặc bị thu hồi.';
  }
  if (status === 404) {
    return 'Không tìm thấy địa chỉ hoặc model. Kiểm tra Base URL và model.';
  }
  if (status === 429) {
    return 'Nhà cung cấp đang giới hạn lượt gọi. Thử lại sau.';
  }
  if (status !== null && status >= 500 && status <= 599) {
    return 'Máy chủ nhà cung cấp đang lỗi. Thử lại sau.';
  }
  return 'Nhà cung cấp từ chối yêu cầu.';
}

/** What a failed call means, and what to do about it. */
export function describeFailure(
  call: AiLastCall,
  timeoutMs: number,
): string | null {
  switch (call.outcome) {
    case 'success':
      return null;
    case 'http_error':
      return describeHttpError(call.httpStatus);
    case 'timeout':
      return `Không trả lời trong ${formatSeconds(timeoutMs)} giây.`;
    case 'refused_address':
      return 'Base URL trỏ tới địa chỉ không được phép gọi.';
    case 'schema_mismatch':
      return 'Trả lời không đúng mẫu JSON. Thử model khác.';
    case 'network_error':
      return 'Không kết nối được tới máy chủ. Kiểm tra Base URL.';
    case 'key_unreadable':
      return 'Máy chủ không đọc được key đã lưu. Nhập lại API key.';
  }
}

/** The title of the notice under the list: S-AI-Desktop.dc.html:60. */
export function failureTitle(provider: AiProvider): string {
  const call = provider.lastCall!;
  return call.outcome === 'http_error' && call.httpStatus !== null
    ? `${provider.name} trả về lỗi ${call.httpStatus}`
    : `${provider.name}: ${describeStatus(call).label}`;
}

/** "A", "A và B", "A, B và C". */
export function joinNames(names: readonly string[]): string {
  return new Intl.ListFormat('vi').format(names);
}

/**
 * Where a parse goes when a profile fails: to those that are on after it, in
 * chain order, and then to the rule engine (ADR-023).
 */
export function describeNextInLine(
  providers: readonly AiProvider[],
  failing: AiProvider,
): string {
  const after = providers
    .slice(providers.findIndex(({ id }) => id === failing.id) + 1)
    .filter(({ enabled }) => enabled);
  return after.length > 0
    ? `Khi nó lỗi, các lượt nhập chuyển sang ${joinNames(after.map(({ name }) => name))}, sau đó là bộ quy tắc.`
    : 'Khi nó lỗi, các lượt nhập dùng bộ quy tắc.';
}

/** The sentence that the connection test sends (spec, section 2). */
export const TEST_SAMPLE = 'cf 35k momo';

export const UNREAD = 'Chưa rõ';

/** What the provider read from the sample, in the names of this workspace. */
export function describeSample(
  result: NonNullable<AiProviderTest['result']>,
  categories: readonly { id: string; name: string }[],
  wallets: readonly { id: string; name: string }[],
  formatAmount: (amount: bigint) => string,
): string {
  const nameOf = (
    list: readonly { id: string; name: string }[],
    id: string | null,
  ) => list.find((entry) => entry.id === id)?.name ?? UNREAD;
  const amount =
    result.amount === null ? UNREAD : `${formatAmount(result.amount)} ₫`;
  const read = [
    nameOf(categories, result.categoryId),
    amount,
    nameOf(wallets, result.walletId),
  ].join(', ');
  return `Thử với “${TEST_SAMPLE}” → trả đúng mẫu JSON: ${read}.`;
}

/** What is wrong with a field that the form or the API refused. */
export const FIELD_ERRORS = {
  name: 'Nhập tên từ 1 đến 60 ký tự.',
  baseUrl:
    'Base URL không được phép. Cần địa chỉ https có tên miền, trừ địa chỉ mà máy chủ đã cho phép.',
  apiKey: 'API key cần 12 đến 512 ký tự không dấu, không có khoảng trắng.',
  model: 'Nhập tên model, không dấu và không có khoảng trắng.',
} as const;

export type FieldName = keyof typeof FIELD_ERRORS;

export const KEY_AGAIN = 'Nhập lại API key khi đổi chuẩn API hoặc Base URL.';

/** The operator took the origin of a saved profile off the allowed list. */
export const BASE_URL_DROPPED =
  'Máy chủ không còn cho phép Base URL này. Đổi Base URL và nhập lại API key.';

export const GONE = 'Nhà cung cấp này không còn nữa.';
export const STALE_LIST = 'Danh sách đã thay đổi ở nơi khác. Đã tải lại.';
export const FULL = 'Mỗi không gian có tối đa 5 nhà cung cấp.';
export const UNKNOWN_CREATE =
  'Chưa rõ đã lưu hay chưa. Danh sách đã được tải lại, kiểm tra trước khi lưu lại.';

/** How a parse goes down the chain, with the server's limit (ADR-021). */
export const CHAIN_NOTE =
  'Nếu một nhà cung cấp lỗi, không trả lời trong thời gian chờ của nó hoặc trả sai định dạng, FinTrack chuyển sang cái tiếp theo. Cả chuỗi chờ tối đa 45 giây, sau đó dùng bộ quy tắc.';
export const RULES_NOTE =
  'Bộ quy tắc hiểu “35k”, “2tr5”, “3 củ” mà không cần AI.';

export const KEY_NOTE =
  'Key được mã hóa trước khi lưu và chỉ dùng ở máy chủ của FinTrack. Trình duyệt không bao giờ thấy lại key đầy đủ.';
/** Section 4 of the spec: free text goes to a provider as written. */
export const FREE_TEXT_NOTE =
  'Câu bạn nhập, tên ví, tên danh mục và các ví dụ sửa được gửi nguyên văn cho nhà cung cấp, không lọc hay che thông tin cá nhân.';
