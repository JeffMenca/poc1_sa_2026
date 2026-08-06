import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { NextFunction, Request, Response } from 'express';
import { ApiError } from '../http/errors.ts';

const authenticateMock = vi.fn();
const getQueryCountMock = vi.fn();

vi.mock('../db/pool.ts', () => ({ getQueryCount: () => getQueryCountMock() }));
vi.mock('../auth/index.ts', () => ({
  resolveMode: (req: Request) => (req as unknown as { authMode?: string }).authMode ?? 'session',
  getStrategy: () => ({ authenticate: authenticateMock }),
}));

const { attachMode, requireAuth, requireRole } = await import('./auth.ts');

beforeEach(() => {
  authenticateMock.mockReset();
  getQueryCountMock.mockReset();
});

describe('attachMode', () => {
  it('resolves and stores the auth mode on the request', () => {
    const req = { authMode: 'jwt' } as unknown as Request;
    const next = vi.fn();

    attachMode(req, {} as Response, next as NextFunction);

    expect((req as unknown as { authMode: string }).authMode).toBe('jwt');
    expect(next).toHaveBeenCalled();
  });
});

describe('requireAuth', () => {
  it('attaches the principal, credential and dbReadsForAuth, then calls next', async () => {
    getQueryCountMock.mockReturnValueOnce(2).mockReturnValueOnce(5);
    const principal = { id: 'user-1', email: 'a@b.com', nombre: 'A', role: 'usuario', status: 'active' };
    const credential = { dbReadsForAuth: 0 } as never;
    authenticateMock.mockResolvedValueOnce({ principal, credential });

    const req = {} as unknown as Request;
    const next = vi.fn();

    requireAuth(req, {} as Response, next as NextFunction);
    await new Promise((resolve) => setImmediate(resolve));

    expect((req as unknown as { principal: unknown }).principal).toBe(principal);
    expect((credential as { dbReadsForAuth: number }).dbReadsForAuth).toBe(3);
    expect(next).toHaveBeenCalledWith();
  });

  it('forwards the rejection from the strategy into next()', async () => {
    getQueryCountMock.mockReturnValue(0);
    const failure = ApiError.unauthenticated();
    authenticateMock.mockRejectedValueOnce(failure);

    const next = vi.fn();
    requireAuth({} as Request, {} as Response, next as NextFunction);
    await new Promise((resolve) => setImmediate(resolve));

    expect(next).toHaveBeenCalledWith(failure);
  });
});

describe('requireRole', () => {
  function reqWithPrincipal(role?: string, authMode: 'session' | 'jwt' = 'session') {
    return {
      principal: role ? { role } : undefined,
      authMode,
    } as unknown as Request;
  }

  it('rejects with unauthenticated when there is no principal', () => {
    const next = vi.fn();
    requireRole('admin')(reqWithPrincipal(undefined), {} as Response, next as NextFunction);
    expect((next.mock.calls[0][0] as ApiError).code).toBe('unauthenticated');
  });

  it('rejects with forbidden when the role does not match', () => {
    const next = vi.fn();
    requireRole('admin')(reqWithPrincipal('usuario'), {} as Response, next as NextFunction);
    const error = next.mock.calls[0][0] as ApiError;
    expect(error.code).toBe('forbidden');
    expect(error.status).toBe(403);
  });

  it('mentions token staleness in the explanation for jwt mode', () => {
    const next = vi.fn();
    requireRole('admin')(reqWithPrincipal('usuario', 'jwt'), {} as Response, next as NextFunction);
    const error = next.mock.calls[0][0] as ApiError;
    expect(error.explain).toContain('token viejo');
  });

  it('calls next() with no error when the role matches', () => {
    const next = vi.fn();
    requireRole('admin', 'usuario')(reqWithPrincipal('usuario'), {} as Response, next as NextFunction);
    expect(next).toHaveBeenCalledWith();
  });
});
