/**
 * The text of S02 and of its item cards, in both languages (ADR-090). Each
 * language quotes sample inputs that quick add reads in it (ADR-091).
 */
import { defineCopy } from '@fintrack/ui';

/** "1 item", "2 items". */
const counted = (count: number, noun: string) =>
  `${count} ${noun}${count === 1 ? '' : 's'}`;

export const QUICK_ADD_COPY = defineCopy(
  {
    title: 'Nhập nhanh bằng AI',
    description:
      'Gõ như nhắn tin. Nhiều khoản cách nhau bằng dấu phẩy hoặc xuống dòng.',
    retry: 'Thử lại',
    lastQuestion: (all: number, ready: number) =>
      `Chọn một đáp án là lưu được cả ${all}. Hoặc lưu ${ready} khoản chắc trước, khoản này chờ ở mục Cần xác nhận.`,
    learn: 'Ghi nhớ cách tôi sửa để lần sau đoán đúng hơn',
    saveEvery: (count: number) => `Lưu cả ${count}`,
    save: (count: number) => `Lưu ${count} giao dịch`,
    saveItems: (count: number) => `Lưu ${count} khoản`,
    saveCertain: (count: number) => `Lưu ${count} khoản đã chắc`,
    stale: 'Câu đã sửa. Kết quả bên dưới là của câu trước.',
    found: (count: number) => `${count} khoản đã nhận ra`,
    backToText: 'Quay lại câu đã nhập',
    parseAgain: 'Phân tích lại',
    totalExpense: 'Tổng chi',
    waitingChoice: (count: number) => `+${count} khoản chờ chọn`,
    cancel: 'Hủy',
    overLimit: 'Mỗi lần nhập tối đa 500 ký tự và 20 khoản.',
    undone: (count: number) => `Đã hoàn tác ${count} giao dịch`,
    undoFailed: 'Hoàn tác thất bại',
    saved: (count: number) => `Đã lưu ${count} giao dịch`,
    waiting: (count: number) => `${count} khoản chờ ở mục Cần xác nhận.`,
    alreadySaved: 'Lần nhập này đã được lưu trước đó',
  },
  {
    title: 'Quick add with AI',
    description:
      'Type like a message. Separate items with commas or new lines.',
    retry: 'Try again',
    lastQuestion: (all: number, ready: number) =>
      `Choose an answer to save all ${all}. Or save the ${counted(ready, 'certain item')} first; this one waits under Needs confirmation.`,
    learn: 'Remember my corrections to guess better next time',
    saveEvery: (count: number) => `Save all ${count}`,
    save: (count: number) => `Save ${counted(count, 'transaction')}`,
    saveItems: (count: number) => `Save ${counted(count, 'item')}`,
    saveCertain: (count: number) => `Save ${counted(count, 'certain item')}`,
    stale: 'The sentence changed. The results below are from the earlier one.',
    found: (count: number) => `${counted(count, 'item')} recognized`,
    backToText: 'Back to the sentence',
    parseAgain: 'Read again',
    totalExpense: 'Total expense',
    waitingChoice: (count: number) =>
      `+${counted(count, 'item')} waiting for a choice`,
    cancel: 'Cancel',
    overLimit: 'Up to 500 characters and 20 items at a time.',
    undone: (count: number) => `Undid ${counted(count, 'transaction')}`,
    undoFailed: 'Undo failed',
    saved: (count: number) => `Saved ${counted(count, 'transaction')}`,
    waiting: (count: number) =>
      `${counted(count, 'item')} waiting under Needs confirmation.`,
    alreadySaved: 'This entry was already saved',
  },
);

export const PANEL_COPY = defineCopy(
  {
    voice: 'Giọng nói · sắp có',
    receipt: 'Quét hóa đơn · sắp có',
    sentence: 'Câu cần nhập',
    toParse: ' để phân tích',
    placeholder: 'cf 35k tiền mặt, grab 52k momo',
    samples: ['lương 28tr vcb', 'xăng 80k', 'điện 1tr25 hôm qua'],
    tryIt: 'Gõ thử',
    parse: 'Phân tích',
    noProvider: 'Chưa kết nối AI',
    noProviderText:
      'Vẫn nhập nhanh được bằng bộ quy tắc: “35k”, “2tr5”, “3 củ”. Thêm API key để AI đọc những khoản bộ quy tắc chưa chắc và tự chia tiền.',
    addProvider: 'Thêm nhà cung cấp AI',
    aiUnavailable: 'AI không dùng được',
    retryAi: 'Thử lại AI',
    keepResult: 'Dùng kết quả này',
    rules: 'Bộ quy tắc',
    parsing: 'Đang phân tích…',
    seconds: (seconds: string) => `· ${seconds} giây`,
  },
  {
    voice: 'Voice · coming soon',
    receipt: 'Receipt scan · coming soon',
    sentence: 'Sentence to add',
    toParse: ' to read',
    placeholder: 'coffee 35k cash, grab 52k momo',
    samples: ['salary 28m vcb', 'fuel 80k', 'electricity 1.25m yesterday'],
    tryIt: 'Try',
    parse: 'Read',
    noProvider: 'No AI connected',
    noProviderText:
      'Quick add still works with the rules: “35k”, “2.5m”, “150,000”. Add an API key so that AI reads the items the rules are not sure of and splits bills.',
    addProvider: 'Add an AI provider',
    aiUnavailable: 'AI unavailable',
    retryAi: 'Retry AI',
    keepResult: 'Use this result',
    rules: 'Rules',
    parsing: 'Reading…',
    seconds: (seconds: string) => `· ${seconds} seconds`,
  },
);

export const ITEM_COPY = defineCopy(
  {
    kinds: { expense: 'Chi', income: 'Thu' },
    today: 'Hôm nay',
    yesterday: 'Hôm qua',
    transaction: 'Giao dịch',
    unreadableAmount: 'Số tiền chưa đúng, ví dụ 35k hoặc 2tr5.',
    overSplit: 'Số tiền phần bạn không được vượt quá tổng chia tiền.',
    from: (text: string) => `từ “${text}”`,
    remove: 'Bỏ khoản này',
    category: 'Danh mục',
    categoryEmpty: 'Chọn danh mục',
    wallet: 'Ví',
    walletEmpty: 'Chọn ví',
    date: 'Ngày',
    split: (people: number, total: string) =>
      `Chia ${people} người · tổng ${total} ₫`,
    yourShare: 'Phần của bạn được ghi là khoản chi',
    needsConfirm: 'Cần bạn xác nhận',
    certain: (percent: number) => `Chắc chắn ${percent}%`,
    likely: (percent: number) => `Khá chắc ${percent}%`,
    enterAmount: 'Nhập số tiền',
    editAmount: 'Sửa số tiền',
    amount: 'Số tiền',
  },
  {
    kinds: { expense: 'Expense', income: 'Income' },
    today: 'Today',
    yesterday: 'Yesterday',
    transaction: 'Transaction',
    unreadableAmount: 'The amount is not right, for example 35k or 2.5m.',
    overSplit: 'Your share cannot be more than the split total.',
    from: (text: string) => `from “${text}”`,
    remove: 'Remove this item',
    category: 'Category',
    categoryEmpty: 'Choose a category',
    wallet: 'Wallet',
    walletEmpty: 'Choose a wallet',
    date: 'Date',
    split: (people: number, total: string) =>
      `Split between ${people} ${people === 1 ? 'person' : 'people'} · total ${total} ₫`,
    yourShare: 'Your share is recorded as an expense',
    needsConfirm: 'Needs your confirmation',
    certain: (percent: number) => `Certain ${percent}%`,
    likely: (percent: number) => `Likely ${percent}%`,
    enterAmount: 'Enter an amount',
    editAmount: 'Edit amount',
    amount: 'Amount',
  },
);

/** Why a request of quick add failed. */
export const ERRORS_COPY = defineCopy(
  {
    offline: 'Không kết nối được. Kiểm tra mạng rồi thử lại.',
    failed: 'Đã xảy ra lỗi. Vui lòng thử lại.',
    unknownSave:
      'Chưa rõ đã lưu hay chưa. Bấm Lưu để thử lại, sẽ không bị lưu trùng.',
  },
  {
    offline: 'Could not connect. Check your network and try again.',
    failed: 'Something went wrong. Please try again.',
    unknownSave:
      'It is unclear whether this was saved. Press Save to try again, nothing will be saved twice.',
  },
);

/** The words of the state in which every provider failed. */
export const FALLBACK_COPY = defineCopy(
  {
    noAnswer: (name: string) => `${name} không phản hồi`,
    httpError: (name: string, status: number) => `${name} trả về lỗi ${status}`,
    tried: (names: string) => `Đã thử ${names} rồi dùng bộ quy tắc có sẵn.`,
    used: 'Đã dùng bộ quy tắc có sẵn.',
    text: (then: string) => `${then} Kết quả có thể kém chính xác hơn.`,
    usingRules: 'Đang dùng bộ quy tắc',
    rules: 'bộ quy tắc',
    chain: (first: string, next: string) => `${first} · dự phòng: ${next}`,
  },
  {
    noAnswer: (name: string) => `${name} did not respond`,
    httpError: (name: string, status: number) =>
      `${name} returned error ${status}`,
    tried: (names: string) => `Tried ${names}, then used the built-in rules.`,
    used: 'Used the built-in rules.',
    text: (then: string) => `${then} The results may be less accurate.`,
    usingRules: 'Using the rules',
    rules: 'rules',
    chain: (first: string, next: string) => `${first} · backup: ${next}`,
  },
);
