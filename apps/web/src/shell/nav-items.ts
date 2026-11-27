import {
  ArrowLeftRight,
  CircleDot,
  LayoutGrid,
  PieChart,
  type LucideIcon,
} from 'lucide-react';

export type NavTabPath =
  '/' | '/transactions' | '/budget' | '/goals' | '/debts';

export interface NavItem {
  to: NavTabPath;
  label: string;
  icon: LucideIcon;
  mobile: boolean;
}

export const NAV_ITEMS: readonly NavItem[] = [
  { to: '/', label: 'Tổng quan', icon: LayoutGrid, mobile: true },
  {
    to: '/transactions',
    label: 'Giao dịch',
    icon: ArrowLeftRight,
    mobile: true,
  },
  { to: '/budget', label: 'Ngân sách', icon: PieChart, mobile: true },
  { to: '/goals', label: 'Mục tiêu', icon: CircleDot, mobile: true },
  { to: '/debts', label: 'Nợ', icon: CircleDot, mobile: false },
];
