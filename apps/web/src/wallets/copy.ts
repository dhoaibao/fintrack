/** The words of S10 and of the wallet form. */
import type {
  Language,
  Wallet,
  WalletArchiveRefusal,
  WalletColor,
  WalletType,
} from '@fintrack/shared';
import { defineCopy } from '@fintrack/ui';
import { WALLET_TYPE_LABELS } from '../overview/copy.js';

export const WALLETS_COPY = defineCopy(
  {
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
    /** "4 ví đang dùng", with the archived ones after it while there are any. */
    counts: (active: number, archived: number) =>
      archived === 0
        ? `${active} ví đang dùng`
        : `${active} ví đang dùng · ${archived} ví đã lưu trữ`,
    moreLabel: (name: string) => `Thao tác khác với ví ${name}`,
    menuLabel: (name: string) => `Ví ${name}`,
    editLabel: (name: string) => `Sửa ví ${name}`,
    gripLabel: (name: string) => `Đổi vị trí ví ${name}`,
    place: (position: number, total: number) =>
      `vị trí ${position} trên ${total}`,
    picked: (name: string, place: string) => `Đã nhấc ${name}, ${place}.`,
    movedOver: (name: string, place: string) => `${name} đang ở ${place}.`,
    outside: (name: string) => `${name} đang ở ngoài danh sách.`,
    dropped: (name: string, place: string) => `Đã đặt ${name} ở ${place}.`,
    putBack: (name: string) => `Đã đặt ${name} về chỗ cũ.`,
    cancelled: (name: string) => `Đã hủy, ${name} về chỗ cũ.`,
  },
  {
    title: 'Manage wallets',
    crumbs: 'Breadcrumb',
    crumbParent: 'Overview',
    back: 'Back',
    add: 'Add wallet',
    transfer: 'Transfer',
    active: 'In use',
    orderHint: 'Drag to change the display order',
    total: 'Total assets',
    daily: 'Everyday money',
    savings: 'Savings',
    name: 'Wallet',
    type: 'Type',
    digits: 'Card number',
    balance: 'Balance',
    change: 'Change',
    uncounted: 'Not counted in total assets',
    noDigits: 'No card number',
    loading: 'Loading wallets',
    loadError: "Couldn't load the wallet list.",
    retry: 'Try again',
    orderFailed: "Couldn't change the wallet order",
    dragRole: 'draggable item',
    dragHelp:
      'To change the order, press the space bar, move with the arrow keys, then press the space bar again to drop. Press Esc to cancel.',
    counts: (active, archived) =>
      archived === 0
        ? `${active} ${active === 1 ? 'wallet' : 'wallets'} in use`
        : `${active} ${active === 1 ? 'wallet' : 'wallets'} in use · ${archived} archived`,
    moreLabel: (name) => `More actions for wallet ${name}`,
    menuLabel: (name) => `Wallet ${name}`,
    editLabel: (name) => `Edit wallet ${name}`,
    gripLabel: (name) => `Move wallet ${name}`,
    place: (position, total) => `position ${position} of ${total}`,
    picked: (name, place) => `Picked up ${name}, ${place}.`,
    movedOver: (name, place) => `${name} is at ${place}.`,
    outside: (name) => `${name} is outside the list.`,
    dropped: (name, place) => `Dropped ${name} at ${place}.`,
    putBack: (name) => `Put ${name} back where it was.`,
    cancelled: (name) => `Cancelled, ${name} is back where it was.`,
  },
);

export const ARCHIVE_COPY = defineCopy(
  {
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
    title: (name: string) => `Lưu trữ ví “${name}”?`,
    refusedTitle: (name: string) => `Chưa lưu trữ được ví “${name}”`,
    rulesPause: (rules: number) =>
      `${rules} lịch định kỳ dùng ví này sẽ tạm dừng cho tới khi bạn đổi ví.`,
    goalsStop: (goals: number) =>
      `${goals} mục tiêu lấy tiền từ ví này sẽ tắt góp tự động.`,
    /** "Lưu trữ 12/2026", from a day of the workspace's clock. */
    archivedIn: (day: string) =>
      `Lưu trữ ${day.slice(5, 7)}/${day.slice(0, 4)}`,
    restoreLabel: (name: string) => `Khôi phục ví ${name}`,
    archivedToast: (name: string) => `Đã lưu trữ ví ${name}`,
    restoredToast: (name: string) => `Đã khôi phục ví ${name}`,
  },
  {
    action: 'Archive wallet',
    section: 'Archived',
    sectionNote:
      'Not available for new transactions. Old transactions stay as they are.',
    restore: 'Restore',
    restoreFailed: "Couldn't restore the wallet",
    retry: 'Try again',
    cancel: 'Cancel',
    close: 'Close',
    checking: 'Checking the wallet',
    checkFailed: "Couldn't check this wallet.",
    text: 'The wallet will be hidden when you add a transaction. Old transactions stay as they are.',
    changed:
      'A recurring schedule or goal that uses this wallet just changed. Check again, then confirm.',
    failed: "Couldn't archive the wallet right now. Please try again.",
    title: (name) => `Archive wallet “${name}”?`,
    refusedTitle: (name) => `Wallet “${name}” can't be archived yet`,
    rulesPause: (rules) =>
      `${rules} recurring ${rules === 1 ? 'schedule that uses' : 'schedules that use'} this wallet will pause until you change the wallet.`,
    goalsStop: (goals) =>
      `${goals} ${goals === 1 ? 'goal that takes' : 'goals that take'} money from this wallet will stop contributing automatically.`,
    archivedIn: (day) => `Archived ${day.slice(5, 7)}/${day.slice(0, 4)}`,
    restoreLabel: (name) => `Restore wallet ${name}`,
    archivedToast: (name) => `Archived wallet ${name}`,
    restoredToast: (name) => `Restored wallet ${name}`,
  },
);

export const ARCHIVE_REFUSALS = defineCopy(
  {
    balance: 'Số dư của ví đang khác 0. Đưa số dư về 0 rồi lưu trữ.',
    goal: 'Một mục tiêu đang giữ tiền trong ví này. Xóa mục tiêu đó rồi lưu trữ.',
    debt: 'Thẻ này còn dư nợ. Trả hết nợ rồi lưu trữ.',
  } satisfies Record<WalletArchiveRefusal, string>,
  {
    balance:
      "The wallet's balance is not 0. Bring the balance to 0, then archive.",
    goal: 'A goal is holding money in this wallet. Delete that goal, then archive.',
    debt: 'This card still has a balance owed. Pay it off, then archive.',
  },
);

/** What the dialog says will happen, with a sentence for each count above 0. */
export function archiveText(
  rules: number,
  goals: number,
  language: Language = 'vi',
): string {
  const copy = ARCHIVE_COPY[language];
  return [
    copy.text,
    rules > 0 ? copy.rulesPause(rules) : '',
    goals > 0 ? copy.goalsStop(goals) : '',
  ]
    .filter(Boolean)
    .join(' ');
}

export const lastDigits = (digits: string) => `•••• ${digits}`;

/** The types that the daily money may sum, in the order that it names them. */
const DAILY_TYPES: readonly WalletType[] = [
  'bank',
  'ewallet',
  'cash',
  'credit',
];

/** "Ngân hàng, ví điện tử, tiền mặt": the types among the wallets summed. */
export function typeNames(
  wallets: readonly Wallet[],
  language: Language = 'vi',
): string {
  const held = new Set(wallets.map((wallet) => wallet.type));
  const names = DAILY_TYPES.filter((type) => held.has(type))
    .map((type) =>
      WALLET_TYPE_LABELS[language][type].toLocaleLowerCase(language),
    )
    .join(', ');
  return names.charAt(0).toLocaleUpperCase(language) + names.slice(1);
}

export const WALLET_FORM_COPY = defineCopy(
  {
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
    balanceHint:
      'Đổi số dư sẽ tạo một giao dịch điều chỉnh để lịch sử vẫn khớp.',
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
  },
  {
    addTitle: 'Add wallet',
    addHint: 'A bank, e-wallet, cash, or savings account',
    editTitle: 'Edit wallet',
    editDescription: "Edit the wallet's name, type, last digits, and color",
    type: 'Wallet type',
    name: 'Wallet name',
    namePlaceholder: 'For example: Techcombank',
    digits: 'Last 4 digits',
    digitsPlaceholder: 'Optional',
    opening: 'Opening balance',
    openingHint: 'The money in the wallet today.',
    balance: 'Current balance',
    balanceHint:
      'Changing the balance records an adjustment transaction so the history still adds up.',
    color: 'Card color',
    counted: 'Count in total assets',
    countedHint: 'Turn off for money you hold for others or a shared wallet.',
    unnamed: 'New wallet',
    cancel: 'Cancel',
    add: 'Add wallet',
    save: 'Save',
    nameEmpty: 'Enter a wallet name.',
    nameComma: 'A wallet name cannot contain a comma.',
    nameLong: 'The wallet name is longer than 100 characters.',
    digitsWrong: 'Enter exactly 4 digits, or leave it empty.',
    openingWrong: 'Enter a balance, or leave it empty if the wallet is empty.',
    balanceWrong: 'Enter a balance, or leave it empty to keep it.',
    failed: "Couldn't save the wallet right now. Please try again.",
  },
);

export const COLOR_LABELS = defineCopy(
  {
    indigo: 'Chàm',
    magenta: 'Đỏ tím',
    teal: 'Xanh ngọc',
    slate: 'Xám',
    orange: 'Cam',
    sky: 'Xanh trời',
    pink: 'Hồng',
  } satisfies Record<WalletColor, string>,
  {
    indigo: 'Indigo',
    magenta: 'Magenta',
    teal: 'Teal',
    slate: 'Gray',
    orange: 'Orange',
    sky: 'Sky blue',
    pink: 'Pink',
  },
);
