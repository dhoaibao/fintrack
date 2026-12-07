/** The words of the debt forms and of the owner's actions (ADR-037). */
import type { Debt, DebtIcon, DebtKind, DebtStrategy } from '@fintrack/shared';
import { money } from '../goals/copy.js';
import { DEBTS_COPY, STRATEGIES } from './copy.js';

export const ACTION_COPY = {
  create: 'Thêm khoản nợ',
  edit: 'Sửa khoản nợ',
  pay: 'Ghi nhận đã trả',
  extra: 'Đổi số tiền trả thêm mỗi tháng',
  extraRow: (amount: bigint) => `Trả thêm mỗi tháng · ${money(amount)}`,
  choose: (strategy: DebtStrategy) =>
    `Dùng chiến lược ${STRATEGIES[strategy].name}`,
} as const;

export const FORM_COPY = {
  createTitle: 'Thêm khoản nợ',
  editTitle: 'Sửa khoản nợ',
  description: 'Nhập khoản nợ, lãi suất, mức trả tối thiểu và ngày đến hạn',
  kind: 'Loại nợ',
  name: 'Tên khoản nợ',
  namePlaceholder: 'Ví dụ: Thẻ VIB, vay mua xe',
  icon: 'Biểu tượng',
  cardWallet: 'Ví của thẻ',
  newWallet: 'Ví thẻ mới',
  walletName: 'Tên ví thẻ',
  laterWallet: 'Ví trả sau',
  newLaterWallet: 'Ví trả sau mới',
  laterWalletName: 'Tên ví trả sau',
  creditLimit: 'Hạn mức thẻ',
  lender: 'Bên cho vay',
  lenderOptional: 'Người cho vay (không bắt buộc)',
  principal: 'Số tiền vay ban đầu',
  owed: 'Dư nợ hiện tại',
  owedHint: 'Chép từ sao kê mới nhất để số dư khớp.',
  apr: 'Lãi suất (%/năm)',
  aprPlaceholder: 'Ví dụ: 28 hoặc 12,5',
  line: 'Lãi suất, mức trả tối thiểu và ngày đến hạn',
  minPayment: 'Trả tối thiểu',
  minPaymentOptional: 'Trả tối thiểu (không bắt buộc)',
  statementDay: 'Ngày sao kê',
  dueDay: 'Ngày đến hạn',
  billDay: 'Ngày phát hành hóa đơn',
  dueFromBill: 'Theo ngày phát hành hóa đơn',
  dayEmpty: 'Chọn ngày',
  flexible: 'Linh hoạt',
  amountPlaceholder: 'Ví dụ: 1tr5',
  cancel: 'Hủy',
  save: 'Lưu',
  close: 'Đã hiểu',
  retry: 'Thử lại',
  remove: 'Xóa khoản nợ',
  removeTitle: (name: string) => `Xóa khoản nợ “${name}”?`,
  removeText: 'Ví và các giao dịch đã ghi vẫn giữ nguyên. Không hoàn tác được.',
  removeConfirm: 'Xóa khoản nợ',
  saveError: 'Không lưu được. Vui lòng thử lại.',
  walletTaken: 'Ví này đã dùng cho một khoản nợ khác.',
  cardArchived: 'Ví của thẻ đã lưu trữ. Khôi phục ví rồi ghi nhận lại.',
  payLaterArchived: 'Ví trả sau đã lưu trữ. Khôi phục ví rồi ghi nhận lại.',
  walletsError: 'Không tải được danh sách ví.',
  loadingChoices: 'Đang tải ví và danh mục',
  choicesError: 'Không tải được ví và danh mục.',
} as const;

export const KIND_LABELS: Record<DebtKind, string> = {
  credit_card: 'Thẻ tín dụng',
  installment: 'Vay trả góp',
  personal: 'Vay cá nhân',
  pay_later: 'Trả sau',
};

/** "Thẻ tín dụng · ưu tiên #1 theo Avalanche", under the name of one debt. */
export function kindLine(debt: Debt, strategy: DebtStrategy): string {
  const place =
    debt.rank === null
      ? DEBTS_COPY.paidOff
      : `ưu tiên #${debt.rank} theo ${STRATEGIES[strategy].name}`;
  return `${KIND_LABELS[debt.kind]} · ${place}`;
}

export const ICON_LABELS: Record<DebtIcon, string> = {
  card: 'Thẻ',
  vehicle: 'Xe',
  book: 'Học tập, thiết bị',
  gift: 'Người quen',
};

/** By the path of the field in a request, as the API names it. */
export const FIELD_ERRORS: Record<string, string> = {
  name: 'Nhập tên khoản nợ, tối đa 100 ký tự.',
  walletId: 'Chọn ví thẻ chưa dùng cho khoản nợ khác.',
  'newWallet.name': 'Nhập tên ví, không có dấu phẩy.',
  'newWallet.creditLimit': 'Nhập hạn mức lớn hơn 0.',
  lender: 'Nhập tên bên cho vay, tối đa 100 ký tự.',
  principal: 'Nhập số tiền vay lớn hơn 0.',
  owed: 'Nhập dư nợ hiện tại, từ 0 trở lên.',
  aprBps: 'Nhập lãi suất từ 0 đến 100, tối đa 2 chữ số thập phân.',
  minPayment: 'Nhập mức trả tối thiểu lớn hơn 0.',
  statementDay: 'Chọn ngày sao kê.',
  dueDay: 'Chọn ngày đến hạn.',
};

export const PAYMENT_COPY = {
  title: (name: string) => `Ghi nhận đã trả · ${name}`,
  description: 'Ghi một lần trả nợ thành một giao dịch',
  amount: 'Số tiền đã trả',
  wallet: 'Trả từ ví',
  walletEmpty: 'Chọn ví',
  category: 'Danh mục chi',
  categoryEmpty: 'Chọn danh mục',
  cardHint:
    'Ghi lúc này thành một lần chuyển vào ví thẻ. Sửa được ở trang Giao dịch.',
  laterHint:
    'Ghi lúc này thành một lần chuyển vào ví trả sau. Sửa được ở trang Giao dịch.',
  loanHint: 'Ghi lúc này thành một khoản chi. Sửa được ở trang Giao dịch.',
  noWallet: 'Bạn cần một ví không phải thẻ tín dụng để trả nợ.',
  submit: 'Ghi nhận',
  amountError: 'Nhập số tiền lớn hơn 0.',
  tooMuch: (owed: bigint) => `Chỉ trả được tối đa ${money(owed)}.`,
  most: (owed: bigint) => `Tối đa ${money(owed)}`,
  walletError: 'Chọn ví không phải thẻ tín dụng.',
  categoryError: 'Chọn danh mục chi.',
  nothingOwed: 'Khoản nợ này đã trả xong.',
} as const;

export const PLAN_COPY = {
  title: 'Trả thêm mỗi tháng',
  description: 'Đặt số tiền trả thêm ngoài mức tối thiểu',
  amount: 'Số tiền trả thêm mỗi tháng',
  hint: 'Để trống nếu chỉ trả mức tối thiểu.',
  error: 'Nhập số tiền từ 0 trở lên.',
  line: 'Ngoài mức tối thiểu của các khoản nợ',
  now: 'Hiện tại',
  then: 'Nếu trả thêm',
  debtFree: (month: string) => `Hết nợ ${month}`,
} as const;

export const NOTICES = {
  created: 'Đã thêm khoản nợ',
  saved: 'Đã lưu khoản nợ',
  removed: 'Đã xóa khoản nợ',
  paid: (amount: bigint) => `Đã ghi nhận trả ${money(amount)}`,
  strategy: (strategy: DebtStrategy) =>
    `Đã đổi sang ${STRATEGIES[strategy].name}`,
  extra: 'Đã lưu số tiền trả thêm',
} as const;

/**
 * A typed yearly rate as basis points, with integers only: "12,5" is 1250.
 * Null for text that is not 0 to 100 with at most two decimals.
 */
export function readApr(text: string): number | null {
  const match = /^(\d{1,3})(?:[.,](\d{1,2}))?$/.exec(text.trim());
  if (!match) return null;
  const bps = Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'));
  return bps <= 10_000 ? bps : null;
}
