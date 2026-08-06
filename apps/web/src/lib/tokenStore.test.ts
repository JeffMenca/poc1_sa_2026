import { beforeEach, describe, expect, it, vi } from 'vitest';

beforeEach(() => {
  vi.resetModules();
  window.localStorage.clear();
});

describe('setAccessToken / getAccessToken (memory storage)', () => {
  it('keeps the token in memory and does not touch localStorage', async () => {
    const { setAccessToken, getAccessToken } = await import('./tokenStore');

    setAccessToken('token-abc');

    expect(getAccessToken()).toBe('token-abc');
    expect(window.localStorage.getItem('poc.accessToken')).toBeNull();
  });

  it('getAccessToken returns null when nothing was set', async () => {
    const { getAccessToken } = await import('./tokenStore');
    expect(getAccessToken()).toBeNull();
  });
});

describe('setAccessToken / getAccessToken (localStorage mode)', () => {
  it('persists the token to localStorage when runtime.tokenStorage is localStorage', async () => {
    const { runtime } = await import('./runtime');
    runtime.tokenStorage = 'localStorage';
    const { setAccessToken, getAccessToken } = await import('./tokenStore');

    setAccessToken('token-xyz');

    expect(window.localStorage.getItem('poc.accessToken')).toBe('token-xyz');
    expect(getAccessToken()).toBe('token-xyz');
  });

  it('getAccessToken recovers the token from localStorage after the in-memory copy is gone', async () => {
    const { runtime } = await import('./runtime');
    runtime.tokenStorage = 'localStorage';
    window.localStorage.setItem('poc.accessToken', 'token-recovered');

    const { getAccessToken } = await import('./tokenStore');
    expect(getAccessToken()).toBe('token-recovered');
  });

  it('getAccessToken does not read localStorage when in memory mode, even if a stray value exists', async () => {
    window.localStorage.setItem('poc.accessToken', 'leftover');
    const { getAccessToken } = await import('./tokenStore');
    expect(getAccessToken()).toBeNull();
  });
});

describe('clearAccessToken', () => {
  it('drops both the in-memory and the localStorage copies', async () => {
    const { runtime } = await import('./runtime');
    runtime.tokenStorage = 'localStorage';
    const { setAccessToken, clearAccessToken, getAccessToken } = await import('./tokenStore');

    setAccessToken('token-to-clear');
    clearAccessToken();

    expect(getAccessToken()).toBeNull();
    expect(window.localStorage.getItem('poc.accessToken')).toBeNull();
  });
});

describe('setAccessToken(null)', () => {
  it('clears localStorage when storing a null token in localStorage mode', async () => {
    const { runtime } = await import('./runtime');
    runtime.tokenStorage = 'localStorage';
    const { setAccessToken } = await import('./tokenStore');

    setAccessToken('token-first');
    setAccessToken(null);

    expect(window.localStorage.getItem('poc.accessToken')).toBeNull();
  });
});

describe('decodeJwtPayload', () => {
  it('decodes a well-formed JWT payload', async () => {
    const { decodeJwtPayload } = await import('./tokenStore');
    const payload = { sub: 'user-1', role: 'admin' };
    const encoded = btoa(JSON.stringify(payload)).replace(/\+/g, '-').replace(/\//g, '_');
    const token = `header.${encoded}.signature`;

    expect(decodeJwtPayload(token)).toEqual(payload);
  });

  it('returns null for a token without a payload segment', async () => {
    const { decodeJwtPayload } = await import('./tokenStore');
    expect(decodeJwtPayload('only-one-segment')).toBeNull();
  });

  it('returns null for a payload that is not valid base64/JSON', async () => {
    const { decodeJwtPayload } = await import('./tokenStore');
    expect(decodeJwtPayload('header.not-valid-base64!!.signature')).toBeNull();
  });
});
