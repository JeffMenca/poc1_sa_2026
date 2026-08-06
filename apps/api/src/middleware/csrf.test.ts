import { describe, expect, it, vi } from 'vitest';
import type { Request, Response } from 'express';
import { CSRF_HEADER } from '@poc/shared';
import { requireCsrf } from './csrf.ts';
import { CSRF_COOKIE } from '../http/cookies.ts';
import { ApiError } from '../http/errors.ts';

function mockRequest(opts: { method: string; cookie?: string; header?: string }): Request {
  return {
    method: opts.method,
    cookies: opts.cookie !== undefined ? { [CSRF_COOKIE]: opts.cookie } : {},
    get(name: string) {
      return name.toLowerCase() === CSRF_HEADER.toLowerCase() ? opts.header : undefined;
    },
  } as unknown as Request;
}

describe('requireCsrf', () => {
  it.each(['GET', 'HEAD', 'OPTIONS'])('lets safe method %s through without checking tokens', (method) => {
    const next = vi.fn();
    requireCsrf(mockRequest({ method }), {} as Response, next);
    expect(next).toHaveBeenCalledWith();
  });

  it('passes when the cookie and header match', () => {
    const next = vi.fn();
    requireCsrf(
      mockRequest({ method: 'POST', cookie: 'token-abc', header: 'token-abc' }),
      {} as Response,
      next,
    );
    expect(next).toHaveBeenCalledWith();
  });

  it('rejects when the header is missing', () => {
    const next = vi.fn();
    requireCsrf(mockRequest({ method: 'POST', cookie: 'token-abc' }), {} as Response, next);
    expect(next).toHaveBeenCalledWith(expect.any(ApiError));
    expect((next.mock.calls[0][0] as ApiError).code).toBe('csrf_failed');
  });

  it('rejects when the cookie is missing', () => {
    const next = vi.fn();
    requireCsrf(mockRequest({ method: 'POST', header: 'token-abc' }), {} as Response, next);
    expect((next.mock.calls[0][0] as ApiError).code).toBe('csrf_failed');
  });

  it('rejects when cookie and header do not match', () => {
    const next = vi.fn();
    requireCsrf(
      mockRequest({ method: 'DELETE', cookie: 'token-abc', header: 'token-xyz' }),
      {} as Response,
      next,
    );
    expect((next.mock.calls[0][0] as ApiError).code).toBe('csrf_failed');
    expect((next.mock.calls[0][0] as ApiError).status).toBe(403);
  });
});
