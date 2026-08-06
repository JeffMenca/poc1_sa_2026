import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { NextFunction, Request } from 'express';

// rateLimit.ts is re-imported fresh (via vi.resetModules) in every test to
// isolate the module-level `buckets` map, so its ApiError class is a
// different instance than one imported statically here — assert on shape
// (status/code), not `instanceof`.
function mockRequest(path: string, ip: string): Request {
  return { path, ip } as unknown as Request;
}

describe('rateLimit', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:00.000Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('allows requests under the limit', async () => {
    const { rateLimit } = await import('./rateLimit.ts');
    const middleware = rateLimit({ windowSeconds: 60, max: 3 });
    const next = vi.fn() as unknown as NextFunction;

    middleware(mockRequest('/login', '1.1.1.1'), {} as never, next);
    middleware(mockRequest('/login', '1.1.1.1'), {} as never, next);

    expect(next).toHaveBeenCalledTimes(2);
    expect(next).toHaveBeenCalledWith();
  });

  it('blocks the request once the max is reached, with a rate_limited ApiError', async () => {
    const { rateLimit } = await import('./rateLimit.ts');
    const middleware = rateLimit({ windowSeconds: 60, max: 2 });
    const next = vi.fn() as unknown as NextFunction;

    middleware(mockRequest('/login', '2.2.2.2'), {} as never, next);
    middleware(mockRequest('/login', '2.2.2.2'), {} as never, next);
    middleware(mockRequest('/login', '2.2.2.2'), {} as never, next);

    const error = (next as ReturnType<typeof vi.fn>).mock.calls[2][0] as {
      status: number;
      code: string;
      retryAfter: number;
    };
    expect(error.status).toBe(429);
    expect(error.code).toBe('rate_limited');
    expect(error.retryAfter).toBeGreaterThan(0);
  });

  it('tracks distinct IPs independently', async () => {
    const { rateLimit } = await import('./rateLimit.ts');
    const middleware = rateLimit({ windowSeconds: 60, max: 1 });
    const next = vi.fn() as unknown as NextFunction;

    middleware(mockRequest('/login', '3.3.3.3'), {} as never, next);
    middleware(mockRequest('/login', '4.4.4.4'), {} as never, next);

    expect(next).toHaveBeenCalledTimes(2);
    expect(next).toHaveBeenNthCalledWith(1);
    expect(next).toHaveBeenNthCalledWith(2);
  });

  it('resets the bucket once the window slides past the oldest hit', async () => {
    const { rateLimit } = await import('./rateLimit.ts');
    const middleware = rateLimit({ windowSeconds: 60, max: 1 });
    const next = vi.fn() as unknown as NextFunction;

    middleware(mockRequest('/login', '5.5.5.5'), {} as never, next);
    vi.setSystemTime(new Date('2026-01-01T00:01:01.000Z'));
    middleware(mockRequest('/login', '5.5.5.5'), {} as never, next);

    expect(next).toHaveBeenCalledTimes(2);
    expect(next).toHaveBeenNthCalledWith(2);
  });

  it('uses a custom key instead of the path when provided', async () => {
    const { rateLimit } = await import('./rateLimit.ts');
    const middleware = rateLimit({ windowSeconds: 60, max: 1, key: 'shared-bucket' });
    const next = vi.fn() as unknown as NextFunction;

    middleware(mockRequest('/login', '6.6.6.6'), {} as never, next);
    middleware(mockRequest('/forgot-password', '6.6.6.6'), {} as never, next);

    const error = (next as ReturnType<typeof vi.fn>).mock.calls[1][0] as { code: string };
    expect(error.code).toBe('rate_limited');
  });
});
