/** The words of the goal forms and of the owner's actions (ADR-036). */
import type { GoalIcon } from '@fintrack/shared';
import { defineCopy } from '@fintrack/ui';
import { money } from './copy.js';

export const ACTION_COPY = defineCopy(
  {
    create: 'Tạo mục tiêu',
    createFund: 'Tạo quỹ khẩn cấp',
    add: 'Góp thêm',
    take: 'Rút ra',
    edit: 'Sửa mục tiêu',
    raise: 'Tăng tự góp',
    postpone: 'Lùi hạn',
  },
  {
    create: 'Create goal',
    createFund: 'Create emergency fund',
    add: 'Contribute',
    take: 'Withdraw',
    edit: 'Edit goal',
    raise: 'Raise auto-contribution',
    postpone: 'Move deadline',
  },
);

export const FORM_COPY = defineCopy(
  {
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
    monthCount: (count: number) => `${count} tháng`,
    wallet: 'Giữ tiền ở',
    walletEmpty: 'Chọn ví',
    newWallet: 'Ví mới',
    walletName: 'Tên ví mới',
    walletType: 'Loại ví',
    openingBalance: 'Số đã có',
    openingHint: 'Để trống nếu chưa có đồng nào.',
    auto: 'Tự góp',
    autoHint:
      'Bật nghĩa là bạn xác nhận số tiền này được chuyển thật mỗi tháng.',
    autoAmount: 'Mỗi tháng',
    autoDay: 'Ngày',
    dayOption: (day: number) => `Ngày ${day}`,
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
  },
  {
    createTitle: 'Create goal',
    editTitle: 'Edit goal',
    createFundTitle: 'Create emergency fund',
    editFundTitle: 'Edit emergency fund',
    description:
      'Enter the goal, the wallet that holds it, and the auto-contribution',
    name: 'Name',
    namePlaceholder: 'For example: Tet, laptop, travel',
    icon: 'Icon',
    target: 'Target amount',
    deadlineMonth: 'Due month',
    deadlineYear: 'Due year',
    months: 'Months of spending',
    monthCount: (count) => `${count} ${count === 1 ? 'month' : 'months'}`,
    wallet: 'Money held in',
    walletEmpty: 'Choose a wallet',
    newWallet: 'New wallet',
    walletName: 'New wallet name',
    walletType: 'Wallet type',
    openingBalance: 'Already saved',
    openingHint: 'Leave empty if you have nothing yet.',
    auto: 'Auto-contribution',
    autoHint:
      'Turning it on confirms that this amount is really moved each month.',
    autoAmount: 'Each month',
    autoDay: 'Day',
    dayOption: (day) => `Day ${day}`,
    enough: (month) => `Enough to meet the ${month} deadline`,
    autoWallet: 'Take from wallet',
    amountPlaceholder: 'For example: 1500k',
    noSource:
      'You need a wallet other than the holding one, not a credit card.',
    cancel: 'Cancel',
    save: 'Save',
    remove: 'Delete goal',
    removeTitle: (name) => `Delete the goal “${name}”?`,
    removeText: 'The wallet and recorded transactions stay as they are.',
    removeConfirm: 'Delete goal',
    saveError: "Couldn't save. Please try again.",
    walletsError: "Couldn't load the wallet list. Please try again.",
    walletsLoading: 'Loading wallets',
    conflict:
      'This wallet is already used by another goal, or the fund already exists.',
  },
);

export const WALLET_TYPE_LABELS = defineCopy(
  {
    cash: 'Tiền mặt',
    bank: 'Ngân hàng',
    ewallet: 'Ví điện tử',
  },
  {
    cash: 'Cash',
    bank: 'Bank',
    ewallet: 'E-wallet',
  },
);

export const ICON_LABELS = defineCopy(
  {
    gift: 'Quà',
    book: 'Học tập',
    plane: 'Du lịch',
    trending: 'Đầu tư',
    home: 'Nhà cửa',
  } satisfies Record<GoalIcon, string>,
  {
    gift: 'Gift',
    book: 'Study',
    plane: 'Travel',
    trending: 'Investing',
    home: 'Home',
  },
);

/** By the path of the field in a request, as the API names it. */
export const FIELD_ERRORS = defineCopy(
  {
    name: 'Nhập tên mục tiêu, tối đa 100 ký tự.',
    target: 'Nhập số tiền mục tiêu lớn hơn 0.',
    deadline: 'Hạn không được trước tháng này.',
    months: 'Chọn từ 1 đến 12 tháng.',
    walletId: 'Chọn ví giữ tiền.',
    'newWallet.name': 'Nhập tên ví, không có dấu phẩy.',
    'newWallet.openingBalance': 'Số đã có không hợp lệ.',
    'auto.amount': 'Nhập số tiền tự góp lớn hơn 0.',
    'auto.walletId': 'Chọn ví để lấy tiền, khác ví giữ tiền.',
  },
  {
    name: 'Enter a goal name of at most 100 characters.',
    target: 'Enter a target amount greater than 0.',
    deadline: 'The deadline cannot be before this month.',
    months: 'Choose from 1 to 12 months.',
    walletId: 'Choose the wallet that holds the money.',
    'newWallet.name': 'Enter a wallet name without commas.',
    'newWallet.openingBalance': 'The saved amount is not valid.',
    'auto.amount': 'Enter an auto-contribution greater than 0.',
    'auto.walletId':
      'Choose a wallet to take from, other than the holding one.',
  },
);

export const CONTRIBUTION_COPY = defineCopy(
  {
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
  },
  {
    addTitle: (name) => `Contribute to ${name}`,
    takeTitle: (name) => `Withdraw from ${name}`,
    direction: 'Contribute or withdraw',
    description: 'Record a transfer between two wallets',
    amount: 'Amount',
    from: 'From wallet',
    to: 'To wallet',
    hint: 'Recorded now. You can edit it on the Transactions page.',
    addSubmit: 'Contribute',
    takeSubmit: 'Withdraw',
    amountError: 'Enter an amount greater than 0.',
    walletError: 'Choose a wallet.',
    tooMuch: (saved) => `You can withdraw at most ${money(saved)}.`,
    nothingSaved: 'The goal has no money to withdraw yet.',
    noWallet: 'You need another wallet to move money.',
  },
);

export const NOTICES = defineCopy(
  {
    created: 'Đã tạo mục tiêu',
    saved: 'Đã lưu mục tiêu',
    removed: 'Đã xóa mục tiêu',
    added: (amount: bigint) => `Đã góp ${money(amount)}`,
    taken: (amount: bigint) => `Đã rút ${money(amount)}`,
    autoOn: 'Đã bật tự góp',
    autoOff: 'Đã tắt tự góp',
    raised: 'Đã tăng tự góp',
    postponed: 'Đã lùi hạn',
  },
  {
    created: 'Goal created',
    saved: 'Goal saved',
    removed: 'Goal deleted',
    added: (amount) => `Contributed ${money(amount)}`,
    taken: (amount) => `Withdrew ${money(amount)}`,
    autoOn: 'Auto-contribution turned on',
    autoOff: 'Auto-contribution turned off',
    raised: 'Auto-contribution raised',
    postponed: 'Deadline moved',
  },
);
