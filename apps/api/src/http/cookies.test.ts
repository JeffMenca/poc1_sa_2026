import { describe, expect, it, vi } from 'vitest';
import type { Response } from 'express';
import {
  CSRF_COOKIE,
  REFRESH_COOKIE,
  SESSION_COOKIE,
  clearCsrfCookie,
  clearRefreshCookie,
  clearSessionCookie,
  setCsrfCookie,
  setRefreshCookie,
  setSessionCookie,
} from './cookies.ts';

function mockResponse() {
  return {
    cookie: vi.fn(),
    clearCookie: vi.fn(),
  } as unknown as Response & { cookie: ReturnType<typeof vi.fn>; clearCookie: ReturnType<typeof vi.fn> };
}

describe('setSessionCookie', () => {
  it('sets an httpOnly cookie scoped to the whole app', () => {
    const res = mockResponse();
    setSessionCookie(res, 'sid-value');

    expect(res.cookie).toHaveBeenCalledWith(
      SESSION_COOKIE,
      'sid-value',
      expect.objectContaining({ httpOnly: true, sameSite: 'lax', path: '/' }),
    );
  });
});

describe('setRefreshCookie', () => {
  it('scopes the refresh cookie to /api/auth only', () => {
    const res = mockResponse();
    setRefreshCookie(res, 'refresh-value');

    expect(res.cookie).toHaveBeenCalledWith(
      REFRESH_COOKIE,
      'refresh-value',
      expect.objectContaining({ httpOnly: true, path: '/api/auth' }),
    );
  });
});

describe('setCsrfCookie', () => {
  it('is deliberately not httpOnly so client JS can echo it back', () => {
    const res = mockResponse();
    setCsrfCookie(res, 'csrf-value');

    expect(res.cookie).toHaveBeenCalledWith(
      CSRF_COOKIE,
      'csrf-value',
      expect.objectContaining({ httpOnly: false, path: '/' }),
    );
  });
});

describe('clear*Cookie', () => {
  it('clears the session cookie at the app-wide path', () => {
    const res = mockResponse();
    clearSessionCookie(res);
    expect(res.clearCookie).toHaveBeenCalledWith(SESSION_COOKIE, { path: '/' });
  });

  it('clears the refresh cookie scoped to /api/auth', () => {
    const res = mockResponse();
    clearRefreshCookie(res);
    expect(res.clearCookie).toHaveBeenCalledWith(REFRESH_COOKIE, { path: '/api/auth' });
  });

  it('clears the csrf cookie at the app-wide path', () => {
    const res = mockResponse();
    clearCsrfCookie(res);
    expect(res.clearCookie).toHaveBeenCalledWith(CSRF_COOKIE, { path: '/' });
  });
});
