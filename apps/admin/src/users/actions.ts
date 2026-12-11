import type { AdminUser, Language } from '@fintrack/shared';
import {
  Ban,
  LogOut,
  RotateCcw,
  ShieldCheck,
  ShieldOff,
  type LucideIcon,
} from 'lucide-react';
import { API_ERROR_COPY, type UserAction } from '../lib/api.js';

/** The words of each action are in `ACTION_COPY`. */
export const ACTION_ICONS: Record<UserAction, LucideIcon> = {
  disable: Ban,
  enable: RotateCcw,
  'sign-out-all': LogOut,
  'grant-admin': ShieldCheck,
  'revoke-admin': ShieldOff,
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
  language: Language = 'vi',
): string | null {
  const { rules } = API_ERROR_COPY[language];
  if (user.id === ownId) return rules.SELF_ACTION;
  if (action === 'disable' && user.role === 'admin') {
    return rules.TARGET_IS_ADMIN;
  }
  if (action === 'grant-admin' && (!user.emailVerified || user.disabled)) {
    return rules.NOT_VERIFIED;
  }
  return null;
}
