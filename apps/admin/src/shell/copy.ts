/** The text of the frame and of a region that did not load (ADR-090). */
import { defineCopy } from '@fintrack/ui';

export const SHELL_COPY = defineCopy(
  {
    theme: 'Giao diện',
    themes: [
      { value: 'light', label: 'Sáng' },
      { value: 'dark', label: 'Tối' },
      { value: 'system', label: 'Hệ thống' },
    ],
    signOut: 'Đăng xuất',
    retry: 'Thử lại',
  },
  {
    theme: 'Theme',
    themes: [
      { value: 'light', label: 'Light' },
      { value: 'dark', label: 'Dark' },
      { value: 'system', label: 'System' },
    ],
    signOut: 'Sign out',
    retry: 'Try again',
  },
);
