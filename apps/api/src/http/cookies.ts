/**
 * Cookie policy.
 *
 *   httpOnly  JavaScript cannot read it — the main defence against credential
 *             theft via XSS. An access token in localStorage has no equivalent.
 *   sameSite  'lax' blocks most CSRF; the double-submit token covers the rest.
 *   secure    HTTPS only, so it is off while this POC runs on localhost.
 *   path      the refresh token is scoped to /api/auth and is never sent elsewhere.
 */
import type { CookieOptions, Response } from 'express';
import { config } from '../config.ts';

export const SESSION_COOKIE = 'poc_sid';
export const REFRESH_COOKIE = 'poc_rt';
export const CSRF_COOKIE = 'poc_csrf';

const REFRESH_PATH = '/api/auth';

function base(maxAgeSeconds: number): CookieOptions {
  return {
    httpOnly: true,
    secure: config.isProduction,
    sameSite: 'lax',
    maxAge: maxAgeSeconds * 1000,
    path: '/',
  };
}

export function setSessionCookie(res: Response, sid: string): void {
  res.cookie(SESSION_COOKIE, sid, base(config.ttl.sessionAbsolute));
}

export function clearSessionCookie(res: Response): void {
  res.clearCookie(SESSION_COOKIE, { path: '/' });
}

export function setRefreshCookie(res: Response, token: string): void {
  res.cookie(REFRESH_COOKIE, token, { ...base(config.ttl.refreshToken), path: REFRESH_PATH });
}

export function clearRefreshCookie(res: Response): void {
  res.clearCookie(REFRESH_COOKIE, { path: REFRESH_PATH });
}

/**
 * The only cookie that is deliberately not httpOnly: the double-submit pattern
 * needs our own JavaScript to read it and echo it back in a header. A foreign
 * site can make the cookie travel but cannot read it.
 */
export function setCsrfCookie(res: Response, token: string): void {
  res.cookie(CSRF_COOKIE, token, {
    httpOnly: false,
    secure: config.isProduction,
    sameSite: 'lax',
    maxAge: config.ttl.sessionAbsolute * 1000,
    path: '/',
  });
}

export function clearCsrfCookie(res: Response): void {
  res.clearCookie(CSRF_COOKIE, { path: '/' });
}
