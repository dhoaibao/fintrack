import { describe, expect, it } from 'vitest';
import {
  decryptProviderKey,
  encryptProviderKey,
  type KeyBinding,
} from './provider-key.js';

const masterKey = Buffer.alloc(32, 7);
const apiKey = 'sk-test-1234567890abcdef';
const binding: KeyBinding = {
  keyVersion: 1,
  workspaceId: 'abcdef00-0000-4000-8000-000000000001',
  providerId: 'abcdef00-0000-4000-8000-000000000002',
  protocol: 'openai',
  baseUrl: 'https://api.openai.com/v1',
};

describe('provider key encryption', () => {
  const stored = encryptProviderKey(masterKey, apiKey, binding);

  it('gives the key back, also for ids written in capitals', () => {
    expect(decryptProviderKey(masterKey, stored, binding)).toBe(apiKey);
    expect(
      decryptProviderKey(masterKey, stored, {
        ...binding,
        workspaceId: binding.workspaceId.toUpperCase(),
        providerId: binding.providerId.toUpperCase(),
      }),
    ).toBe(apiKey);
  });

  it('holds no part of the key, and never encrypts it the same way', () => {
    const bytes = Buffer.from(stored, 'base64');
    expect(stored).not.toContain(apiKey);
    expect(bytes.includes(apiKey.slice(-4))).toBe(false);
    // 12 bytes of IV, 16 of tag, and one for each character.
    expect(bytes).toHaveLength(28 + apiKey.length);
    const again = encryptProviderKey(masterKey, apiKey, binding);
    expect(again).not.toBe(stored);
    expect(Buffer.from(again, 'base64').subarray(0, 12)).not.toEqual(
      bytes.subarray(0, 12),
    );
  });

  it.each<[string, Partial<KeyBinding>]>([
    ['workspace', { workspaceId: 'abcdef00-0000-4000-8000-000000000009' }],
    ['profile', { providerId: 'abcdef00-0000-4000-8000-000000000009' }],
    ['protocol', { protocol: 'anthropic' }],
    ['address', { baseUrl: 'https://evil.example/v1' }],
  ])('gives nothing for another %s', (_case, change) => {
    expect(
      decryptProviderKey(masterKey, stored, { ...binding, ...change }),
    ).toBeNull();
  });

  it('gives nothing for a row of another key version', () => {
    expect(
      decryptProviderKey(masterKey, stored, { ...binding, keyVersion: 2 }),
    ).toBeNull();
  });

  it('gives nothing with another master key', () => {
    expect(decryptProviderKey(Buffer.alloc(32, 8), stored, binding)).toBeNull();
  });

  it.each([0, 12, 28, 28 + apiKey.length - 1])(
    'gives nothing when byte %i is changed',
    (position) => {
      const bytes = Buffer.from(stored, 'base64');
      bytes[position]! ^= 1;
      expect(
        decryptProviderKey(masterKey, bytes.toString('base64'), binding),
      ).toBeNull();
    },
  );

  it.each([0, 11, 20, 28, 28 + apiKey.length - 1])(
    'gives nothing when cut to %i bytes',
    (length) => {
      const cut = Buffer.from(stored, 'base64').subarray(0, length);
      expect(
        decryptProviderKey(masterKey, cut.toString('base64'), binding),
      ).toBeNull();
    },
  );
});
