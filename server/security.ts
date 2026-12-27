import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';

import {
  decryptAesGcm,
  encryptAesGcm,
  getEncryptionKeyStatus,
  readRuntimeEncryptionKey,
  EncryptionConfigError,
  EncryptionOperationError,
  type EncryptedSecretRecord,
  type EncryptedSecretWithMask,
} from './crypto.ts';

export {
  EncryptionConfigError,
  EncryptionOperationError,
  type EncryptedSecretRecord,
  type EncryptedSecretWithMask,
};

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, expectedHex] = storedHash.split(':');
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

/**
 * Encrypts sensitive provider credentials using Web Crypto API AES-256-GCM.
 * Fails securely if ENCRYPTION_KEY is missing or not a valid 256-bit key.
 */
export async function encryptSecret(
  plainText: string,
  additionalData?: string
): Promise<EncryptedSecretWithMask> {
  return encryptAesGcm(plainText, readRuntimeEncryptionKey(), additionalData);
}

/**
 * Decrypts stored AES-256-GCM secret strictly inside authorized backend operations.
 * Never logs plaintext secrets or encryption keys.
 */
export async function decryptSecret(
  record: EncryptedSecretRecord,
  additionalData?: string
): Promise<string> {
  return decryptAesGcm(record, readRuntimeEncryptionKey(), additionalData);
}

export function checkRuntimeEncryptionStatus() {
  return getEncryptionKeyStatus(readRuntimeEncryptionKey());
}

export function generateSessionToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

export function securityHeaders(_req: Request, res: Response, next: NextFunction): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('X-XSS-Protection', '0');
  next();
}

export function isBlockedHost(hostname: string): boolean {
  const h = hostname.toLowerCase().trim();
  if (!h) return true;
  if (
    h === 'localhost' ||
    h === '127.0.0.1' ||
    h === '0.0.0.0' ||
    h === '::1' ||
    h === '[::1]' ||
    h.endsWith('.local') ||
    h.endsWith('.internal')
  ) {
    return true;
  }
  const ipv4Match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(h);
  if (ipv4Match) {
    const [, aStr, bStr] = ipv4Match;
    const a = Number(aStr);
    const b = Number(bStr);
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
  }
  return false;
}

export function validateSafeExternalUrl(rawUrl: string): URL | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    if (isBlockedHost(parsed.hostname)) return null;
    return parsed;
  } catch {
    return null;
  }
}

interface RateBucket {
  count: number;
  resetAt: number;
}

export function createRateLimiter(maxRequests: number, windowMs: number) {
  const buckets = new Map<string, RateBucket>();
  return (req: Request, res: Response, next: NextFunction): void => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const key = `${ip}:${req.baseUrl}${req.path}`;
    const now = Date.now();
    const existing = buckets.get(key);
    if (!existing || existing.resetAt <= now) {
      buckets.set(key, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }
    if (existing.count >= maxRequests) {
      const retrySec = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retrySec));
      res.status(429).json({
        error: 'Rate limit exceeded. Please wait before retrying.',
        retryAfterSeconds: retrySec,
      });
      return;
    }
    existing.count++;
    next();
  };
}
