/**
 * The names the system writes into a workspace, in both languages (ADR-090).
 * A name is stored as written, so a lookup by name accepts either one.
 */
import type { Language } from './i18n.js';

type Names = Readonly<Record<Language, string>>;

export const DEFAULT_CATEGORY_NAMES = {
  food: { vi: 'Ăn uống', en: 'Food and drink' },
  coffee: { vi: 'Cà phê', en: 'Coffee' },
  transport: { vi: 'Di chuyển', en: 'Transport' },
  bills: { vi: 'Hóa đơn', en: 'Bills' },
  shopping: { vi: 'Mua sắm', en: 'Shopping' },
  entertainment: { vi: 'Giải trí', en: 'Entertainment' },
  health: { vi: 'Sức khỏe', en: 'Health' },
  education: { vi: 'Học tập', en: 'Education' },
  other: { vi: 'Khác', en: 'Other' },
  salary: { vi: 'Lương', en: 'Salary' },
  bonus: { vi: 'Thưởng', en: 'Bonus' },
  otherIncome: { vi: 'Thu nhập khác', en: 'Other income' },
} as const satisfies Record<string, Names>;

export type DefaultCategoryKey = keyof typeof DEFAULT_CATEGORY_NAMES;

/** Whether a stored name is that default category, in either language. */
export function isDefaultCategoryName(
  name: string,
  key: DefaultCategoryKey,
): boolean {
  const names: Names = DEFAULT_CATEGORY_NAMES[key];
  return name === names.vi || name === names.en;
}

export const SYSTEM_NAMES = {
  personalWorkspace: { vi: 'Cá nhân', en: 'Personal' },
  cashWallet: { vi: 'Tiền mặt', en: 'Cash' },
  emergencyFund: { vi: 'Quỹ khẩn cấp', en: 'Emergency fund' },
  leftoverTransfer: {
    vi: 'Chuyển sang Tiết kiệm',
    en: 'Transfer to Savings',
  },
  /** Also the category that the web preselects for such a fee, if there is one. */
  installmentFee: { vi: 'Phí trả góp', en: 'Installment fee' },
} as const satisfies Record<string, Names>;
