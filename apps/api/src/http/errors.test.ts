import { describe, expect, it, vi } from 'vitest';
import type { Request, Response } from 'express';
import { ApiError, asyncHandler, errorHandler } from './errors.ts';

function mockResponse() {
  const res = {
    statusCode: 0,
    headers: {} as Record<string, string>,
    body: undefined as unknown,
    setHeader(name: string, value: string) {
      this.headers[name] = value;
    },
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(payload: unknown) {
      this.body = payload;
      return this;
    },
  };
  return res as unknown as Response & typeof res;
}

describe('ApiError factories', () => {
  it('unauthenticated() returns a 401 with a stable code', () => {
    const error = ApiError.unauthenticated('detalle');
    expect(error.status).toBe(401);
    expect(error.code).toBe('unauthenticated');
    expect(error.explain).toBe('detalle');
  });

  it('forbidden() returns a 403', () => {
    expect(ApiError.forbidden().status).toBe(403);
    expect(ApiError.forbidden().code).toBe('forbidden');
  });

  it('validation() returns a 400 with the given message', () => {
    const error = ApiError.validation('email invalido');
    expect(error.status).toBe(400);
    expect(error.code).toBe('validation_error');
    expect(error.message).toBe('email invalido');
  });

  it('notFound() defaults to a generic message', () => {
    expect(ApiError.notFound().status).toBe(404);
    expect(ApiError.notFound().message).toBe('No encontrado.');
  });
});

describe('errorHandler', () => {
  it('serializes an ApiError with its status and code', () => {
    const res = mockResponse();
    const error = new ApiError(429, 'rate_limited', 'Espera.', 'explicacion', 30);

    errorHandler(error, {} as Request, res, vi.fn());

    expect(res.statusCode).toBe(429);
    expect(res.headers['Retry-After']).toBe('30');
    expect(res.body).toEqual({
      error: 'rate_limited',
      message: 'Espera.',
      explain: 'explicacion',
      retryAfter: 30,
    });
  });

  it('does not set Retry-After when absent', () => {
    const res = mockResponse();
    errorHandler(ApiError.unauthenticated(), {} as Request, res, vi.fn());
    expect(res.headers['Retry-After']).toBeUndefined();
  });

  it('answers unknown errors with a generic 500', () => {
    const res = mockResponse();
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});

    errorHandler(new Error('boom'), {} as Request, res, vi.fn());

    expect(res.statusCode).toBe(500);
    expect(res.body).toEqual({ error: 'internal_error', message: 'Ocurrio un error inesperado.' });
    spy.mockRestore();
  });
});

describe('asyncHandler', () => {
  it('forwards a resolved value without calling next', async () => {
    const next = vi.fn();
    const handler = asyncHandler(async () => 'ok');

    handler({} as Request, {} as Response, next);
    await new Promise((resolve) => setImmediate(resolve));

    expect(next).not.toHaveBeenCalled();
  });

  it('routes a rejected promise into next()', async () => {
    const next = vi.fn();
    const failure = new Error('fallo async');
    const handler = asyncHandler(async () => {
      throw failure;
    });

    handler({} as Request, {} as Response, next);
    await new Promise((resolve) => setImmediate(resolve));

    expect(next).toHaveBeenCalledWith(failure);
  });
});
