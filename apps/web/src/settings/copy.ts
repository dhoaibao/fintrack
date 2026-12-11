import { defineCopy } from '@fintrack/ui';

export const SETTINGS_PAGE = defineCopy(
  {
    title: 'Cài đặt',
    back: 'Quay lại',
    ai: {
      title: 'Nhà cung cấp AI',
      line: 'Kết nối mô hình để nhập nhanh bằng câu tự nhiên.',
    },
    notifications: {
      title: 'Thông báo',
      line: 'Cảnh báo ngân sách, nhắc hạn trả nợ và email.',
    },
    theme: 'Giao diện',
    language: 'Ngôn ngữ',
    languageFailed: 'Chưa lưu được ngôn ngữ. Vui lòng thử lại.',
  },
  {
    title: 'Settings',
    back: 'Back',
    ai: {
      title: 'AI providers',
      line: 'Connect a model to quick add with plain sentences.',
    },
    notifications: {
      title: 'Notifications',
      line: 'Budget alerts, debt reminders, and email.',
    },
    theme: 'Theme',
    language: 'Language',
    languageFailed: 'Could not save the language. Please try again.',
  },
);

export const ACCOUNT_PAGE = defineCopy(
  {
    title: 'Tài khoản',
    workspaces: 'Không gian',
    wallets: 'Ví',
    settings: 'Cài đặt',
    signOut: 'Đăng xuất',
  },
  {
    title: 'Account',
    workspaces: 'Workspaces',
    wallets: 'Wallets',
    settings: 'Settings',
    signOut: 'Sign out',
  },
);
