import { describe, expect, it } from 'vitest';
import {
  fingerprint,
  generateOpaqueToken,
  hashToken,
  safeEqual,
  sha256,
} from './tokens.ts';

describe('generateOpaqueToken', () => {
  it('generates url-safe, non-empty tokens', () => {
    const token = generateOpaqueToken();
    expect(token.length).toBeGreaterThan(0);
    expect(token).toMatch(/^[A-Za-z0-9_-]+$/);
  });

  it('never repeats across calls', () => {
    const tokens = new Set(Array.from({ length: 50 }, () => generateOpaqueToken()));
    expect(tokens.size).toBe(50);
  });
});

describe('hashToken', () => {
  it('is deterministic for the same input', () => {
    const token = generateOpaqueToken();
    expect(hashToken(token)).toBe(hashToken(token));
  });

  it('differs from a plain sha256 (the pepper matters)', () => {
    const token = generateOpaqueToken();
    expect(hashToken(token)).not.toBe(sha256(token));
  });

  it('produces different hashes for different tokens', () => {
    expect(hashToken('token-a')).not.toBe(hashToken('token-b'));
  });
});

describe('sha256', () => {
  it('is deterministic and base64url-encoded', () => {
    expect(sha256('hola')).toBe(sha256('hola'));
    expect(sha256('hola')).toMatch(/^[A-Za-z0-9_-]+$/);
  });
});

describe('safeEqual', () => {
  it('returns true for identical strings', () => {
    expect(safeEqual('abc123', 'abc123')).toBe(true);
  });

  it('returns false for different strings of the same length', () => {
    expect(safeEqual('abc123', 'abc124')).toBe(false);
  });

  it('returns false for strings of different length without throwing', () => {
    expect(safeEqual('short', 'much-longer-string')).toBe(false);
  });
});

describe('fingerprint', () => {
  it('derives an 8-character id from the hash of the value', () => {
    const value = generateOpaqueToken();
    const fp = fingerprint(value);
    expect(fp).toHaveLength(8);
    expect(fp).toBe(sha256(value).slice(0, 8));
  });

  it('is deterministic', () => {
    expect(fingerprint('same-value')).toBe(fingerprint('same-value'));
  });
});
