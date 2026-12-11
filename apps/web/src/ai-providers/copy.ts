/**
 * The words and formats of screen S07 (ADR-020), in both languages (ADR-090).
 * The quoted quick-add samples follow the language (ADR-091), except the
 * sentence that the connection test sends.
 */
import {
  MAX_AI_PROVIDERS,
  type AiLastCall,
  type AiProtocol,
  type AiProvider,
  type AiProviderTest,
  type Language,
  type QuickAddFigures,
} from '@fintrack/shared';
import { defineCopy } from '@fintrack/ui';
import { formatMonthChipLabel } from '../lib/date.js';

/** "1 time", "2 times". */
const counted = (count: number, noun: string) =>
  `${formatCount(count)} ${noun}${count === 1 ? '' : 's'}`;

export interface ProtocolInfo {
  value: AiProtocol;
  /** On the protocol segments. */
  shortLabel: string;
  /** On the badge of a profile. */
  badge: string;
  tint: string;
  /** What the base URL field is filled with. */
  baseUrl: string;
}

export const PROTOCOLS: readonly ProtocolInfo[] = [
  {
    value: 'openai',
    shortLabel: 'OpenAI',
    badge: 'OpenAI-compatible',
    tint: 'bg-tint-violet-bg text-tint-violet-fg',
    baseUrl: 'https://api.openai.com/v1',
  },
  {
    value: 'anthropic',
    shortLabel: 'Anthropic',
    badge: 'Anthropic Messages',
    tint: 'bg-tint-peach-bg text-tint-peach-fg',
    baseUrl: 'https://api.anthropic.com',
  },
  {
    value: 'gemini',
    shortLabel: 'Gemini',
    badge: 'Google Gemini',
    tint: 'bg-tint-sky-bg text-tint-sky-fg',
    baseUrl: 'https://generativelanguage.googleapis.com',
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

const FIGURES = defineCopy(
  {
    seconds: (seconds: string) => `${seconds} giây`,
    underTenth: 'Dưới 0,1 giây',
    none: 'Chưa có',
    parsesOfMonth: (month: string) =>
      `Lượt phân tích tháng ${Number(month.slice(5))}`,
    savedNote: (saved: number) =>
      `${formatCount(saved)} lượt tạo giao dịch thành công`,
    firstTryTitle: 'Đúng ngay, không cần sửa',
    nothingSaved: 'Chưa có lượt nào được lưu trong tháng này',
    correctedNote: (corrected: number, saved: number) =>
      `${formatCount(corrected)} trong ${formatCount(saved)} lượt đã lưu phải sửa hoặc bỏ bớt khoản`,
    averageTitle: 'Thời gian trung bình',
    fallbackNote: (times: number) =>
      `Dự phòng được dùng ${formatCount(times)} lần`,
    month: (month: string) => `Tháng ${Number(month.slice(5))}`,
    parses: 'Lượt phân tích',
    succeeded: (saved: number) => `${formatCount(saved)} thành công`,
    firstTry: 'Đúng ngay',
    nothingSavedShort: 'Chưa lưu lượt nào',
    correctedShort: (corrected: number) =>
      `${formatCount(corrected)} lượt phải sửa`,
    average: 'Trung bình',
    fallbackShort: (times: number) => `${formatCount(times)} lần dự phòng`,
  },
  {
    seconds: (seconds: string) =>
      `${seconds} ${seconds === '1' ? 'second' : 'seconds'}`,
    underTenth: 'Under 0,1 seconds',
    none: 'None yet',
    parsesOfMonth: (month: string) =>
      `Reads in ${formatMonthChipLabel(month, 'en')}`,
    savedNote: (saved: number) => `${formatCount(saved)} saved as transactions`,
    firstTryTitle: 'Right first time, no edits',
    nothingSaved: 'Nothing has been saved this month',
    correctedNote: (corrected: number, saved: number) =>
      `${formatCount(corrected)} of ${counted(saved, 'saved read')} needed an edit or had items removed`,
    averageTitle: 'Average time',
    fallbackNote: (times: number) => `Fallback used ${counted(times, 'time')}`,
    month: (month: string) => formatMonthChipLabel(month, 'en'),
    parses: 'Reads',
    succeeded: (saved: number) => `${formatCount(saved)} saved`,
    firstTry: 'Right first time',
    nothingSavedShort: 'Nothing saved yet',
    correctedShort: (corrected: number) =>
      `${counted(corrected, 'read')} edited`,
    average: 'Average',
    fallbackShort: (times: number) => counted(times, 'fallback'),
  },
);

/** The average time of a parse: the rule engine alone takes a few ms. */
export function formatAverage(ms: number, language: Language = 'vi'): string {
  const seconds = formatSeconds(ms);
  const copy = FIGURES[language];
  return seconds === '0' ? copy.underTenth : copy.seconds(seconds);
}

export interface Figure {
  title: string;
  value: string;
  note: string;
}

/** The three cards of the month, in the words of ADR-024. */
export function describeFigures(
  figures: QuickAddFigures,
  language: Language = 'vi',
): Figure[] {
  const { saved, correctFirstTry, averageLatencyMs } = figures;
  const copy = FIGURES[language];
  return [
    {
      title: copy.parsesOfMonth(figures.month),
      value: formatCount(figures.parses),
      note: copy.savedNote(saved),
    },
    {
      title: copy.firstTryTitle,
      value: formatShare(correctFirstTry, saved) ?? copy.none,
      note:
        saved === 0
          ? copy.nothingSaved
          : copy.correctedNote(saved - correctFirstTry, saved),
    },
    {
      title: copy.averageTitle,
      value:
        averageLatencyMs === null
          ? copy.none
          : formatAverage(averageLatencyMs, language),
      note: copy.fallbackNote(figures.firstProviderFailed),
    },
  ];
}

/** The three figures in the one card of a phone, in fewer words. */
export function describeCompactFigures(
  figures: QuickAddFigures,
  language: Language = 'vi',
) {
  const { saved, correctFirstTry, averageLatencyMs } = figures;
  const copy = FIGURES[language];
  return {
    title: copy.month(figures.month),
    columns: [
      {
        title: copy.parses,
        value: formatCount(figures.parses),
        note: copy.succeeded(saved),
      },
      {
        title: copy.firstTry,
        value: formatShare(correctFirstTry, saved) ?? copy.none,
        note:
          saved === 0
            ? copy.nothingSavedShort
            : copy.correctedShort(saved - correctFirstTry),
      },
      {
        title: copy.average,
        value:
          averageLatencyMs === null
            ? copy.none
            : formatAverage(averageLatencyMs, language),
        note: copy.fallbackShort(figures.firstProviderFailed),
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
export const PAGE = defineCopy(
  {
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
  },
  {
    title: 'AI providers',
    settings: 'Settings',
    line: 'Use your own API key so that AI understands quick add sentences.',
    lineProtocols:
      'Use your own API key so that AI understands quick add sentences. Supports OpenAI-compatible, Anthropic Messages, and Google Gemini.',
    add: 'Add provider',
    back: 'Back',
    retry: 'Try again',
    loading: 'Loading',
    loadFailed: 'Could not load the providers.',
    figuresFailed: "Could not load this month's figures.",
    fullList: `Up to ${MAX_AI_PROVIDERS} providers`,
    chain: 'Fallback order',
    chainWide: 'Fallback order for quick add',
    drag: 'Drag to reorder',
    hold: 'Hold and drag',
    list: 'Added providers',
    listCount: (count: number) =>
      `Using ${count} of up to ${MAX_AI_PROVIDERS} providers`,
    listShort: (count: number) => `Added · ${count}/${MAX_AI_PROVIDERS}`,
    emptyTitle: 'No AI connected',
    emptyWide:
      'Quick add still works with the built-in rules (“35k”, “2.5m”, “150,000”). Add an API key so that AI reads the hard sentences and splits bills.',
    emptyPhone:
      'Quick add still works with the rules. Add an API key so that AI reads the hard sentences.',
    steps: [
      {
        title: 'Get an API key',
        text: 'From Google AI Studio, OpenAI, Anthropic, or a compatible service.',
      },
      {
        title: 'Add a provider',
        text: 'Paste the key, choose a model, press Test connection.',
      },
      {
        title: 'Type like a message',
        text: '“coffee 35k momo” becomes the transaction Coffee · MoMo.',
      },
    ],
    step: (index: number) => `Step ${index + 1}`,
  },
);

export type StatusTone = 'success' | 'danger' | 'neutral';

export interface Status {
  label: string;
  /** For a profile in the list of a phone. */
  compactLabel: string;
  /** For a row of the chain on a phone. */
  shortLabel: string;
  tone: StatusTone;
}

const STATUS = defineCopy(
  {
    notTested: 'Chưa kiểm tra',
    notTestedShort: 'Chưa thử',
    working: (seconds: string) => `Hoạt động · ${seconds} giây`,
    workingCompact: (seconds: string) => `Hoạt động · ${seconds}s`,
    error: 'Lỗi',
    httpError: (status: number) => `Lỗi ${status}`,
    failed: {
      timeout: 'Quá thời gian',
      refused_address: 'Địa chỉ bị chặn',
      schema_mismatch: 'Sai định dạng',
      network_error: 'Không kết nối được',
      key_unreadable: 'Cần nhập lại key',
    },
  },
  {
    notTested: 'Not tested',
    notTestedShort: 'Untested',
    working: (seconds: string) => `Working · ${FIGURES.en.seconds(seconds)}`,
    workingCompact: (seconds: string) => `Working · ${seconds}s`,
    error: 'Error',
    httpError: (status: number) => `Error ${status}`,
    failed: {
      timeout: 'Timed out',
      refused_address: 'Address blocked',
      schema_mismatch: 'Wrong format',
      network_error: 'Could not connect',
      key_unreadable: 'Enter the key again',
    },
  },
);

/** How the last call ended, in a few words. */
export function describeStatus(
  lastCall: AiLastCall | null,
  language: Language = 'vi',
): Status {
  const copy = STATUS[language];
  if (lastCall === null) {
    return {
      label: copy.notTested,
      compactLabel: copy.notTested,
      shortLabel: copy.notTestedShort,
      tone: 'neutral',
    };
  }
  const { outcome, httpStatus, latencyMs } = lastCall;
  if (outcome === 'success') {
    const seconds = formatSeconds(latencyMs);
    return {
      label: copy.working(seconds),
      compactLabel: copy.workingCompact(seconds),
      shortLabel: `${seconds}s`,
      tone: 'success',
    };
  }
  const label =
    outcome === 'http_error'
      ? httpStatus === null
        ? copy.error
        : copy.httpError(httpStatus)
      : copy.failed[outcome];
  return { label, compactLabel: label, shortLabel: label, tone: 'danger' };
}

/** Whether only a new key can mend the failure. */
export function needsNewKey({ outcome, httpStatus }: AiLastCall): boolean {
  return (
    outcome === 'key_unreadable' ||
    (outcome === 'http_error' && (httpStatus === 401 || httpStatus === 403))
  );
}

const FAILURES = defineCopy(
  {
    badKey: 'API key không hợp lệ, hết hạn hoặc bị thu hồi.',
    notFound: 'Không tìm thấy địa chỉ hoặc model. Kiểm tra Base URL và model.',
    rateLimited: 'Nhà cung cấp đang giới hạn lượt gọi. Thử lại sau.',
    serverError: 'Máy chủ nhà cung cấp đang lỗi. Thử lại sau.',
    refused: 'Nhà cung cấp từ chối yêu cầu.',
    timeout: (seconds: string) => `Không trả lời trong ${seconds} giây.`,
    refusedAddress: 'Base URL trỏ tới địa chỉ không được phép gọi.',
    schemaMismatch: 'Trả lời không đúng mẫu JSON. Thử model khác.',
    networkError: 'Không kết nối được tới máy chủ. Kiểm tra Base URL.',
    keyUnreadable: 'Máy chủ không đọc được key đã lưu. Nhập lại API key.',
    returned: (name: string, status: number) => `${name} trả về lỗi ${status}`,
    movesTo: (names: string) =>
      `Khi nó lỗi, các lượt nhập chuyển sang ${names}, sau đó là bộ quy tắc.`,
    usesRules: 'Khi nó lỗi, các lượt nhập dùng bộ quy tắc.',
  },
  {
    badKey: 'The API key is invalid, expired, or revoked.',
    notFound:
      'The address or model was not found. Check the Base URL and model.',
    rateLimited: 'The provider is limiting calls. Try again later.',
    serverError: "The provider's server has a problem. Try again later.",
    refused: 'The provider refused the request.',
    timeout: (seconds: string) =>
      `No answer within ${FIGURES.en.seconds(seconds)}.`,
    refusedAddress: 'The Base URL points to an address that may not be called.',
    schemaMismatch: 'The answer is not the expected JSON. Try another model.',
    networkError: 'Could not connect to the server. Check the Base URL.',
    keyUnreadable:
      'The server cannot read the saved key. Enter the API key again.',
    returned: (name: string, status: number) =>
      `${name} returned error ${status}`,
    movesTo: (names: string) =>
      `When it fails, quick add moves on to ${names}, then to the rules.`,
    usesRules: 'When it fails, quick add uses the rules.',
  },
);

function describeHttpError(status: number | null, language: Language): string {
  const copy = FAILURES[language];
  if (status === 401 || status === 403) return copy.badKey;
  if (status === 404) return copy.notFound;
  if (status === 429) return copy.rateLimited;
  if (status !== null && status >= 500 && status <= 599) {
    return copy.serverError;
  }
  return copy.refused;
}

/** What a failed call means, and what to do about it. */
export function describeFailure(
  call: AiLastCall,
  timeoutMs: number,
  language: Language = 'vi',
): string | null {
  const copy = FAILURES[language];
  switch (call.outcome) {
    case 'success':
      return null;
    case 'http_error':
      return describeHttpError(call.httpStatus, language);
    case 'timeout':
      return copy.timeout(formatSeconds(timeoutMs));
    case 'refused_address':
      return copy.refusedAddress;
    case 'schema_mismatch':
      return copy.schemaMismatch;
    case 'network_error':
      return copy.networkError;
    case 'key_unreadable':
      return copy.keyUnreadable;
  }
}

/** The title of the notice under the list: S-AI-Desktop.dc.html:60. */
export function failureTitle(
  provider: AiProvider,
  language: Language = 'vi',
): string {
  const call = provider.lastCall!;
  return call.outcome === 'http_error' && call.httpStatus !== null
    ? FAILURES[language].returned(provider.name, call.httpStatus)
    : `${provider.name}: ${describeStatus(call, language).label}`;
}

/** "A", "A và B", "A, B và C". */
export function joinNames(
  names: readonly string[],
  language: Language = 'vi',
): string {
  return new Intl.ListFormat(language).format(names);
}

/**
 * Where a parse goes when a profile fails: to those that are on after it, in
 * chain order, and then to the rule engine (ADR-023).
 */
export function describeNextInLine(
  providers: readonly AiProvider[],
  failing: AiProvider,
  language: Language = 'vi',
): string {
  const after = providers
    .slice(providers.findIndex(({ id }) => id === failing.id) + 1)
    .filter(({ enabled }) => enabled);
  const copy = FAILURES[language];
  return after.length > 0
    ? copy.movesTo(
        joinNames(
          after.map(({ name }) => name),
          language,
        ),
      )
    : copy.usesRules;
}

/** The sentence that the connection test sends (spec, section 2). */
export const TEST_SAMPLE = 'cf 35k momo';

const SAMPLE = defineCopy(
  {
    unread: 'Chưa rõ',
    read: (read: string) =>
      `Thử với “${TEST_SAMPLE}” → trả đúng mẫu JSON: ${read}.`,
  },
  {
    unread: 'Unknown',
    read: (read: string) =>
      `Tried “${TEST_SAMPLE}” → returned the expected JSON: ${read}.`,
  },
);

/** What the provider read from the sample, in the names of this workspace. */
export function describeSample(
  result: NonNullable<AiProviderTest['result']>,
  categories: readonly { id: string; name: string }[],
  wallets: readonly { id: string; name: string }[],
  formatAmount: (amount: bigint) => string,
  language: Language = 'vi',
): string {
  const copy = SAMPLE[language];
  const nameOf = (
    list: readonly { id: string; name: string }[],
    id: string | null,
  ) => list.find((entry) => entry.id === id)?.name ?? copy.unread;
  const amount =
    result.amount === null ? copy.unread : `${formatAmount(result.amount)} ₫`;
  const read = [
    nameOf(categories, result.categoryId),
    amount,
    nameOf(wallets, result.walletId),
  ].join(', ');
  return copy.read(read);
}

/** What is wrong with a field that the form or the API refused. */
export const FIELD_COPY = defineCopy(
  {
    name: 'Nhập tên từ 1 đến 60 ký tự.',
    baseUrl:
      'Base URL không được phép. Cần địa chỉ https có tên miền, trừ địa chỉ mà máy chủ đã cho phép.',
    apiKey: 'API key cần 12 đến 512 ký tự không dấu, không có khoảng trắng.',
    model: 'Nhập tên model, không dấu và không có khoảng trắng.',
  },
  {
    name: 'Enter a name of 1 to 60 characters.',
    baseUrl:
      'This Base URL is not allowed. It needs an https address with a domain name, unless the server has allowed the address.',
    apiKey:
      'The API key needs 12 to 512 characters, with no accents and no spaces.',
    model: 'Enter a model name, with no accents and no spaces.',
  },
);

export type FieldName = keyof (typeof FIELD_COPY)['vi'];

export const NOTES = defineCopy(
  {
    keyAgain: 'Nhập lại API key khi đổi chuẩn API hoặc Base URL.',
    /** The operator took the origin of a saved profile off the allowed list. */
    baseUrlDropped:
      'Máy chủ không còn cho phép Base URL này. Đổi Base URL và nhập lại API key.',
    gone: 'Nhà cung cấp này không còn nữa.',
    staleList: 'Danh sách đã thay đổi ở nơi khác. Đã tải lại.',
    full: 'Mỗi không gian có tối đa 5 nhà cung cấp.',
    unknownCreate:
      'Chưa rõ đã lưu hay chưa. Danh sách đã được tải lại, kiểm tra trước khi lưu lại.',
    /** How a parse goes down the chain, with the server's limit (ADR-021). */
    chain:
      'Nếu một nhà cung cấp lỗi, không trả lời trong thời gian chờ của nó hoặc trả sai định dạng, FinTrack chuyển sang cái tiếp theo. Cả chuỗi chờ tối đa 45 giây, sau đó dùng bộ quy tắc.',
    rules: 'Bộ quy tắc hiểu “35k”, “2tr5”, “3 củ” mà không cần AI.',
    key: 'Key được mã hóa trước khi lưu và chỉ dùng ở máy chủ của FinTrack. Trình duyệt không bao giờ thấy lại key đầy đủ.',
    /** Section 4 of the spec: free text goes to a provider as written. */
    freeText:
      'Câu bạn nhập, tên ví, tên danh mục và các ví dụ sửa được gửi nguyên văn cho nhà cung cấp, không lọc hay che thông tin cá nhân.',
  },
  {
    keyAgain:
      'Enter the API key again when you change the API protocol or Base URL.',
    baseUrlDropped:
      'The server no longer allows this Base URL. Change the Base URL and enter the API key again.',
    gone: 'This provider no longer exists.',
    staleList: 'The list changed elsewhere. It has been reloaded.',
    full: 'Each workspace has up to 5 providers.',
    unknownCreate:
      'It is unclear whether this was saved. The list has been reloaded, so check it before you save again.',
    chain:
      'If a provider fails, does not answer within its wait time, or answers in the wrong format, FinTrack moves on to the next one. The whole chain waits at most 45 seconds, then uses the rules.',
    rules: 'The rules understand “35k”, “2.5m”, “150,000” without AI.',
    key: 'The key is encrypted before it is saved and is used only on the FinTrack server. The browser never sees the full key again.',
    freeText:
      'What you type, wallet names, category names, and your correction examples are sent to the provider as written. No personal information is filtered or hidden.',
  },
);

// The Vietnamese halves by name, for the specs; the screen reads the language.
export const FIELD_ERRORS = FIELD_COPY.vi;
export const KEY_AGAIN = NOTES.vi.keyAgain;
export const BASE_URL_DROPPED = NOTES.vi.baseUrlDropped;
export const GONE = NOTES.vi.gone;
export const STALE_LIST = NOTES.vi.staleList;
export const FULL = NOTES.vi.full;
export const UNKNOWN_CREATE = NOTES.vi.unknownCreate;
export const CHAIN_NOTE = NOTES.vi.chain;
export const KEY_NOTE = NOTES.vi.key;
export const FREE_TEXT_NOTE = NOTES.vi.freeText;

/** The words of the add and edit form. */
export const FORM = defineCopy(
  {
    addTitle: 'Thêm nhà cung cấp',
    editTitle: 'Sửa nhà cung cấp',
    /** What a screen reader alone hears of the form. */
    description: 'Chuẩn API, địa chỉ, key và model của nhà cung cấp',
    openaiNote:
      'OpenAI-compatible dùng cho OpenAI, DeepSeek, OpenRouter, Groq, Ollama và các dịch vụ cùng chuẩn.',
    openaiNoteShort:
      'OpenAI-compatible: OpenAI, DeepSeek, OpenRouter, Groq, Ollama…',
    /** What each base URL holds (ADR-019). */
    baseUrlHints: {
      openai: 'Gồm cả phần phiên bản, ví dụ /v1.',
      anthropic: 'Chỉ tên miền, không thêm /v1.',
      gemini: 'Chỉ tên miền, không thêm /v1.',
    },
    protocol: 'Chuẩn API',
    name: 'Tên hiển thị',
    // The test does not use the name, so a profile can be tested without one.
    unnamed: 'Chưa đặt tên',
    keyAgain: 'Nhập lại API key',
    keepKey: (last4: string) => `•••• ${last4} · để trống để giữ key cũ`,
    hideKey: 'Ẩn API key',
    showKey: 'Hiện API key',
    temperature: 'Độ sáng tạo',
    timeout: 'Chờ tối đa',
    seconds: (seconds: string) => `${seconds} giây`,
    test: 'Kiểm tra kết nối',
    saveBeforeTest: 'Lưu trước rồi kiểm tra, hoặc nhập lại API key.',
    cancel: 'Hủy',
    save: 'Lưu',
    saveLast: 'Lưu và thêm vào cuối chuỗi',
    enabled: 'Bật',
    remove: 'Xóa nhà cung cấp',
    removeTitle: (name: string) => `Xóa ${name}?`,
    removeText: 'Key đã lưu cũng bị xóa.',
  },
  {
    addTitle: 'Add provider',
    editTitle: 'Edit provider',
    description: "The provider's API protocol, address, key, and model",
    openaiNote:
      'OpenAI-compatible works for OpenAI, DeepSeek, OpenRouter, Groq, Ollama, and compatible services.',
    openaiNoteShort:
      'OpenAI-compatible: OpenAI, DeepSeek, OpenRouter, Groq, Ollama…',
    baseUrlHints: {
      openai: 'Include the version part, for example /v1.',
      anthropic: 'The domain only, without /v1.',
      gemini: 'The domain only, without /v1.',
    },
    protocol: 'API protocol',
    name: 'Display name',
    unnamed: 'Unnamed',
    keyAgain: 'Enter the API key again',
    keepKey: (last4: string) => `•••• ${last4} · leave blank to keep the key`,
    hideKey: 'Hide API key',
    showKey: 'Show API key',
    temperature: 'Creativity',
    timeout: 'Wait at most',
    seconds: (seconds: string) => FIGURES.en.seconds(seconds),
    test: 'Test connection',
    saveBeforeTest: 'Save first, then test, or enter the API key again.',
    cancel: 'Cancel',
    save: 'Save',
    saveLast: 'Save and add to the end of the chain',
    enabled: 'On',
    remove: 'Delete provider',
    removeTitle: (name: string) => `Delete ${name}?`,
    removeText: 'The saved key is deleted too.',
  },
);

/** The words of the chain, also those that a screen reader alone hears. */
export const CHAIN = defineCopy(
  {
    instructions:
      'Để đổi thứ tự, nhấn phím cách, dùng phím mũi tên để di chuyển, rồi nhấn phím cách lần nữa để đặt xuống. Nhấn Esc để hủy.',
    draggable: 'mục kéo được',
    provider: 'Nhà cung cấp',
    place: (place: number, total: number) => `vị trí ${place} trên ${total}`,
    lifted: (name: string, place: string) => `Đã nhấc ${name}, ${place}.`,
    over: (name: string, place: string) => `${name} đang ở ${place}.`,
    outside: (name: string) => `${name} đang ở ngoài chuỗi.`,
    dropped: (name: string, place: string) => `Đã đặt ${name} ở ${place}.`,
    returned: (name: string) => `Đã đặt ${name} về chỗ cũ.`,
    cancelled: (name: string) => `Đã hủy, ${name} về chỗ cũ.`,
    off: 'Đã tắt',
    rules: 'Bộ quy tắc',
    always: 'Luôn có',
    builtIn: 'Bộ quy tắc có sẵn',
    alwaysRuns: 'Luôn chạy được',
  },
  {
    instructions:
      'To reorder, press space, move with the arrow keys, then press space again to drop. Press Esc to cancel.',
    draggable: 'draggable item',
    provider: 'Provider',
    place: (place: number, total: number) => `position ${place} of ${total}`,
    lifted: (name: string, place: string) => `Picked up ${name}, ${place}.`,
    over: (name: string, place: string) => `${name} is at ${place}.`,
    outside: (name: string) => `${name} is outside the chain.`,
    dropped: (name: string, place: string) => `Dropped ${name} at ${place}.`,
    returned: (name: string) => `Put ${name} back.`,
    cancelled: (name: string) => `Cancelled, ${name} is back.`,
    off: 'Off',
    rules: 'Rules',
    always: 'Always there',
    builtIn: 'Built-in rules',
    alwaysRuns: 'Always works',
  },
);

/** The words of the list, the failure notice, the figures, and the test. */
export const LIST = defineCopy(
  {
    enable: (name: string) => `Bật ${name}`,
    testNamed: (name: string) => `Kiểm tra ${name}`,
    test: 'Kiểm tra',
    editNamed: (name: string) => `Sửa ${name}`,
    failing: 'Nhà cung cấp đang lỗi',
    updateKey: 'Cập nhật key',
    edit: 'Sửa',
    figures: 'Số liệu trong tháng',
    figuresLoading: 'Đang tải số liệu',
    connected: 'Kết nối được',
    testResult: 'Kết quả kiểm tra',
  },
  {
    enable: (name: string) => `Turn on ${name}`,
    testNamed: (name: string) => `Test ${name}`,
    test: 'Test',
    editNamed: (name: string) => `Edit ${name}`,
    failing: 'Failing provider',
    updateKey: 'Update key',
    edit: 'Edit',
    figures: 'Figures of the month',
    figuresLoading: 'Loading figures',
    connected: 'Connected',
    testResult: 'Test result',
  },
);
