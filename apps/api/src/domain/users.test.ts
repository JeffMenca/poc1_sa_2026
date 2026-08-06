import { describe, expect, it, vi } from 'vitest';
import type { UserRow } from './users.ts';

const queryMock = vi.fn();
const queryOneMock = vi.fn();

vi.mock('../db/pool.ts', () => ({
  query: (...args: unknown[]) => queryMock(...args),
  queryOne: (...args: unknown[]) => queryOneMock(...args),
}));

const {
  clearFailedAttempts,
  isTemporarilyLocked,
  normalizeEmail,
  registerFailedAttempt,
  secondsUntilUnlock,
  setStatus,
  toPublicUser,
  updatePassword,
} = await import('./users.ts');

function baseUser(overrides: Partial<UserRow> = {}): UserRow {
  return {
    id: 'user-1',
    email: 'ana@example.com',
    nombre: 'Ana',
    password_hash: 'scrypt$...',
    role: 'usuario',
    status: 'active',
    failed_attempts: 0,
    locked_until: null,
    password_changed_at: new Date(),
    token_version: 1,
    created_at: new Date(),
    ...overrides,
  };
}

describe('toPublicUser', () => {
  it('strips server-only fields', () => {
    const user = baseUser();
    expect(toPublicUser(user)).toEqual({
      id: 'user-1',
      email: 'ana@example.com',
      nombre: 'Ana',
      role: 'usuario',
      status: 'active',
    });
  });
});

describe('normalizeEmail', () => {
  it('trims whitespace and lowercases', () => {
    expect(normalizeEmail('  Ana@Example.COM  ')).toBe('ana@example.com');
  });
});

describe('isTemporarilyLocked', () => {
  it('is false when locked_until is null', () => {
    expect(isTemporarilyLocked(baseUser({ locked_until: null }))).toBe(false);
  });

  it('is true when locked_until is in the future', () => {
    const future = new Date(Date.now() + 60_000);
    expect(isTemporarilyLocked(baseUser({ locked_until: future }))).toBe(true);
  });

  it('is false when locked_until is in the past', () => {
    const past = new Date(Date.now() - 60_000);
    expect(isTemporarilyLocked(baseUser({ locked_until: past }))).toBe(false);
  });
});

describe('secondsUntilUnlock', () => {
  it('is 0 when there is no lock', () => {
    expect(secondsUntilUnlock(baseUser({ locked_until: null }))).toBe(0);
  });

  it('rounds up the remaining seconds', () => {
    const future = new Date(Date.now() + 30_500);
    expect(secondsUntilUnlock(baseUser({ locked_until: future }))).toBe(31);
  });

  it('never goes negative once the lock has expired', () => {
    const past = new Date(Date.now() - 1000);
    expect(secondsUntilUnlock(baseUser({ locked_until: past }))).toBe(0);
  });
});

describe('registerFailedAttempt', () => {
  it('delegates to a single UPDATE ... RETURNING query', async () => {
    queryOneMock.mockResolvedValueOnce(baseUser({ failed_attempts: 1 }));
    const result = await registerFailedAttempt('user-1');

    expect(queryOneMock).toHaveBeenCalledWith(expect.stringContaining('UPDATE users'), [
      'user-1',
      expect.any(Number),
      expect.any(Number),
    ]);
    expect(result?.failed_attempts).toBe(1);
  });
});

describe('clearFailedAttempts', () => {
  it('resets the counter and the lock', async () => {
    queryMock.mockResolvedValueOnce([]);
    await clearFailedAttempts('user-1');

    expect(queryMock).toHaveBeenCalledWith(
      expect.stringContaining('failed_attempts = 0'),
      ['user-1'],
    );
  });
});

describe('updatePassword', () => {
  it('hashes the new password and bumps token_version', async () => {
    queryMock.mockResolvedValueOnce([]);
    await updatePassword('user-1', 'NuevaClave123');

    const [sql, params] = queryMock.mock.calls.at(-1) as [string, unknown[]];
    expect(sql).toContain('token_version = token_version + 1');
    expect(params[0]).toBe('user-1');
    expect(params[1]).toMatch(/^scrypt\$/);
  });
});

describe('setStatus', () => {
  it('bumps token_version when blocking a user', async () => {
    queryMock.mockResolvedValueOnce([]);
    await setStatus('user-1', 'blocked');

    const [sql, params] = queryMock.mock.calls.at(-1) as [string, unknown[]];
    expect(sql).toContain("status = 'blocked'");
    expect(sql).toContain('token_version = token_version + 1');
    expect(params).toEqual(['user-1']);
  });

  it('does not touch token_version when reactivating a user', async () => {
    queryMock.mockResolvedValueOnce([]);
    await setStatus('user-1', 'active');

    const [sql] = queryMock.mock.calls.at(-1) as [string, unknown[]];
    expect(sql).toContain("status = 'active'");
    expect(sql).not.toContain('token_version');
  });
});
