/** The words of S10 and of the wallet form. */
import type { Wallet, WalletColor, WalletType } from '@fintrack/shared';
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

export const activeCount = (wallets: number) => `${wallets} ví đang dùng`;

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
