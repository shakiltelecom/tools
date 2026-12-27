/**
 * Mr.X Tools — Web Crypto API AES-256-GCM Encryption Module
 *
 * Compatible with Cloudflare Workers, Deno, Bun, and Node.js 20+.
 * Uses globalThis.crypto.subtle exclusively (no Node-only crypto APIs).
 *
 * Security guarantees:
 * - Never hardcodes or falls back to a weak/default encryption key.
 * - Fails closed (throws EncryptionConfigError) when ENCRYPTION_KEY is missing or invalid.
 * - Validates key length strictly: decoded key must be exactly 32 bytes (256 bits).
 *   Supported encodings: 64-character hex string, or standard/URL-safe Base64 encoding 32 bytes.
 * - Generates a fresh CSPRNG 12-byte (96-bit) IV on every encryption call.
 * - Separates ciphertext, IV, and 16-byte GCM authentication tag for safe PostgreSQL storage.
 * - Never logs plaintext secrets, keys, or derived material.
 */

export const AES_ALGORITHM = 'AES-256-GCM' as const;
export const KEY_LENGTH_BYTES = 32; // 256 bits
export const IV_LENGTH_BYTES = 12; // 96 bits (recommended for AES-GCM)
export const AUTH_TAG_LENGTH_BYTES = 16; // 128 bits
export const AUTH_TAG_LENGTH_BITS = 128;
export const CURRENT_KEY_VERSION = 1;

export interface EncryptedSecretRecord {
  ciphertext: string; // Base64-encoded ciphertext (without auth tag)
  iv: string; // Base64-encoded 12-byte random IV
  authTag: string; // Base64-encoded 16-byte GCM authentication tag
  algorithm: typeof AES_ALGORITHM;
  keyVersion: number;
}

export interface EncryptedSecretWithMask extends EncryptedSecretRecord {
  mask: string;
}

export interface WorkerCryptoEnv {
  ENCRYPTION_KEY?: string;
}

export class EncryptionConfigError extends Error {
  public readonly code: 'ENCRYPTION_KEY_MISSING' | 'ENCRYPTION_KEY_INVALID';

  constructor(code: 'ENCRYPTION_KEY_MISSING' | 'ENCRYPTION_KEY_INVALID', message: string) {
    super(message);
    this.name = 'EncryptionConfigError';
    this.code = code;
  }
}

export class EncryptionOperationError extends Error {
  public readonly code: 'INVALID_PAYLOAD' | 'DECRYPTION_FAILED' | 'INVALID_PLAINTEXT';

  constructor(
    code: 'INVALID_PAYLOAD' | 'DECRYPTION_FAILED' | 'INVALID_PLAINTEXT',
    message: string
  ) {
    super(message);
    this.name = 'EncryptionOperationError';
    this.code = code;
  }
}

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder('utf-8', { fatal: true });

function getSubtleCrypto(): SubtleCrypto {
  const webCrypto = globalThis.crypto;
  if (!webCrypto || !webCrypto.subtle || typeof webCrypto.getRandomValues !== 'function') {
    throw new EncryptionConfigError(
      'ENCRYPTION_KEY_INVALID',
      'Web Crypto API is unavailable in this runtime environment.'
    );
  }
  return webCrypto.subtle;
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export function base64ToBytes(input: string): Uint8Array {
  const trimmed = input.trim();
  if (!trimmed) {
    throw new Error('Empty Base64 input.');
  }
  // Support both standard Base64 and URL-safe Base64 without padding
  const normalized = trimmed.replace(/-/g, '+').replace(/_/g, '/');
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(normalized)) {
    throw new Error('Invalid Base64 characters.');
  }
  const paddedLength = Math.ceil(normalized.length / 4) * 4;
  const padded = normalized.padEnd(paddedLength, '=');
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function hexToBytes(hex: string): Uint8Array {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i += 1) {
    bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

/**
 * Decodes and strictly validates ENCRYPTION_KEY into exactly 32 raw bytes.
 * Accepts:
 *   - 64-character hexadecimal string (e.g. `openssl rand -hex 32`)
 *   - Base64 or Base64URL string decoding to exactly 32 bytes (e.g. `openssl rand -base64 32`)
 * Rejects missing, empty, or wrong-length keys securely.
 */
export function parseAndValidateEncryptionKey(rawKey: string | undefined | null): Uint8Array {
  if (typeof rawKey !== 'string' || rawKey.trim().length === 0) {
    throw new EncryptionConfigError(
      'ENCRYPTION_KEY_MISSING',
      'ENCRYPTION_KEY secret is not configured. Refusing to perform encryption operation.'
    );
  }

  const trimmed = rawKey.trim();

  // Case 1: 64-character hex string -> 32 bytes
  if (/^[0-9a-fA-F]+$/.test(trimmed)) {
    if (trimmed.length !== KEY_LENGTH_BYTES * 2) {
      throw new EncryptionConfigError(
        'ENCRYPTION_KEY_INVALID',
        `ENCRYPTION_KEY hex string must be exactly ${KEY_LENGTH_BYTES * 2} characters (256 bits).`
      );
    }
    return hexToBytes(trimmed);
  }

  // Case 2: Base64 / Base64URL string -> must decode to exactly 32 bytes
  let decoded: Uint8Array;
  try {
    decoded = base64ToBytes(trimmed);
  } catch {
    throw new EncryptionConfigError(
      'ENCRYPTION_KEY_INVALID',
      'ENCRYPTION_KEY must be a 64-character hex string or a 32-byte Base64-encoded secret.'
    );
  }

  if (decoded.byteLength !== KEY_LENGTH_BYTES) {
    throw new EncryptionConfigError(
      'ENCRYPTION_KEY_INVALID',
      `ENCRYPTION_KEY must decode to exactly ${KEY_LENGTH_BYTES} bytes (256 bits); got ${decoded.byteLength} bytes.`
    );
  }

  return decoded;
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

async function importAesGcmKey(rawKey: string | undefined | null, usages: KeyUsage[]): Promise<CryptoKey> {
  const keyBytes = parseAndValidateEncryptionKey(rawKey);
  const subtle = getSubtleCrypto();
  try {
    return await subtle.importKey(
      'raw',
      toArrayBuffer(keyBytes),
      { name: 'AES-GCM', length: 256 },
      false, // non-extractable
      usages
    );
  } finally {
    // Best-effort zeroization of temporary key bytes
    keyBytes.fill(0);
  }
}

/**
 * Generates a non-reversible display mask for an API key without exposing its contents.
 */
export function maskSecret(plainText: string): string {
  const trimmed = plainText.trim();
  if (trimmed.length <= 6) {
    return '••••••••';
  }
  return `••••••••${trimmed.slice(-4)}`;
}

/**
 * Safe readiness check that never exposes or logs the key value.
 */
export function getEncryptionKeyStatus(rawKey: string | undefined | null): {
  configured: boolean;
  valid: boolean;
  algorithm: typeof AES_ALGORITHM;
  keyLengthBits: number;
  ivLengthBytes: number;
  authTagLengthBytes: number;
  message: string;
} {
  try {
    parseAndValidateEncryptionKey(rawKey);
    return {
      configured: true,
      valid: true,
      algorithm: AES_ALGORITHM,
      keyLengthBits: 256,
      ivLengthBytes: IV_LENGTH_BYTES,
      authTagLengthBytes: AUTH_TAG_LENGTH_BYTES,
      message: 'ENCRYPTION_KEY is configured and passes 256-bit length validation.',
    };
  } catch (err) {
    const isMissing =
      err instanceof EncryptionConfigError && err.code === 'ENCRYPTION_KEY_MISSING';
    return {
      configured: !isMissing,
      valid: false,
      algorithm: AES_ALGORITHM,
      keyLengthBits: 256,
      ivLengthBytes: IV_LENGTH_BYTES,
      authTagLengthBytes: AUTH_TAG_LENGTH_BYTES,
      message: isMissing
        ? 'ENCRYPTION_KEY is not set in server environment secrets.'
        : 'ENCRYPTION_KEY is invalid (must be 64 hex chars or 32-byte Base64).',
    };
  }
}

/**
 * Encrypts a UTF-8 plaintext secret using AES-256-GCM via Web Crypto API.
 * Returns separate Base64-encoded ciphertext, 12-byte IV, and 16-byte authentication tag.
 */
export async function encryptAesGcm(
  plainText: string,
  rawKey: string | undefined | null,
  additionalData?: string
): Promise<EncryptedSecretWithMask> {
  if (typeof plainText !== 'string' || plainText.length === 0) {
    throw new EncryptionOperationError(
      'INVALID_PLAINTEXT',
      'Secret value to encrypt must be a non-empty string.'
    );
  }

  const cryptoKey = await importAesGcmKey(rawKey, ['encrypt']);
  const subtle = getSubtleCrypto();

  // Unique cryptographically secure random 12-byte IV for every single operation
  const iv = new Uint8Array(IV_LENGTH_BYTES);
  globalThis.crypto.getRandomValues(iv);

  const plainBytes = textEncoder.encode(plainText);
  const params: AesGcmParams = {
    name: 'AES-GCM',
    iv: toArrayBuffer(iv),
    tagLength: AUTH_TAG_LENGTH_BITS,
  };
  if (additionalData !== undefined) {
    params.additionalData = toArrayBuffer(textEncoder.encode(additionalData));
  }

  // Web Crypto appends the 16-byte GCM authentication tag at the end of the buffer
  const combined = new Uint8Array(await subtle.encrypt(params, cryptoKey, toArrayBuffer(plainBytes)));
  const splitIndex = combined.byteLength - AUTH_TAG_LENGTH_BYTES;
  const ciphertext = combined.slice(0, splitIndex);
  const authTag = combined.slice(splitIndex);

  return {
    ciphertext: bytesToBase64(ciphertext),
    iv: bytesToBase64(iv),
    authTag: bytesToBase64(authTag),
    algorithm: AES_ALGORITHM,
    keyVersion: CURRENT_KEY_VERSION,
    mask: maskSecret(plainText),
  };
}

/**
 * Decrypts a stored AES-256-GCM secret record (separate ciphertext, IV, authTag).
 * Fails securely on any invalid length, wrong key, or tampered bytes/tag.
 */
export async function decryptAesGcm(
  record: EncryptedSecretRecord,
  rawKey: string | undefined | null,
  additionalData?: string
): Promise<string> {
  if (
    !record ||
    typeof record.ciphertext !== 'string' ||
    typeof record.iv !== 'string' ||
    typeof record.authTag !== 'string'
  ) {
    throw new EncryptionOperationError('INVALID_PAYLOAD', 'Encrypted secret record is incomplete.');
  }

  let ivBytes: Uint8Array;
  let tagBytes: Uint8Array;
  let cipherBytes: Uint8Array;

  try {
    ivBytes = base64ToBytes(record.iv);
    tagBytes = base64ToBytes(record.authTag);
    cipherBytes = base64ToBytes(record.ciphertext);
  } catch {
    throw new EncryptionOperationError('INVALID_PAYLOAD', 'Encrypted secret encoding is invalid.');
  }

  if (ivBytes.byteLength !== IV_LENGTH_BYTES) {
    throw new EncryptionOperationError(
      'INVALID_PAYLOAD',
      `Invalid IV length: expected ${IV_LENGTH_BYTES} bytes.`
    );
  }
  if (tagBytes.byteLength !== AUTH_TAG_LENGTH_BYTES) {
    throw new EncryptionOperationError(
      'INVALID_PAYLOAD',
      `Invalid authentication tag length: expected ${AUTH_TAG_LENGTH_BYTES} bytes.`
    );
  }
  if (cipherBytes.byteLength === 0) {
    throw new EncryptionOperationError('INVALID_PAYLOAD', 'Ciphertext cannot be empty.');
  }

  const cryptoKey = await importAesGcmKey(rawKey, ['decrypt']);
  const subtle = getSubtleCrypto();

  // Reassemble ciphertext || authTag for Web Crypto AES-GCM decrypt
  const combined = new Uint8Array(cipherBytes.byteLength + tagBytes.byteLength);
  combined.set(cipherBytes, 0);
  combined.set(tagBytes, cipherBytes.byteLength);

  const params: AesGcmParams = {
    name: 'AES-GCM',
    iv: toArrayBuffer(ivBytes),
    tagLength: AUTH_TAG_LENGTH_BITS,
  };
  if (additionalData !== undefined) {
    params.additionalData = toArrayBuffer(textEncoder.encode(additionalData));
  }

  try {
    const plainBuffer = await subtle.decrypt(params, cryptoKey, toArrayBuffer(combined));
    return textDecoder.decode(plainBuffer);
  } catch {
    // Deliberately generic error to avoid leaking cryptographic oracle details
    throw new EncryptionOperationError(
      'DECRYPTION_FAILED',
      'Unable to decrypt secret. Verify ENCRYPTION_KEY and data integrity.'
    );
  }
}

/**
 * Cloudflare Worker environment secret helpers:
 * Pass `env` (Worker bindings) directly inside authorized backend handlers.
 */
export async function encryptSecretWithEnv(
  plainText: string,
  env: WorkerCryptoEnv,
  additionalData?: string
): Promise<EncryptedSecretWithMask> {
  return encryptAesGcm(plainText, env.ENCRYPTION_KEY, additionalData);
}

export async function decryptSecretWithEnv(
  record: EncryptedSecretRecord,
  env: WorkerCryptoEnv,
  additionalData?: string
): Promise<string> {
  return decryptAesGcm(record, env.ENCRYPTION_KEY, additionalData);
}

/**
 * Node.js runtime helper reading strictly from process.env.ENCRYPTION_KEY.
 * Fails closed if missing or invalid.
 */
export function readRuntimeEncryptionKey(): string | undefined {
  return typeof process !== 'undefined' && process.env ? process.env.ENCRYPTION_KEY : undefined;
}
