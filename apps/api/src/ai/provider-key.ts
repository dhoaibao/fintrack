import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

/** Which master key encrypted a stored key. Rotating keys is not built. */
export const KEY_VERSION = 1;

const ALGORITHM = 'aes-256-gcm';
const IV_BYTES = 12;
const TAG_BYTES = 16;

/** The profile that a stored key belongs to. */
export interface KeyBinding {
  /** `key_version` of the row. */
  keyVersion: number;
  workspaceId: string;
  providerId: string;
  protocol: string;
  /** In the form that is stored. */
  baseUrl: string;
}

/**
 * What a stored key is bound to without holding it. So a stored key that is
 * moved to another profile, or whose protocol or address is changed in the
 * database, cannot be read, and cannot be sent to another server.
 */
function additionalData(binding: KeyBinding): Buffer {
  return Buffer.from(
    JSON.stringify([
      'fintrack:ai-provider-key',
      binding.keyVersion,
      // Ids come back from the database in lowercase.
      binding.workspaceId.toLowerCase(),
      binding.providerId.toLowerCase(),
      binding.protocol,
      binding.baseUrl,
    ]),
  );
}

/**
 * Base64 of a random IV, the authentication tag, and the encrypted key. Its
 * row must keep `KEY_VERSION` as its `key_version`.
 */
export function encryptProviderKey(
  masterKey: Buffer,
  apiKey: string,
  binding: Omit<KeyBinding, 'keyVersion'>,
): string {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(ALGORITHM, masterKey, iv, {
    authTagLength: TAG_BYTES,
  });
  cipher.setAAD(additionalData({ ...binding, keyVersion: KEY_VERSION }));
  const encrypted = Buffer.concat([cipher.update(apiKey), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString('base64');
}

/**
 * Null when the key cannot be read: another master key or version of it,
 * another profile, or changed data.
 */
export function decryptProviderKey(
  masterKey: Buffer,
  stored: string,
  binding: KeyBinding,
): string | null {
  // There is one master key, and so one version that it can read.
  if (binding.keyVersion !== KEY_VERSION) return null;
  const data = Buffer.from(stored, 'base64');
  if (data.length <= IV_BYTES + TAG_BYTES) return null;
  try {
    const decipher = createDecipheriv(
      ALGORITHM,
      masterKey,
      data.subarray(0, IV_BYTES),
      // A shorter tag would be easier to forge.
      { authTagLength: TAG_BYTES },
    );
    decipher.setAAD(additionalData(binding));
    decipher.setAuthTag(data.subarray(IV_BYTES, IV_BYTES + TAG_BYTES));
    return Buffer.concat([
      decipher.update(data.subarray(IV_BYTES + TAG_BYTES)),
      decipher.final(),
    ]).toString();
  } catch {
    return null;
  }
}
