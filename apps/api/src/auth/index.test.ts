import { describe, expect, it } from 'vitest';
import type { Request } from 'express';
import { AUTH_MODE_HEADER } from '@poc/shared';
import { SESSION_COOKIE } from '../http/cookies.ts';
import { getStrategy, jwtStrategy, resolveMode, sessionStrategy } from './index.ts';

function mockReq(opts: { header?: string; authorization?: string; sid?: string }): Request {
  return {
    get: (name: string) => {
      const key = name.toLowerCase();
      if (key === AUTH_MODE_HEADER) return opts.header;
      if (key === 'authorization') return opts.authorization;
      return undefined;
    },
    cookies: opts.sid ? { [SESSION_COOKIE]: opts.sid } : {},
  } as unknown as Request;
}

describe('resolveMode', () => {
  it('honors an explicit x-auth-mode header', () => {
    expect(resolveMode(mockReq({ header: 'jwt' }))).toBe('jwt');
    expect(resolveMode(mockReq({ header: 'session' }))).toBe('session');
  });

  it('ignores an invalid header value and falls back to inference', () => {
    expect(resolveMode(mockReq({ header: 'bogus', authorization: 'Bearer x' }))).toBe('jwt');
  });

  it('infers jwt from a bearer token when no header is present', () => {
    expect(resolveMode(mockReq({ authorization: 'Bearer abc' }))).toBe('jwt');
  });

  it('infers session from the presence of the session cookie', () => {
    expect(resolveMode(mockReq({ sid: 'sid-value' }))).toBe('session');
  });

  it('defaults to session when nothing indicates otherwise', () => {
    expect(resolveMode(mockReq({}))).toBe('session');
  });
});

describe('getStrategy', () => {
  it('maps each mode to its implementation', () => {
    expect(getStrategy('session')).toBe(sessionStrategy);
    expect(getStrategy('jwt')).toBe(jwtStrategy);
  });
});
