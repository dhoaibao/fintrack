import type { AdminUser } from '@fintrack/shared';
import {
  Ban,
  LogOut,
  RotateCcw,
  ShieldCheck,
  ShieldOff,
  type LucideIcon,
} from 'lucide-react';
import { RULE_MESSAGES, type UserAction } from '../lib/api.js';

/** The words of each action (docs/specs/admin-portal.md). */
export const ACTIONS: Record<
  UserAction,
  {
    label: string;
    icon: LucideIcon;
    title: string;
    text: string;
    done: string;
  }
> = {
  disable: {
    label: 'Vô hiệu hóa',
    icon: Ban,
    title: 'Vô hiệu hóa tài khoản này?',
    text: 'Người dùng sẽ bị đăng xuất khỏi mọi thiết bị và không thể đăng nhập cho đến khi được kích hoạt lại. Dữ liệu của họ được giữ nguyên.',
    done: 'Đã vô hiệu hóa tài khoản.',
  },
  enable: {
    label: 'Kích hoạt lại',
    icon: RotateCcw,
    title: 'Kích hoạt lại tài khoản này?',
    text: 'Người dùng có thể đăng nhập lại.',
    done: 'Đã kích hoạt lại tài khoản.',
  },
  'sign-out-all': {
    label: 'Đăng xuất mọi thiết bị',
    icon: LogOut,
    title: 'Đăng xuất mọi thiết bị?',
    text: 'Người dùng sẽ phải đăng nhập lại trên mọi thiết bị.',
    done: 'Đã đăng xuất mọi thiết bị.',
  },
  'grant-admin': {
    label: 'Cấp quyền quản trị',
    icon: ShieldCheck,
    title: 'Cấp quyền quản trị?',
    text: 'Người này sẽ xem được danh sách người dùng, có thể vô hiệu hóa tài khoản và cấp hoặc thu hồi quyền quản trị.',
    done: 'Đã cấp quyền quản trị.',
  },
  'revoke-admin': {
    label: 'Thu hồi quyền quản trị',
    icon: ShieldOff,
    title: 'Thu hồi quyền quản trị?',
    text: 'Người này sẽ không vào được trang quản trị nữa.',
    done: 'Đã thu hồi quyền quản trị.',
  },
};

/** The three actions that the card of an account offers. */
export function actionsFor(user: AdminUser): UserAction[] {
  return [
    user.disabled ? 'enable' : 'disable',
    'sign-out-all',
    user.role === 'admin' ? 'revoke-admin' : 'grant-admin',
  ];
}

/**
 * Why the rules refuse an action, or null. It only turns a button off early:
 * the server decides, and its refusal is shown too.
 */
export function refusalOf(
  action: UserAction,
  user: AdminUser,
  ownId: string,
): string | null {
  if (user.id === ownId) return RULE_MESSAGES.SELF_ACTION;
  if (action === 'disable' && user.role === 'admin') {
    return RULE_MESSAGES.TARGET_IS_ADMIN;
  }
  if (action === 'grant-admin' && (!user.emailVerified || user.disabled)) {
    return RULE_MESSAGES.NOT_VERIFIED;
  }
  return null;
}
