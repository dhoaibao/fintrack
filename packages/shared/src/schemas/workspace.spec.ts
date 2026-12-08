import { describe, expect, it } from 'vitest';
import {
  createWorkspaceInputSchema,
  MAX_OWNED_WORKSPACES,
  workspaceSummarySchema,
} from './workspace.js';

describe('createWorkspaceInputSchema', () => {
  it('trims the name and keeps it in NFC', () => {
    expect(
      createWorkspaceInputSchema.parse({
        name: `  ${'Gia đình'.normalize('NFD')} `,
      }),
    ).toEqual({ name: 'Gia đình'.normalize('NFC') });
  });

  it.each(['', '   '])('refuses the empty name %j', (name) => {
    expect(createWorkspaceInputSchema.safeParse({ name }).success).toBe(false);
  });

  it('accepts names of 1 and 100 characters and refuses 101', () => {
    expect(createWorkspaceInputSchema.safeParse({ name: 'A' }).success).toBe(
      true,
    );
    expect(
      createWorkspaceInputSchema.safeParse({ name: 'a'.repeat(100) }).success,
    ).toBe(true);
    expect(
      createWorkspaceInputSchema.safeParse({ name: 'a'.repeat(101) }).success,
    ).toBe(false);
  });

  it('refuses a missing name and an unknown field', () => {
    expect(createWorkspaceInputSchema.safeParse({}).success).toBe(false);
    expect(
      createWorkspaceInputSchema.safeParse({ name: 'Nhà', currency: 'USD' })
        .success,
    ).toBe(false);
  });
});

describe('workspaceSummarySchema', () => {
  it('reads a summary with the personal marker', () => {
    const summary = {
      id: '00000000-0000-4000-8000-000000000001',
      name: 'Cá nhân',
      currency: 'VND',
      timezone: 'Asia/Ho_Chi_Minh',
      monthStartDay: 1,
      role: 'owner',
      personal: true,
    };
    expect(workspaceSummarySchema.parse(summary)).toEqual(summary);
  });

  it('caps owned workspaces at five', () => {
    expect(MAX_OWNED_WORKSPACES).toBe(5);
  });
});
