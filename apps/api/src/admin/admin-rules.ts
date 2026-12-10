import type { AccountState } from '../auth/user-accounts.service.js';

export type AdminAction =
  'disable' | 'enable' | 'sign-out-all' | 'grant-admin' | 'revoke-admin';

export type AdminRuleCode =
  | 'SELF_ACTION'
  | 'TARGET_IS_ADMIN'
  | 'NOT_VERIFIED'
  | 'TARGET_DISABLED'
  | 'LAST_ADMIN';

/** `noop` changes nothing and is not an error. */
export type AdminVerdict = 'apply' | 'noop' | AdminRuleCode;

/**
 * The rules of the admin actions (docs/specs/admin-portal.md). `actorId` is
 * null for the command line, and `admins` counts the enabled admins.
 */
export function judgeAdminAction(
  action: AdminAction,
  actorId: string | null,
  target: AccountState,
  admins: number,
): AdminVerdict {
  const self = target.id === actorId;
  switch (action) {
    case 'disable':
      if (self) return 'SELF_ACTION';
      if (target.role === 'admin') return 'TARGET_IS_ADMIN';
      return target.disabled ? 'noop' : 'apply';
    case 'enable':
      return target.disabled ? 'apply' : 'noop';
    case 'sign-out-all':
      return self ? 'SELF_ACTION' : 'apply';
    case 'grant-admin':
      if (target.role === 'admin') return 'noop';
      if (!target.emailVerified) return 'NOT_VERIFIED';
      return target.disabled ? 'TARGET_DISABLED' : 'apply';
    case 'revoke-admin':
      if (self) return 'SELF_ACTION';
      if (target.role !== 'admin') return 'noop';
      // Unreachable over HTTP, where the actor is an admin who stays one.
      return !target.disabled && admins <= 1 ? 'LAST_ADMIN' : 'apply';
  }
}
