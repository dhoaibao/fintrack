/** The words of S10 and of the wallet form. */
import type {
  Wallet,
  WalletArchiveRefusal,
  WalletColor,
  WalletType,
} from '@fintrack/shared';
import { WALLET_TYPE_LABELS } from '../overview/copy.js';

export const WALLETS_COPY = {
  title: 'Quản lý ví',
  crumbs: 'Đường dẫn',
  crumbParent: 'Tổng quan',
  back: 'Quay lại',
  add: 'Thêm ví',
  transfer: 'Chuyển ví',
  active: 'Đang dùng',
  orderHint: 'Kéo để đổi thứ tự hiển thị',
  total: 'Tổng tài sản',
  daily: 'Tiền dùng hằng ngày',
  savings: 'Tiết kiệm',
  name: 'Ví',
  type: 'Loại',
  digits: 'Số thẻ',
  balance: 'Số dư',
  change: 'Thay đổi',
  uncounted: 'Không tính vào tổng tài sản',
  noDigits: 'Không có số thẻ',
  loading: 'Đang tải ví',
  loadError: 'Không thể tải danh sách ví.',
  retry: 'Thử lại',
  orderFailed: 'Không đổi được thứ tự ví',
  dragRole: 'mục kéo được',
  dragHelp:
    'Để đổi thứ tự, nhấn phím cách, dùng phím mũi tên để di chuyển, rồi nhấn phím cách lần nữa để đặt xuống. Nhấn Esc để hủy.',
} as const;

/** "4 ví đang dùng", with the archived ones after it while there are any. */
export const walletCounts = (active: number, archived: number) =>
  archived === 0
    ? `${active} ví đang dùng`
    : `${active} ví đang dùng · ${archived} ví đã lưu trữ`;

export const ARCHIVE_COPY = {
  action: 'Lưu trữ ví',
  section: 'Đã lưu trữ',
  sectionNote: 'Không chọn được cho giao dịch mới. Giao dịch cũ giữ nguyên.',
  restore: 'Khôi phục',
  restoreFailed: 'Không khôi phục được ví',
  retry: 'Thử lại',
  cancel: 'Hủy',
  close: 'Đóng',
  checking: 'Đang kiểm tra ví',
  checkFailed: 'Không kiểm tra được ví này.',
  text: 'Ví sẽ ẩn khỏi lựa chọn khi thêm giao dịch. Giao dịch cũ giữ nguyên.',
  changed:
    'Lịch định kỳ hoặc mục tiêu dùng ví này vừa thay đổi. Kiểm tra lại rồi xác nhận.',
  failed: 'Không lưu trữ được ví lúc này. Vui lòng thử lại.',
} as const;

export const ARCHIVE_REFUSALS: Record<WalletArchiveRefusal, string> = {
  balance: 'Số dư của ví đang khác 0. Đưa số dư về 0 rồi lưu trữ.',
  goal: 'Một mục tiêu đang giữ tiền trong ví này. Xóa mục tiêu đó rồi lưu trữ.',
  debt: 'Thẻ này còn dư nợ. Trả hết nợ rồi lưu trữ.',
};

export const archiveTitle = (name: string) => `Lưu trữ ví “${name}”?`;

export const refusedTitle = (name: string) => `Chưa lưu trữ được ví “${name}”`;

/** What the dialog says will happen, with a sentence for each count above 0. */
export function archiveText(rules: number, goals: number): string {
  return [
    ARCHIVE_COPY.text,
    rules > 0
      ? `${rules} lịch định kỳ dùng ví này sẽ tạm dừng cho tới khi bạn đổi ví.`
      : '',
    goals > 0 ? `${goals} mục tiêu lấy tiền từ ví này sẽ tắt góp tự động.` : '',
  ]
    .filter(Boolean)
    .join(' ');
}

/** "Lưu trữ 12/2026", from a day of the workspace's clock. */
export const archivedIn = (day: string) =>
  `Lưu trữ ${day.slice(5, 7)}/${day.slice(0, 4)}`;

export const moreLabel = (name: string) => `Thao tác khác với ví ${name}`;

export const menuLabel = (name: string) => `Ví ${name}`;

export const restoreLabel = (name: string) => `Khôi phục ví ${name}`;

export const archivedToast = (name: string) => `Đã lưu trữ ví ${name}`;

export const restoredToast = (name: string) => `Đã khôi phục ví ${name}`;

export const editLabel = (name: string) => `Sửa ví ${name}`;

export const gripLabel = (name: string) => `Đổi vị trí ví ${name}`;

export const lastDigits = (digits: string) => `•••• ${digits}`;

/** The types that the daily money may sum, in the order that it names them. */
const DAILY_TYPES: readonly WalletType[] = [
  'bank',
  'ewallet',
  'cash',
  'credit',
];

/** "Ngân hàng, ví điện tử, tiền mặt": the types among the wallets summed. */
export function typeNames(wallets: readonly Wallet[]): string {
  const held = new Set(wallets.map((wallet) => wallet.type));
  const names = DAILY_TYPES.filter((type) => held.has(type))
    .map((type) => WALLET_TYPE_LABELS[type].toLocaleLowerCase('vi'))
    .join(', ');
  return names.charAt(0).toLocaleUpperCase('vi') + names.slice(1);
}

export const WALLET_FORM_COPY = {
  addTitle: 'Thêm ví',
  addHint: 'Ngân hàng, ví điện tử, tiền mặt hoặc tài khoản tiết kiệm',
  editTitle: 'Sửa ví',
  editDescription: 'Sửa tên, loại, số cuối và màu của ví',
  type: 'Loại ví',
  name: 'Tên ví',
  namePlaceholder: 'Ví dụ: Techcombank',
  digits: '4 số cuối',
  digitsPlaceholder: 'Không bắt buộc',
  opening: 'Số dư ban đầu',
  openingHint: 'Số tiền đang có trong ví hôm nay.',
  balance: 'Số dư hiện tại',
  balanceHint: 'Đổi số dư sẽ tạo một giao dịch điều chỉnh để lịch sử vẫn khớp.',
  color: 'Màu thẻ',
  counted: 'Tính vào tổng tài sản',
  countedHint: 'Tắt cho ví giữ hộ hoặc ví chung.',
  unnamed: 'Ví mới',
  cancel: 'Hủy',
  add: 'Thêm ví',
  save: 'Lưu',
  nameEmpty: 'Nhập tên ví.',
  nameComma: 'Tên ví không được có dấu phẩy.',
  nameLong: 'Tên ví dài quá 100 ký tự.',
  digitsWrong: 'Nhập đúng 4 chữ số, hoặc để trống.',
  openingWrong: 'Nhập số dư, hoặc để trống nếu ví đang trống.',
  balanceWrong: 'Nhập số dư, hoặc để trống để giữ nguyên.',
  failed: 'Không thể lưu ví lúc này. Vui lòng thử lại.',
} as const;

export const COLOR_LABELS: Record<WalletColor, string> = {
  indigo: 'Chàm',
  magenta: 'Đỏ tím',
  teal: 'Xanh ngọc',
  slate: 'Xám',
  orange: 'Cam',
  sky: 'Xanh trời',
  pink: 'Hồng',
};
