import {
  ArrowLeftRight,
  Bell,
  CreditCard,
  Cpu,
  LayoutGrid,
  PieChart,
  Repeat,
  Target,
  type LucideIcon,
} from 'lucide-react';
import { AI_PROVIDERS_PATH } from '../ai-providers/path.js';
import { DEBTS_PATH } from '../debts/path.js';
import { GOALS_PATH } from '../goals/path.js';
import { NOTIFICATION_SETTINGS_PATH } from '../notifications/path.js';
import { RECURRING_RULES_PATH } from '../recurring/path.js';

export type NavPath =
  | '/'
  | '/transactions'
  | '/budget'
  | typeof GOALS_PATH
  | typeof DEBTS_PATH
  | typeof RECURRING_RULES_PATH
  | typeof AI_PROVIDERS_PATH
  | typeof NOTIFICATION_SETTINGS_PATH;

export interface NavItem {
  to: NavPath;
  label: string;
  icon: LucideIcon;
}

const OVERVIEW: NavItem = { to: '/', label: 'Tổng quan', icon: LayoutGrid };
const TRANSACTIONS: NavItem = {
  to: '/transactions',
  label: 'Giao dịch',
  icon: ArrowLeftRight,
};
const BUDGET: NavItem = { to: '/budget', label: 'Ngân sách', icon: PieChart };
const GOALS: NavItem = { to: GOALS_PATH, label: 'Mục tiêu', icon: Target };

/** "Tài chính" of the sidebar, and all that the rail shows. */
export const FINANCE_ITEMS: readonly NavItem[] = [
  OVERVIEW,
  TRANSACTIONS,
  BUDGET,
  GOALS,
  { to: DEBTS_PATH, label: 'Nợ', icon: CreditCard },
  { to: RECURRING_RULES_PATH, label: 'Định kỳ', icon: Repeat },
];

/** "Cài đặt" of the sidebar. */
export const SETTINGS_ITEMS: readonly NavItem[] = [
  { to: AI_PROVIDERS_PATH, label: 'Nhà cung cấp AI', icon: Cpu },
  { to: NOTIFICATION_SETTINGS_PATH, label: 'Thông báo', icon: Bell },
];

/** The tabs of a phone, two on each side of the add button. */
export const BOTTOM_ITEMS = {
  before: [OVERVIEW, TRANSACTIONS],
  after: [BUDGET, GOALS],
} as const;
