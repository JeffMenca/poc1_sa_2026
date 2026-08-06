/**
 * Password hashing with scrypt (RFC 7914): a memory-hard KDF, and part of the
 * Node core, so the POC needs no native dependencies. Production should prefer
 * argon2id (OWASP Password Storage Cheat Sheet).
 */
import {
  randomBytes,
  scrypt as scryptCallback,
  timingSafeEqual,
  type ScryptOptions,
} from 'node:crypto';

function scrypt(
  password: string,
  salt: Buffer,
  keylen: number,
  options: ScryptOptions,
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scryptCallback(password, salt, keylen, options, (error, derivedKey) => {
      if (error) reject(error);
      else resolve(derivedKey);
    });
  });
}

const KEYLEN = 64;
// N=2^15, r=8, p=1 -> roughly 32 MB of memory per verification.
const PARAMS = { N: 32_768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

/** Stored as `scrypt$N$r$p$salt$hash`; the parameters travel with the hash so they can be raised later. */
export async function hashPassword(plain: string): Promise<string> {
  const salt = randomBytes(16);
  const derived = await scrypt(plain.normalize('NFKC'), salt, KEYLEN, PARAMS);
  return [
    'scrypt',
    PARAMS.N,
    PARAMS.r,
    PARAMS.p,
    salt.toString('base64url'),
    derived.toString('base64url'),
  ].join('$');
}

export async function verifyPassword(plain: string, stored: string): Promise<boolean> {
  const parts = stored.split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false;

  const [, n, r, p, saltB64, hashB64] = parts;
  const salt = Buffer.from(saltB64, 'base64url');
  const expected = Buffer.from(hashB64, 'base64url');

  const derived = await scrypt(plain.normalize('NFKC'), salt, expected.length, {
    N: Number(n),
    r: Number(r),
    p: Number(p),
    maxmem: 64 * 1024 * 1024,
  });

  if (derived.length !== expected.length) return false;
  return timingSafeEqual(derived, expected);
}

const DUMMY_HASH_PROMISE = hashPassword('contrasena-inexistente-de-relleno');

/**
 * Burns the same CPU as a real verification when the email does not exist,
 * so response time cannot be used to enumerate registered accounts.
 */
export async function fakeVerifyToEqualizeTiming(plain: string): Promise<void> {
  await verifyPassword(plain, await DUMMY_HASH_PROMISE);
}

/** Production would also check the password against known-breach lists. */
export function validatePasswordPolicy(plain: string): string | null {
  if (plain.length < 10) return 'La contrasena debe tener al menos 10 caracteres.';
  if (plain.length > 200) return 'La contrasena es demasiado larga.';
  if (!/[a-z]/.test(plain) || !/[A-Z]/.test(plain) || !/[0-9]/.test(plain)) {
    return 'Debe incluir mayusculas, minusculas y numeros.';
  }
  return null;
}
