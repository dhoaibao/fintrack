/** The words of the goal forms and of the owner's actions (ADR-036). */
import type { GoalIcon } from '@fintrack/shared';
import { money } from './copy.js';

export const ACTION_COPY = {
  create: 'Tạo mục tiêu',
  createFund: 'Tạo quỹ khẩn cấp',
  add: 'Góp thêm',
  take: 'Rút ra',
  edit: 'Sửa mục tiêu',
  raise: 'Tăng tự góp',
  postpone: 'Lùi hạn',
} as const;

export const FORM_COPY = {
  createTitle: 'Tạo mục tiêu',
  editTitle: 'Sửa mục tiêu',
  createFundTitle: 'Tạo quỹ khẩn cấp',
  editFundTitle: 'Sửa quỹ khẩn cấp',
  description: 'Nhập mục tiêu, ví giữ tiền và lịch tự góp',
  name: 'Tên',
  namePlaceholder: 'Ví dụ: Tết, laptop, du lịch',
  icon: 'Biểu tượng',
  target: 'Số tiền mục tiêu',
  deadlineMonth: 'Tháng hạn',
  deadlineYear: 'Năm hạn',
  months: 'Số tháng chi tiêu',
  wallet: 'Giữ tiền ở',
  walletEmpty: 'Chọn ví',
  newWallet: 'Ví mới',
  walletName: 'Tên ví mới',
  walletType: 'Loại ví',
  openingBalance: 'Số đã có',
  openingHint: 'Để trống nếu chưa có đồng nào.',
  auto: 'Tự góp',
  autoHint: 'Bật nghĩa là bạn xác nhận số tiền này được chuyển thật mỗi tháng.',
  autoAmount: 'Mỗi tháng',
  autoDay: 'Ngày',
  enough: (month: string) => `Đủ để kịp hạn ${month}`,
  autoWallet: 'Lấy từ ví',
  amountPlaceholder: 'Ví dụ: 1tr5',
  noSource: 'Cần một ví khác ví giữ tiền, không phải thẻ tín dụng.',
  cancel: 'Hủy',
  save: 'Lưu',
  remove: 'Xóa mục tiêu',
  removeTitle: (name: string) => `Xóa mục tiêu “${name}”?`,
  removeText: 'Ví và các giao dịch đã ghi vẫn giữ nguyên.',
  removeConfirm: 'Xóa mục tiêu',
  saveError: 'Không lưu được. Vui lòng thử lại.',
  walletsError: 'Không tải được danh sách ví. Vui lòng thử lại.',
  walletsLoading: 'Đang tải ví',
  conflict: 'Ví này đã dùng cho mục tiêu khác, hoặc quỹ đã có.',
} as const;

export const WALLET_TYPE_LABELS = {
  cash: 'Tiền mặt',
  bank: 'Ngân hàng',
  ewallet: 'Ví điện tử',
} as const;

export const ICON_LABELS: Record<GoalIcon, string> = {
  gift: 'Quà',
  book: 'Học tập',
  plane: 'Du lịch',
  trending: 'Đầu tư',
  home: 'Nhà cửa',
};

/** By the path of the field in a request, as the API names it. */
export const FIELD_ERRORS: Record<string, string> = {
  name: 'Nhập tên mục tiêu, tối đa 100 ký tự.',
  target: 'Nhập số tiền mục tiêu lớn hơn 0.',
  deadline: 'Hạn không được trước tháng này.',
  months: 'Chọn từ 1 đến 12 tháng.',
  walletId: 'Chọn ví giữ tiền.',
  'newWallet.name': 'Nhập tên ví, không có dấu phẩy.',
  'newWallet.openingBalance': 'Số đã có không hợp lệ.',
  'auto.amount': 'Nhập số tiền tự góp lớn hơn 0.',
  'auto.walletId': 'Chọn ví để lấy tiền, khác ví giữ tiền.',
};

export const CONTRIBUTION_COPY = {
  addTitle: (name: string) => `Góp thêm vào ${name}`,
  takeTitle: (name: string) => `Rút ra từ ${name}`,
  direction: 'Góp hay rút',
  description: 'Ghi một lần chuyển tiền giữa hai ví',
  amount: 'Số tiền',
  from: 'Từ ví',
  to: 'Về ví',
  hint: 'Ghi lúc này. Sửa được ở trang Giao dịch.',
  addSubmit: 'Góp',
  takeSubmit: 'Rút',
  amountError: 'Nhập số tiền lớn hơn 0.',
  walletError: 'Chọn ví.',
  tooMuch: (saved: bigint) => `Chỉ rút được tối đa ${money(saved)}.`,
  nothingSaved: 'Mục tiêu chưa có tiền để rút.',
  noWallet: 'Bạn cần thêm một ví khác để chuyển tiền.',
} as const;

export const NOTICES = {
  created: 'Đã tạo mục tiêu',
  saved: 'Đã lưu mục tiêu',
  removed: 'Đã xóa mục tiêu',
  added: (amount: bigint) => `Đã góp ${money(amount)}`,
  taken: (amount: bigint) => `Đã rút ${money(amount)}`,
  autoOn: 'Đã bật tự góp',
  autoOff: 'Đã tắt tự góp',
  raised: 'Đã tăng tự góp',
  postponed: 'Đã lùi hạn',
} as const;
