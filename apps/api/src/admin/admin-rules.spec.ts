import { describe, expect, it } from 'vitest';
import type { AccountState } from '../auth/user-accounts.service.js';
import { judgeAdminAction, type AdminAction } from './admin-rules.js';

const ACTOR = 'actor';

const account = (state: Partial<AccountState> = {}): AccountState => ({
  id: 'target',
  role: 'user',
  disabled: false,
  emailVerified: true,
  ...state,
});

const self = account({ id: ACTOR, role: 'admin' });

describe('judgeAdminAction', () => {
  it.each<[AdminAction, Partial<AccountState>, string]>([
    ['disable', {}, 'apply'],
    ['disable', { emailVerified: false }, 'apply'],
    ['disable', { disabled: true }, 'noop'],
    ['disable', { role: 'admin' }, 'TARGET_IS_ADMIN'],
    ['enable', { disabled: true }, 'apply'],
    ['enable', {}, 'noop'],
    ['sign-out-all', {}, 'apply'],
    ['sign-out-all', { role: 'admin' }, 'apply'],
    ['grant-admin', {}, 'apply'],
    ['grant-admin', { role: 'admin' }, 'noop'],
    ['grant-admin', { emailVerified: false }, 'NOT_VERIFIED'],
    ['grant-admin', { disabled: true }, 'TARGET_DISABLED'],
    ['grant-admin', { disabled: true, emailVerified: false }, 'NOT_VERIFIED'],
    ['revoke-admin', { role: 'admin' }, 'apply'],
    ['revoke-admin', {}, 'noop'],
  ])('%s on %j gives %s', (action, state, verdict) => {
    expect(judgeAdminAction(action, ACTOR, account(state), 2)).toBe(verdict);
  });

  it.each<AdminAction>(['disable', 'revoke-admin', 'sign-out-all'])(
    'refuses %s on oneself',
    (action) => {
      expect(judgeAdminAction(action, ACTOR, self, 2)).toBe('SELF_ACTION');
    },
  );

  it.each<AdminAction>(['grant-admin', 'enable'])(
    'does nothing for %s on oneself',
    (action) => {
      expect(judgeAdminAction(action, ACTOR, self, 2)).toBe('noop');
    },
  );

  it('keeps the last admin', () => {
    expect(
      judgeAdminAction('revoke-admin', null, account({ role: 'admin' }), 1),
    ).toBe('LAST_ADMIN');
  });
});
