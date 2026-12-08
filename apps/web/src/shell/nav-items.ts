import {
  ArrowLeftRight,
  CircleUser,
  ClipboardList,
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
import { ACCOUNT_PATH, SETTINGS_PATH } from '../settings/path.js';
import { WALLETS_PATH } from '../wallets/path.js';

export type NavPath =
  | '/'
  | '/transactions'
  | '/budget'
  | typeof WALLETS_PATH
  | typeof GOALS_PATH
  | typeof DEBTS_PATH
  | typeof SETTINGS_PATH
  | typeof ACCOUNT_PATH;

/** The screens of "Kế hoạch", the plan tab of a phone. */
export type PlanPath = '/budget' | typeof GOALS_PATH | typeof DEBTS_PATH;

/**
 * The plan screen a path belongs to, if any: a goal or a debt counts as its
 * list (ADR-084).
 */
export function planOf(path: string): PlanPath | null {
  if (path === '/budget') return '/budget';
  for (const list of [GOALS_PATH, DEBTS_PATH] as const) {
    if (path === list || path.startsWith(`${list}/`)) return list;
  }
  return null;
}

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

/** The tabs of a phone before the add button. */
export const BOTTOM_BEFORE: readonly NavItem[] = [OVERVIEW, TRANSACTIONS];

/** The plan tab, which leads to the plan screen last opened. */
export const PLAN_TAB = { label: 'Kế hoạch', icon: ClipboardList } as const;

/** The account tab, which opens the page "Tài khoản". */
export const ACCOUNT_TAB: NavItem = {
  to: ACCOUNT_PATH,
  label: 'Tài khoản',
  icon: CircleUser,
};
