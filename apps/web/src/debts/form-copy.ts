/** The words of the debt forms and of the owner's actions (ADR-037). */
import type {
  Debt,
  DebtIcon,
  DebtKind,
  DebtStrategy,
  Language,
} from '@fintrack/shared';
import { defineCopy } from '@fintrack/ui';
import { money } from '../goals/copy.js';
import { DEBTS_COPY, STRATEGIES } from './copy.js';

export const ACTION_COPY = defineCopy(
  {
    create: 'Thêm khoản nợ',
    edit: 'Sửa khoản nợ',
    pay: 'Ghi nhận đã trả',
    extra: 'Đổi số tiền trả thêm mỗi tháng',
    extraRow: (amount: bigint) => `Trả thêm mỗi tháng · ${money(amount)}`,
    choose: (strategy: DebtStrategy) =>
      `Dùng chiến lược ${STRATEGIES.vi[strategy].name}`,
  },
  {
    create: 'Add debt',
    edit: 'Edit debt',
    pay: 'Record payment',
    extra: 'Change the extra payment each month',
    extraRow: (amount) => `Extra each month · ${money(amount)}`,
    choose: (strategy) => `Use the ${STRATEGIES.en[strategy].name} strategy`,
  },
);

export const FORM_COPY = defineCopy(
  {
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
    owedOptional: 'Dư nợ hiện tại (không bắt buộc)',
    owedLaterHint:
      'Để trống nếu chưa nợ; khi đó dư nợ là tổng lịch trả bạn nhập.',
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
    dayOption: (day: number) => `Ngày ${day}`,
    noBillDay: 'Không có',
    flexible: 'Linh hoạt',
    amountPlaceholder: 'Ví dụ: 1tr5',
    cancel: 'Hủy',
    save: 'Lưu',
    close: 'Đã hiểu',
    retry: 'Thử lại',
    remove: 'Xóa khoản nợ',
    removeTitle: (name: string) => `Xóa khoản nợ “${name}”?`,
    removeText:
      'Ví và các giao dịch đã ghi vẫn giữ nguyên. Không hoàn tác được.',
    removeConfirm: 'Xóa khoản nợ',
    saveError: 'Không lưu được. Vui lòng thử lại.',
    walletTaken: 'Ví này đã dùng cho một khoản nợ khác.',
    cardArchived: 'Ví của thẻ đã lưu trữ. Khôi phục ví rồi ghi nhận lại.',
    payLaterArchived: 'Ví trả sau đã lưu trữ. Khôi phục ví rồi ghi nhận lại.',
    scheduleChanged: 'Lịch trả vừa thay đổi. Đóng và mở lại để sửa.',
    walletsError: 'Không tải được danh sách ví.',
    loadingChoices: 'Đang tải ví và danh mục',
    choicesError: 'Không tải được ví và danh mục.',
  },
  {
    createTitle: 'Add debt',
    editTitle: 'Edit debt',
    description: 'Enter the debt, its rate, minimum payment, and due date',
    kind: 'Debt type',
    name: 'Debt name',
    namePlaceholder: 'For example: VIB card, car loan',
    icon: 'Icon',
    cardWallet: 'Card wallet',
    newWallet: 'New card wallet',
    walletName: 'Card wallet name',
    laterWallet: 'Pay later wallet',
    newLaterWallet: 'New Pay later wallet',
    laterWalletName: 'Pay later wallet name',
    creditLimit: 'Card limit',
    lender: 'Lender',
    lenderOptional: 'Lender (optional)',
    principal: 'Amount first borrowed',
    owed: 'Current balance owed',
    owedHint: 'Copy it from the latest statement so the balance matches.',
    owedOptional: 'Current balance owed (optional)',
    owedLaterHint:
      'Leave it empty if nothing is owed yet; it then becomes the total of the schedule you enter.',
    apr: 'Interest rate (%/year)',
    aprPlaceholder: 'For example: 28 or 12,5',
    line: 'Interest rate, minimum payment, and due date',
    minPayment: 'Minimum payment',
    minPaymentOptional: 'Minimum payment (optional)',
    statementDay: 'Statement day',
    dueDay: 'Due date',
    billDay: 'Bill issue day',
    dueFromBill: 'Follows the bill issue day',
    dayEmpty: 'Choose a day',
    dayOption: (day) => `Day ${day}`,
    noBillDay: 'None',
    flexible: 'Flexible',
    amountPlaceholder: 'For example: 1500k',
    cancel: 'Cancel',
    save: 'Save',
    close: 'Got it',
    retry: 'Try again',
    remove: 'Delete debt',
    removeTitle: (name) => `Delete the debt “${name}”?`,
    removeText:
      'The wallet and recorded transactions stay as they are. This cannot be undone.',
    removeConfirm: 'Delete debt',
    saveError: "Couldn't save. Please try again.",
    walletTaken: 'This wallet is already used by another debt.',
    cardArchived:
      'The card wallet is archived. Restore the wallet, then record again.',
    payLaterArchived:
      'The Pay later wallet is archived. Restore the wallet, then record again.',
    scheduleChanged:
      'The schedule just changed. Close and open it again to edit.',
    walletsError: "Couldn't load the wallet list.",
    loadingChoices: 'Loading wallets and categories',
    choicesError: "Couldn't load wallets and categories.",
  },
);

export const KIND_LABELS = defineCopy(
  {
    credit_card: 'Thẻ tín dụng',
    installment: 'Vay trả góp',
    personal: 'Vay cá nhân',
    pay_later: 'Trả sau',
  } satisfies Record<DebtKind, string>,
  {
    credit_card: 'Credit card',
    installment: 'Installment loan',
    personal: 'Personal loan',
    pay_later: 'Pay later',
  },
);

const PLACE = defineCopy(
  {
    by: (rank: number, strategy: string) => `ưu tiên #${rank} theo ${strategy}`,
  },
  { by: (rank, strategy) => `priority #${rank} by ${strategy}` },
);

/** "Thẻ tín dụng · ưu tiên #1 theo Avalanche", under the name of one debt. */
export function kindLine(
  debt: Debt,
  strategy: DebtStrategy,
  language: Language = 'vi',
): string {
  const place =
    debt.rank === null
      ? DEBTS_COPY[language].paidOff
      : PLACE[language].by(debt.rank, STRATEGIES[language][strategy].name);
  return `${KIND_LABELS[language][debt.kind]} · ${place}`;
}

export const ICON_LABELS = defineCopy(
  {
    card: 'Thẻ',
    vehicle: 'Xe',
    book: 'Học tập, thiết bị',
    gift: 'Người quen',
  } satisfies Record<DebtIcon, string>,
  {
    card: 'Card',
    vehicle: 'Vehicle',
    book: 'Study, devices',
    gift: 'Someone you know',
  },
);

/** By the path of the field in a request, as the API names it. */
export const FIELD_ERRORS = defineCopy(
  {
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
  },
  {
    name: 'Enter the debt name, at most 100 characters.',
    walletId: 'Choose a card wallet that no other debt uses.',
    'newWallet.name': 'Enter a wallet name without commas.',
    'newWallet.creditLimit': 'Enter a limit greater than 0.',
    lender: "Enter the lender's name, at most 100 characters.",
    principal: 'Enter a borrowed amount greater than 0.',
    owed: 'Enter the current balance owed, 0 or more.',
    aprBps: 'Enter a rate from 0 to 100, with at most 2 decimals.',
    minPayment: 'Enter a minimum payment greater than 0.',
    statementDay: 'Choose the statement day.',
    dueDay: 'Choose the due date.',
  },
);

export const PAYMENT_COPY = defineCopy(
  {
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
  },
  {
    title: (name) => `Record payment · ${name}`,
    description: 'Record one debt payment as one transaction',
    amount: 'Amount paid',
    wallet: 'Pay from wallet',
    walletEmpty: 'Choose a wallet',
    category: 'Expense category',
    categoryEmpty: 'Choose a category',
    cardHint:
      'Records a transfer into the card wallet, dated now. You can edit it on the Transactions page.',
    laterHint:
      'Records a transfer into the Pay later wallet, dated now. You can edit it on the Transactions page.',
    loanHint:
      'Records an expense, dated now. You can edit it on the Transactions page.',
    noWallet: 'You need a wallet that is not a credit card to pay a debt.',
    submit: 'Record',
    amountError: 'Enter an amount greater than 0.',
    tooMuch: (owed) => `You can pay at most ${money(owed)}.`,
    most: (owed) => `At most ${money(owed)}`,
    walletError: 'Choose a wallet that is not a credit card.',
    categoryError: 'Choose an expense category.',
    nothingOwed: 'This debt is already paid off.',
  },
);

export const PLAN_COPY = defineCopy(
  {
    title: 'Trả thêm mỗi tháng',
    description: 'Đặt số tiền trả thêm ngoài mức tối thiểu',
    amount: 'Số tiền trả thêm mỗi tháng',
    hint: 'Để trống nếu chỉ trả mức tối thiểu.',
    error: 'Nhập số tiền từ 0 trở lên.',
    line: 'Ngoài mức tối thiểu của các khoản nợ',
    now: 'Hiện tại',
    then: 'Nếu trả thêm',
    debtFree: (month: string) => `Hết nợ ${month}`,
  },
  {
    title: 'Extra payment each month',
    description: 'Set the amount paid on top of the minimums',
    amount: 'Extra payment each month',
    hint: 'Leave empty to pay only the minimums.',
    error: 'Enter an amount of 0 or more.',
    line: "On top of the debts' minimum payments",
    now: 'Now',
    then: 'With the extra',
    debtFree: (month) => `Debt-free ${month}`,
  },
);

export const NOTICES = defineCopy(
  {
    created: 'Đã thêm khoản nợ',
    saved: 'Đã lưu khoản nợ',
    removed: 'Đã xóa khoản nợ',
    paid: (amount: bigint) => `Đã ghi nhận trả ${money(amount)}`,
    strategy: (strategy: DebtStrategy) =>
      `Đã đổi sang ${STRATEGIES.vi[strategy].name}`,
    extra: 'Đã lưu số tiền trả thêm',
  },
  {
    created: 'Debt added',
    saved: 'Debt saved',
    removed: 'Debt deleted',
    paid: (amount) => `Recorded a payment of ${money(amount)}`,
    strategy: (strategy) => `Switched to ${STRATEGIES.en[strategy].name}`,
    extra: 'Extra payment saved',
  },
);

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
