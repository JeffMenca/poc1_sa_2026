import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Request, Response } from 'express';
import { ApiError } from '../http/errors.ts';
import { hashToken } from '../security/tokens.ts';
import { SESSION_COOKIE } from '../http/cookies.ts';

const queryMock = vi.fn();
const queryOneMock = vi.fn();
const auditMock = vi.fn();

vi.mock('../db/pool.ts', () => ({
  query: (...args: unknown[]) => queryMock(...args),
  queryOne: (...args: unknown[]) => queryOneMock(...args),
}));
vi.mock('../domain/audit.ts', () => ({ audit: (...args: unknown[]) => auditMock(...args) }));

const { sessionStrategy } = await import('./session.strategy.ts');

function mockRes() {
  return { cookie: vi.fn(), clearCookie: vi.fn() } as unknown as Response & {
    cookie: ReturnType<typeof vi.fn>;
    clearCookie: ReturnType<typeof vi.fn>;
  };
}

function mockReq(overrides: Partial<Request> & { sid?: string } = {}): Request {
  const { sid, ...rest } = overrides;
  return {
    cookies: sid ? { [SESSION_COOKIE]: sid } : {},
    get: () => 'test-agent',
    ip: '127.0.0.1',
    ...rest,
  } as unknown as Request;
}

function baseRow(overrides: Record<string, unknown> = {}) {
  const now = Date.now();
  return {
    id_hash: hashToken('sid-value'),
    created_at: new Date(now - 60_000),
    last_seen_at: new Date(now - 60_000),
    idle_expires_at: new Date(now + 300_000),
    absolute_expires_at: new Date(now + 1_800_000),
    revoked_at: null,
    revoked_reason: null,
    u_id: 'user-1',
    u_email: 'ana@example.com',
    u_nombre: 'Ana',
    u_role: 'usuario',
    u_status: 'active',
    ...overrides,
  };
}

beforeEach(() => {
  queryMock.mockReset();
  queryOneMock.mockReset();
  auditMock.mockReset();
});

describe('sessionStrategy.issue', () => {
  it('inserts a session row and sets both the session and csrf cookies', async () => {
    queryMock.mockResolvedValueOnce([]);
    const res = mockRes();

    const result = await sessionStrategy.issue(
      { id: 'user-1' } as never,
      mockReq(),
      res,
    );

    expect(queryMock).toHaveBeenCalledWith(expect.stringContaining('INSERT INTO sessions'), [
      expect.any(String),
      'user-1',
      expect.any(Number),
      expect.any(Number),
      'test-agent',
      '127.0.0.1',
    ]);
    expect(res.cookie).toHaveBeenCalledTimes(2);
    expect(result.expiresIn).toBeGreaterThan(0);
  });
});

describe('sessionStrategy.authenticate', () => {
  it('throws unauthenticated when there is no session cookie', async () => {
    await expect(sessionStrategy.authenticate(mockReq(), mockRes())).rejects.toMatchObject({
      code: 'unauthenticated',
    });
  });

  it('clears the cookie and throws when the session id matches no row', async () => {
    queryOneMock.mockResolvedValueOnce(null);
    const res = mockRes();

    await expect(sessionStrategy.authenticate(mockReq({ sid: 'sid-value' }), res)).rejects.toMatchObject({
      code: 'unauthenticated',
    });
    expect(res.clearCookie).toHaveBeenCalled();
  });

  it('throws session_revoked for a revoked row', async () => {
    queryOneMock.mockResolvedValueOnce(baseRow({ revoked_at: new Date(), revoked_reason: 'logout' }));

    await expect(
      sessionStrategy.authenticate(mockReq({ sid: 'sid-value' }), mockRes()),
    ).rejects.toMatchObject({ code: 'session_revoked', status: 401 });
  });

  it('throws session_expired and audits when the idle window elapsed', async () => {
    queryOneMock.mockResolvedValueOnce(
      baseRow({ idle_expires_at: new Date(Date.now() - 1000) }),
    );

    await expect(
      sessionStrategy.authenticate(mockReq({ sid: 'sid-value' }), mockRes()),
    ).rejects.toMatchObject({ code: 'session_expired' });
    expect(auditMock).toHaveBeenCalledWith(
      'user-1',
      'session_expired_idle',
      'session',
      expect.any(Object),
    );
  });

  it('throws session_expired when the absolute limit passed, even if idle looks fresh', async () => {
    queryOneMock.mockResolvedValueOnce(
      baseRow({ absolute_expires_at: new Date(Date.now() - 1000) }),
    );

    await expect(
      sessionStrategy.authenticate(mockReq({ sid: 'sid-value' }), mockRes()),
    ).rejects.toMatchObject({ code: 'session_expired' });
    expect(auditMock).toHaveBeenCalledWith(
      'user-1',
      'session_expired_absolute',
      'session',
      expect.any(Object),
    );
  });

  it('throws account_blocked for a blocked user, reading status fresh from the row', async () => {
    queryOneMock.mockResolvedValueOnce(baseRow({ u_status: 'blocked' }));

    await expect(
      sessionStrategy.authenticate(mockReq({ sid: 'sid-value' }), mockRes()),
    ).rejects.toMatchObject({ code: 'account_blocked', status: 403 });
  });

  it('returns the principal and a stateful credential on the happy path', async () => {
    queryOneMock.mockResolvedValueOnce(baseRow());

    const result = await sessionStrategy.authenticate(mockReq({ sid: 'sid-value' }), mockRes());

    expect(result.principal).toEqual({
      id: 'user-1',
      email: 'ana@example.com',
      nombre: 'Ana',
      role: 'usuario',
      status: 'active',
    });
    expect(result.credential.validation).toBe('stateful');
    expect(result.credential.kind).toBe('session-cookie');
  });

  it('renews the sliding window only after the throttle interval', async () => {
    queryOneMock
      .mockResolvedValueOnce(baseRow({ last_seen_at: new Date(Date.now() - 10_000) }))
      .mockResolvedValueOnce({ idle_expires_at: new Date(Date.now() + 300_000) });

    await sessionStrategy.authenticate(mockReq({ sid: 'sid-value' }), mockRes());

    expect(queryOneMock).toHaveBeenCalledTimes(2);
    expect(queryOneMock.mock.calls[1][0]).toContain('UPDATE sessions');
  });

  it('does not renew the window inside the throttle interval', async () => {
    queryOneMock.mockResolvedValueOnce(baseRow({ last_seen_at: new Date(Date.now() - 1000) }));

    await sessionStrategy.authenticate(mockReq({ sid: 'sid-value' }), mockRes());

    expect(queryOneMock).toHaveBeenCalledTimes(1);
  });
});

describe('sessionStrategy.revokeCurrent', () => {
  it('revokes the matching row and clears both cookies', async () => {
    queryOneMock.mockResolvedValueOnce({ id_hash: hashToken('sid-value') });
    const res = mockRes();

    const outcome = await sessionStrategy.revokeCurrent(mockReq({ sid: 'sid-value' }), res, 'logout');

    expect(outcome.mode).toBe('session');
    expect(outcome.revoked).toHaveLength(1);
    expect(outcome.effectiveInSeconds).toBe(0);
    expect(res.clearCookie).toHaveBeenCalledTimes(2);
  });

  it('still clears cookies when there was no session to revoke', async () => {
    const res = mockRes();
    const outcome = await sessionStrategy.revokeCurrent(mockReq(), res, 'logout');

    expect(outcome.revoked).toEqual([]);
    expect(res.clearCookie).toHaveBeenCalledTimes(2);
  });
});

describe('sessionStrategy.revokeAllForUser', () => {
  it('revokes every live session row for the user in one query', async () => {
    queryMock.mockResolvedValueOnce([{ id_hash: 'a' }, { id_hash: 'b' }]);

    const outcome = await sessionStrategy.revokeAllForUser('user-1', 'password_changed');

    expect(outcome.revoked).toHaveLength(2);
    expect(outcome.effectiveInSeconds).toBe(0);
    expect(queryMock).toHaveBeenCalledWith(expect.stringContaining('UPDATE sessions'), [
      'user-1',
      'password_changed',
    ]);
  });
});
