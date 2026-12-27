import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AES_ALGORITHM,
  AUTH_TAG_LENGTH_BYTES,
  EncryptionConfigError,
  EncryptionOperationError,
  IV_LENGTH_BYTES,
  KEY_LENGTH_BYTES,
  base64ToBytes,
  bytesToBase64,
  decryptAesGcm,
  decryptSecretWithEnv,
  encryptAesGcm,
  encryptSecretWithEnv,
  getEncryptionKeyStatus,
  maskSecret,
  parseAndValidateEncryptionKey,
} from './crypto';

function generateHexKey(): string {
  const bytes = new Uint8Array(KEY_LENGTH_BYTES);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function generateBase64Key(): string {
  const bytes = new Uint8Array(KEY_LENGTH_BYTES);
  globalThis.crypto.getRandomValues(bytes);
  return bytesToBase64(bytes);
}

test('validates 64-character hex and 32-byte Base64/Base64URL keys', () => {
  const hexKey = generateHexKey();
  const decodedHex = parseAndValidateEncryptionKey(hexKey);
  assert.equal(decodedHex.byteLength, 32);

  const b64Key = generateBase64Key();
  const decodedB64 = parseAndValidateEncryptionKey(b64Key);
  assert.equal(decodedB64.byteLength, 32);

  const b64UrlKey = b64Key.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const decodedB64Url = parseAndValidateEncryptionKey(b64UrlKey);
  assert.equal(decodedB64Url.byteLength, 32);
});

test('fails securely when ENCRYPTION_KEY is missing or empty', async () => {
  for (const bad of [undefined, null, '', '   ']) {
    assert.throws(
      () => parseAndValidateEncryptionKey(bad),
      (err: unknown) => err instanceof EncryptionConfigError && err.code === 'ENCRYPTION_KEY_MISSING'
    );
    await assert.rejects(
      () => encryptAesGcm('secret-api-key', bad),
      (err: unknown) => err instanceof EncryptionConfigError && err.code === 'ENCRYPTION_KEY_MISSING'
    );
  }
  const status = getEncryptionKeyStatus(undefined);
  assert.equal(status.configured, false);
  assert.equal(status.valid, false);
});

test('fails securely when ENCRYPTION_KEY has invalid length or encoding', async () => {
  const shortHex = 'aabbccdd'.repeat(4); // 16 bytes
  const longHex = generateHexKey() + 'ff'; // 33 bytes (odd)
  const shortB64 = bytesToBase64(new Uint8Array(16));
  const invalidChars = 'not-a-valid-key-!!!@@@###$$$%%%';

  for (const bad of [shortHex, longHex, shortB64, invalidChars, 'short-passphrase']) {
    assert.throws(
      () => parseAndValidateEncryptionKey(bad),
      (err: unknown) => err instanceof EncryptionConfigError && err.code === 'ENCRYPTION_KEY_INVALID'
    );
    await assert.rejects(
      () => encryptAesGcm('secret-api-key', bad),
      (err: unknown) => err instanceof EncryptionConfigError && err.code === 'ENCRYPTION_KEY_INVALID'
    );
  }
  const status = getEncryptionKeyStatus(shortHex);
  assert.equal(status.configured, true);
  assert.equal(status.valid, false);
});

test('encrypts with AES-256-GCM, 12-byte unique IV, separate 16-byte tag, and round-trips UTF-8', async () => {
  const key = generateBase64Key();
  const plaintext = 'provider_live_987654321_Unicode_🔐_বাংলা';

  const first = await encryptAesGcm(plaintext, key);
  const second = await encryptAesGcm(plaintext, key);

  assert.equal(first.algorithm, AES_ALGORITHM);
  assert.equal(base64ToBytes(first.iv).byteLength, IV_LENGTH_BYTES);
  assert.equal(base64ToBytes(first.authTag).byteLength, AUTH_TAG_LENGTH_BYTES);
  assert.notEqual(first.iv, second.iv, 'Each encryption must generate a unique random IV');
  assert.notEqual(first.ciphertext, second.ciphertext, 'Distinct IVs must produce distinct ciphertexts');
  assert.equal(first.ciphertext.includes('provider_live'), false);

  const decryptedFirst = await decryptAesGcm(first, key);
  const decryptedSecond = await decryptAesGcm(second, key);
  assert.equal(decryptedFirst, plaintext);
  assert.equal(decryptedSecond, plaintext);
});

test('supports Cloudflare Worker env binding and AAD context binding', async () => {
  const env = { ENCRYPTION_KEY: generateHexKey() };
  const encrypted = await encryptSecretWithEnv('tok_sample_123456', env, 'provider:prov-1');
  const decrypted = await decryptSecretWithEnv(encrypted, env, 'provider:prov-1');
  assert.equal(decrypted, 'tok_sample_123456');

  // Wrong AAD must fail authentication
  await assert.rejects(
    () => decryptSecretWithEnv(encrypted, env, 'provider:prov-other'),
    (err: unknown) => err instanceof EncryptionOperationError && err.code === 'DECRYPTION_FAILED'
  );
});

test('rejects tampered ciphertext, tampered IV, tampered auth tag, and wrong key', async () => {
  const key = generateHexKey();
  const wrongKey = generateHexKey();
  const encrypted = await encryptAesGcm('sensitive-token-value-1234', key);

  // Tamper ciphertext
  const badCipherBytes = base64ToBytes(encrypted.ciphertext);
  badCipherBytes[0] ^= 0xff;
  await assert.rejects(
    () => decryptAesGcm({ ...encrypted, ciphertext: bytesToBase64(badCipherBytes) }, key),
    (err: unknown) => err instanceof EncryptionOperationError && err.code === 'DECRYPTION_FAILED'
  );

  // Tamper IV
  const badIvBytes = base64ToBytes(encrypted.iv);
  badIvBytes[0] ^= 0x01;
  await assert.rejects(
    () => decryptAesGcm({ ...encrypted, iv: bytesToBase64(badIvBytes) }, key),
    (err: unknown) => err instanceof EncryptionOperationError && err.code === 'DECRYPTION_FAILED'
  );

  // Tamper auth tag
  const badTagBytes = base64ToBytes(encrypted.authTag);
  badTagBytes[badTagBytes.length - 1] ^= 0x80;
  await assert.rejects(
    () => decryptAesGcm({ ...encrypted, authTag: bytesToBase64(badTagBytes) }, key),
    (err: unknown) => err instanceof EncryptionOperationError && err.code === 'DECRYPTION_FAILED'
  );

  // Wrong key
  await assert.rejects(
    () => decryptAesGcm(encrypted, wrongKey),
    (err: unknown) => err instanceof EncryptionOperationError && err.code === 'DECRYPTION_FAILED'
  );
});

test('rejects invalid IV/tag lengths and empty plaintext', async () => {
  const key = generateHexKey();
  await assert.rejects(
    () => encryptAesGcm('', key),
    (err: unknown) => err instanceof EncryptionOperationError && err.code === 'INVALID_PLAINTEXT'
  );

  const encrypted = await encryptAesGcm('valid-secret', key);
  await assert.rejects(
    () => decryptAesGcm({ ...encrypted, iv: bytesToBase64(new Uint8Array(8)) }, key),
    (err: unknown) => err instanceof EncryptionOperationError && err.code === 'INVALID_PAYLOAD'
  );
  await assert.rejects(
    () => decryptAesGcm({ ...encrypted, authTag: bytesToBase64(new Uint8Array(12)) }, key),
    (err: unknown) => err instanceof EncryptionOperationError && err.code === 'INVALID_PAYLOAD'
  );
});

test('masks secrets safely without leaking prefix or full value', () => {
  assert.equal(maskSecret('abc'), '••••••••');
  assert.equal(maskSecret('123456'), '••••••••');
  assert.equal(maskSecret('sk_test_example_9988'), '••••••••9988');
  assert.equal(maskSecret('sk_test_example_9988').includes('sk_test'), false);
});
