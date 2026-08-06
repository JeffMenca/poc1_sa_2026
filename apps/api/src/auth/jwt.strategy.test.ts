import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Request, Response } from 'express';
import { REFRESH_COOKIE } from '../http/cookies.ts';

const queryMock = vi.fn();
const queryOneMock = vi.fn();
const auditMock = vi.fn();

vi.mock('../db/pool.ts', () => ({
  query: (...args: unknown[]) => queryMock(...args),
  queryOne: (...args: unknown[]) => queryOneMock(...args),
}));
vi.mock('../domain/audit.ts', () => ({ audit: (...args: unknown[]) => auditMock(...args) }));

const { jwtStrategy, signAccessToken, rotateRefreshToken } = await import('./jwt.strategy.ts');

function mockRes() {
  return { cookie: vi.fn(), clearCookie: vi.fn() } as unknown as Response & {
    cookie: ReturnType<typeof vi.fn>;
    clearCookie: ReturnType<typeof vi.fn>;
  };
}

function mockReq(opts: { auth?: string; strict?: boolean; refresh?: string } = {}): Request {
  return {
    get: (name: string) => {
      const key = name.toLowerCase();
      if (key === 'authorization') return opts.auth;
      if (key === 'x-jwt-strict') return opts.strict ? '1' : undefined;
      return undefined;
    },
    cookies: opts.refresh ? { [REFRESH_COOKIE]: opts.refresh } : {},
  } as unknown as Request;
}

function baseUser(overrides: Record<string, unknown> = {}) {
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
  } as never;
}

beforeEach(() => {
  queryMock.mockReset();
  queryOneMock.mockReset();
  auditMock.mockReset();
});

describe('jwtStrategy.issue', () => {
  it('signs an access token, stores a refresh token and sets cookies', async () => {
    queryMock.mockResolvedValueOnce([]);
    const res = mockRes();

    const result = await jwtStrategy.issue(baseUser(), {} as Request, res);

    expect(result.accessToken).toEqual(expect.any(String));
    expect(result.accessToken?.split('.')).toHaveLength(3);
    expect(result.expiresIn).toBe(60);
    expect(res.cookie).toHaveBeenCalledTimes(2);
    expect(queryMock).toHaveBeenCalledWith(expect.stringContaining('INSERT INTO refresh_tokens'), [
      'user-1',
      expect.any(String),
      expect.any(String),
      expect.any(Number),
    ]);
  });
});

describe('jwtStrategy.authenticate', () => {
  afterEach(() => vi.useRealTimers());

  it('throws unauthenticated when there is no bearer header', async () => {
    await expect(jwtStrategy.authenticate(mockReq(), mockRes())).rejects.toMatchObject({
      code: 'unauthenticated',
    });
  });

  it('throws unauthenticated for a garbled token', async () => {
    await expect(
      jwtStrategy.authenticate(mockReq({ auth: 'Bearer not-a-real-jwt' }), mockRes()),
    ).rejects.toMatchObject({ code: 'unauthenticated' });
  });

  it('trusts a valid token and takes the principal straight from its claims (non-strict)', async () => {
    const { token } = await signAccessToken(baseUser());

    const result = await jwtStrategy.authenticate(mockReq({ auth: `Bearer ${token}` }), mockRes());

    expect(result.principal.email).toBe('ana@example.com');
    expect(result.credential.validation).toBe('stateless');
    expect(queryOneMock).not.toHaveBeenCalled();
  });

  it('reports token_expired once the access-token TTL has passed', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:00.000Z'));
    const { token } = await signAccessToken(baseUser());
    vi.setSystemTime(new Date('2026-01-01T00:02:00.000Z'));

    await expect(
      jwtStrategy.authenticate(mockReq({ auth: `Bearer ${token}` }), mockRes()),
    ).rejects.toMatchObject({ code: 'token_expired' });
  });

  it('in strict mode, checks the denylist and reports token_revoked', async () => {
    const { token } = await signAccessToken(baseUser());
    queryOneMock.mockResolvedValueOnce({ token_version: 1, status: 'active', denied: true });

    await expect(
      jwtStrategy.authenticate(mockReq({ auth: `Bearer ${token}`, strict: true }), mockRes()),
    ).rejects.toMatchObject({ code: 'token_revoked' });
    expect(auditMock).toHaveBeenCalledWith('user-1', 'access_denied_revoked', 'jwt', expect.any(Object));
  });

  it('in strict mode, reports stale_token when token_version no longer matches', async () => {
    const { token } = await signAccessToken(baseUser({ token_version: 1 }));
    queryOneMock.mockResolvedValueOnce({ token_version: 2, status: 'active', denied: false });

    await expect(
      jwtStrategy.authenticate(mockReq({ auth: `Bearer ${token}`, strict: true }), mockRes()),
    ).rejects.toMatchObject({ code: 'stale_token' });
  });

  it('in strict mode, reports account_blocked when the user was blocked', async () => {
    const { token } = await signAccessToken(baseUser());
    queryOneMock.mockResolvedValueOnce({ token_version: 1, status: 'blocked', denied: false });

    await expect(
      jwtStrategy.authenticate(mockReq({ auth: `Bearer ${token}`, strict: true }), mockRes()),
    ).rejects.toMatchObject({ code: 'account_blocked' });
  });

  it('in strict mode, passes through and marks the credential stateful when everything checks out', async () => {
    const { token } = await signAccessToken(baseUser());
    queryOneMock.mockResolvedValueOnce({ token_version: 1, status: 'active', denied: false });

    const result = await jwtStrategy.authenticate(
      mockReq({ auth: `Bearer ${token}`, strict: true }),
      mockRes(),
    );

    expect(result.credential.validation).toBe('stateful');
  });
});

describe('jwtStrategy.revokeCurrent', () => {
  it('revokes the refresh token and denylists the still-valid access token', async () => {
    const { token } = await signAccessToken(baseUser());
    queryOneMock.mockResolvedValueOnce({ family_id: 'family-123456789' });
    queryMock.mockResolvedValueOnce([]);
    const res = mockRes();

    const outcome = await jwtStrategy.revokeCurrent(
      mockReq({ auth: `Bearer ${token}`, refresh: 'refresh-value' }),
      res,
      'logout',
    );

    expect(outcome.revoked).toHaveLength(2);
    expect(outcome.effectiveInSeconds).toBe(60);
    expect(res.clearCookie).toHaveBeenCalledTimes(2);
    expect(queryMock).toHaveBeenCalledWith(expect.stringContaining('INSERT INTO access_denylist'), [
      expect.any(String),
      'user-1',
      'logout',
      expect.any(Number),
    ]);
  });

  it('does not fail when there is nothing to revoke', async () => {
    const res = mockRes();
    const outcome = await jwtStrategy.revokeCurrent(mockReq(), res, 'logout');
    expect(outcome.revoked).toEqual([]);
  });
});

describe('jwtStrategy.revokeAllForUser', () => {
  it('revokes every refresh token and reports the bumped token_version', async () => {
    queryMock.mockResolvedValueOnce([{ id: 'r1' }, { id: 'r2' }]);
    queryOneMock.mockResolvedValueOnce({ token_version: 5 });

    const outcome = await jwtStrategy.revokeAllForUser('user-1', 'password_changed');

    expect(outcome.revoked).toEqual(['refresh:r1', 'refresh:r2', 'token_version -> 5']);
    expect(outcome.effectiveInSeconds).toBe(60);
  });
});

describe('rotateRefreshToken', () => {
  it('throws unauthenticated when there is no refresh cookie', async () => {
    await expect(rotateRefreshToken(mockReq(), mockRes())).rejects.toMatchObject({
      code: 'unauthenticated',
    });
  });

  it('throws token_revoked for an unknown refresh token', async () => {
    queryOneMock.mockResolvedValueOnce(null);
    const res = mockRes();

    await expect(
      rotateRefreshToken(mockReq({ refresh: 'unknown-token' }), res),
    ).rejects.toMatchObject({ code: 'token_revoked' });
    expect(res.clearCookie).toHaveBeenCalled();
  });

  it('detects reuse of an already-redeemed token and kills the whole family', async () => {
    queryOneMock.mockResolvedValueOnce({
      id: 'rt-1',
      family_id: 'family-1',
      expires_at: new Date(Date.now() + 60_000),
      used_at: new Date(),
      revoked_at: null,
      reason: null,
      user_id: 'user-1',
    });
    queryMock.mockResolvedValueOnce([]);

    await expect(
      rotateRefreshToken(mockReq({ refresh: 'reused-token' }), mockRes()),
    ).rejects.toMatchObject({ code: 'token_revoked' });
    expect(auditMock).toHaveBeenCalledWith('user-1', 'refresh_reuse_detected', 'jwt', expect.any(Object));
  });

  it('rotates a valid token: revokes the old one and issues a new access + refresh pair', async () => {
    queryOneMock
      .mockResolvedValueOnce({
        id: 'rt-1',
        family_id: 'family-1',
        expires_at: new Date(Date.now() + 60_000),
        used_at: null,
        revoked_at: null,
        reason: null,
        user_id: 'user-1',
      })
      .mockResolvedValueOnce(baseUser());
    queryMock.mockResolvedValueOnce([]).mockResolvedValueOnce([]);
    const res = mockRes();

    const result = await rotateRefreshToken(mockReq({ refresh: 'valid-token' }), res);

    expect(result.accessToken).toEqual(expect.any(String));
    expect(result.user.id).toBe('user-1');
    expect(res.cookie).toHaveBeenCalledTimes(1);
    expect(auditMock).toHaveBeenCalledWith('user-1', 'access_token_refreshed', 'jwt', expect.any(Object));
  });
});
