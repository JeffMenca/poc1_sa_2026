/**
 * Opaque credentials: session ids, refresh tokens and password-reset tokens.
 *
 * What reaches the client is never stored as-is — only its hash. A database
 * dump therefore yields no usable credential. Plain SHA-256 is enough here
 * (unlike passwords) because the secret already has 256 bits of entropy.
 */
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { config } from '../config.ts';

export function generateOpaqueToken(): string {
  return randomBytes(32).toString('base64url');
}

/** HMAC rather than a bare hash: the pepper lives outside the database. */
export function hashToken(token: string): string {
  return createHmac('sha256', config.sessionPepper).update(token).digest('base64url');
}

export function sha256(value: string): string {
  return createHash('sha256').update(value).digest('base64url');
}

export function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

/** Short readable id for the UI, derived without exposing the secret. */
export function fingerprint(value: string): string {
  return sha256(value).slice(0, 8);
}
