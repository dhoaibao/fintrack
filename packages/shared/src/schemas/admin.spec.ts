import { describe, expect, it } from 'vitest';
import {
  adminDisableUserInputSchema,
  adminUserListQuerySchema,
  adminUserSchema,
} from './admin.js';

const ID = '3f0f4a2e-6f5b-4a57-9d1c-1c9a7a0f2b11';

describe('admin schemas', () => {
  it('counts an empty query parameter as absent', () => {
    const absent = { query: undefined, filter: 'all', cursor: undefined };

    expect(adminUserListQuerySchema.parse({})).toEqual(absent);
    expect(
      adminUserListQuerySchema.parse({ query: '  ', filter: '', cursor: '' }),
    ).toEqual(absent);
    expect(
      adminUserListQuerySchema.parse({
        query: ' an ',
        filter: 'disabled',
        cursor: ID,
      }),
    ).toEqual({ query: 'an', filter: 'disabled', cursor: ID });
  });

  it.each([
    { filter: 'everyone' },
    { cursor: 'not-an-id' },
    { query: 'a'.repeat(101) },
    { query: ['a', 'b'] },
  ])('refuses the query %j', (input) => {
    expect(adminUserListQuerySchema.safeParse(input).success).toBe(false);
  });

  it('trims the reason, keeps at most 200 characters, and takes blank as none', () => {
    const reason = (value: unknown) =>
      adminDisableUserInputSchema.parse({ reason: value }).reason;

    expect(reason('  spam ')).toBe('spam');
    expect(reason('   ')).toBeNull();
    expect(reason(null)).toBeNull();
    expect(adminDisableUserInputSchema.parse({}).reason).toBeNull();
    expect(reason('a'.repeat(200))).toHaveLength(200);
    expect(
      adminDisableUserInputSchema.safeParse({ reason: 'a'.repeat(201) })
        .success,
    ).toBe(false);
  });

  it('drops every key that a user item does not name', () => {
    const user = {
      id: ID,
      name: 'An',
      email: 'an@example.test',
      emailVerified: true,
      signInMethods: ['password'],
      createdAt: '2026-12-10T00:00:00.000Z',
      lastActiveAt: null,
      workspaceCount: 1,
      role: 'user',
      disabled: false,
      disableReason: null,
    };

    expect(
      adminUserSchema.parse({ ...user, password: 'x', walletName: 'Ví' }),
    ).toEqual(user);
  });
});
