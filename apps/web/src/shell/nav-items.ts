import {
  ArrowLeftRight,
  CreditCard,
  LayoutGrid,
  PieChart,
  Settings,
  Target,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { DEBTS_PATH } from '../debts/path.js';
import { GOALS_PATH } from '../goals/path.js';
import { FEATURES } from '../lib/features.js';
import { SETTINGS_PATH } from '../settings/path.js';
import { WALLETS_PATH } from '../wallets/path.js';

export type NavPath =
  | '/'
  | '/transactions'
  | '/budget'
  | typeof WALLETS_PATH
  | typeof GOALS_PATH
  | typeof DEBTS_PATH
  | typeof SETTINGS_PATH;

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

const WALLETS: NavItem = { to: WALLETS_PATH, label: 'Ví', icon: Wallet };

/**
 * The entries of daily use, without a heading (ADR-084). Read at each render,
 * as Ví follows the flag of the wallets.
 */
export function dailyItems(): readonly NavItem[] {
  return FEATURES.walletManagement
    ? [OVERVIEW, TRANSACTIONS, WALLETS]
    : [OVERVIEW, TRANSACTIONS];
}

/** "Kế hoạch" of the sidebar and the rail. */
export const PLAN_ITEMS: readonly NavItem[] = [
  BUDGET,
  GOALS,
  { to: DEBTS_PATH, label: 'Nợ', icon: CreditCard },
];

/** The one entry at the foot, which opens the page "Cài đặt". */
export const SETTINGS_ITEM: NavItem = {
  to: SETTINGS_PATH,
  label: 'Cài đặt',
  icon: Settings,
};

/** The tabs of a phone, two on each side of the add button. */
export const BOTTOM_ITEMS = {
  before: [OVERVIEW, TRANSACTIONS],
  after: [BUDGET, GOALS],
} as const;
