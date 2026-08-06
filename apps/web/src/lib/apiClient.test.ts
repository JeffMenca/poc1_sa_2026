import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CSRF_COOKIE } from '@poc/shared';

function jsonResponse(body: unknown, init: { status?: number; servedBy?: string } = {}) {
  const headers = new Headers();
  if (init.servedBy) headers.set('x-served-by', init.servedBy);
  return new Response(JSON.stringify(body), { status: init.status ?? 200, headers });
}

beforeEach(() => {
  vi.resetModules();
  window.localStorage.clear();
  document.cookie = `${CSRF_COOKIE}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/`;
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('api() — network error handling', () => {
  it('wraps a fetch rejection into a network_error ApiError', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('connection refused')));
    const { api, ApiError } = await import('./apiClient');

    await expect(api('/api/auth/me')).rejects.toMatchObject({
      code: 'network_error',
      status: 0,
    });
    await expect(api('/api/auth/me')).rejects.toBeInstanceOf(ApiError);
  });
});

describe('api() — request headers', () => {
  it('sends the auth-mode header and, in session mode, no Authorization header', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ ok: true }));
    vi.stubGlobal('fetch', fetchMock);
    const { api } = await import('./apiClient');

    await api('/api/state');

    const [, requestInit] = fetchMock.mock.calls[0] as [string, RequestInit];
    const headers = requestInit.headers as Record<string, string>;
    expect(headers['x-auth-mode']).toBe('session');
    expect(headers.Authorization).toBeUndefined();
  });

  it('attaches a Bearer token in jwt mode when one is stored', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ ok: true }));
    vi.stubGlobal('fetch', fetchMock);
    const { api } = await import('./apiClient');
    const { runtime } = await import('./runtime');
    const { setAccessToken } = await import('./tokenStore');

    runtime.mode = 'jwt';
    setAccessToken('my-access-token');

    await api('/api/state');

    const [, requestInit] = fetchMock.mock.calls[0] as [string, RequestInit];
    const headers = requestInit.headers as Record<string, string>;
    expect(headers.Authorization).toBe('Bearer my-access-token');
  });

  it('adds the x-jwt-strict header only when runtime.jwtStrict is enabled', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ ok: true }));
    vi.stubGlobal('fetch', fetchMock);
    const { api } = await import('./apiClient');
    const { runtime } = await import('./runtime');

    runtime.mode = 'jwt';
    runtime.jwtStrict = true;

    await api('/api/state');

    const [, requestInit] = fetchMock.mock.calls[0] as [string, RequestInit];
    const headers = requestInit.headers as Record<string, string>;
    expect(headers['x-jwt-strict']).toBe('1');
  });

  it('echoes the csrf cookie back as a header on unsafe methods only', async () => {
    document.cookie = `${CSRF_COOKIE}=csrf-token-value; path=/`;
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ ok: true }));
    vi.stubGlobal('fetch', fetchMock);
    const { api } = await import('./apiClient');

    await api('/api/state');
    await api('/api/auth/logout', { method: 'POST' });

    const getHeaders = (fetchMock.mock.calls[0] as [string, RequestInit])[1].headers as Record<
      string,
      string
    >;
    const postHeaders = (fetchMock.mock.calls[1] as [string, RequestInit])[1].headers as Record<
      string,
      string
    >;
    expect(getHeaders['x-csrf-token']).toBeUndefined();
    expect(postHeaders['x-csrf-token']).toBe('csrf-token-value');
  });
});

describe('api() — 401 token_expired silent refresh (jwt mode)', () => {
  it('refreshes the token once and retries the original request transparently', async () => {
    const expiredResponse = jsonResponse(
      { error: 'token_expired', message: 'expired' },
      { status: 401 },
    );
    const refreshResponse = jsonResponse({ accessToken: 'brand-new-token', expiresIn: 60, explain: '' });
    const retryResponse = jsonResponse({ user: { id: 'user-1' } });

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(expiredResponse)
      .mockResolvedValueOnce(refreshResponse)
      .mockResolvedValueOnce(retryResponse);
    vi.stubGlobal('fetch', fetchMock);

    const { api } = await import('./apiClient');
    const { runtime } = await import('./runtime');
    const { getAccessToken } = await import('./tokenStore');
    runtime.mode = 'jwt';

    const result = await api<{ user: { id: string } }>('/api/protected');

    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(fetchMock.mock.calls[1][0]).toContain('/api/auth/refresh');
    expect(result.user.id).toBe('user-1');
    expect(getAccessToken()).toBe('brand-new-token');
  });

  it('does not retry when the refresh itself fails', async () => {
    const expiredResponse = jsonResponse(
      { error: 'token_expired', message: 'expired' },
      { status: 401 },
    );
    const refreshFailure = jsonResponse({ error: 'token_revoked', message: 'no' }, { status: 401 });

    const fetchMock = vi.fn().mockResolvedValueOnce(expiredResponse).mockResolvedValueOnce(refreshFailure);
    vi.stubGlobal('fetch', fetchMock);

    const { api, ApiError } = await import('./apiClient');
    const { runtime } = await import('./runtime');
    runtime.mode = 'jwt';

    await expect(api('/api/protected')).rejects.toBeInstanceOf(ApiError);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('does not attempt a refresh in session mode', async () => {
    const unauthorized = jsonResponse({ error: 'unauthenticated', message: 'no' }, { status: 401 });
    const fetchMock = vi.fn().mockResolvedValueOnce(unauthorized);
    vi.stubGlobal('fetch', fetchMock);

    const { api, ApiError } = await import('./apiClient');

    await expect(api('/api/protected')).rejects.toBeInstanceOf(ApiError);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('single-flights concurrent refreshes: two expired 401s trigger only one refresh call', async () => {
    const expiredResponse = () =>
      jsonResponse({ error: 'token_expired', message: 'expired' }, { status: 401 });
    const refreshResponse = jsonResponse({ accessToken: 'shared-new-token', expiresIn: 60, explain: '' });
    const retryResponse = () => jsonResponse({ ok: true });

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(expiredResponse())
      .mockResolvedValueOnce(expiredResponse())
      .mockResolvedValueOnce(refreshResponse)
      .mockResolvedValueOnce(retryResponse())
      .mockResolvedValueOnce(retryResponse());
    vi.stubGlobal('fetch', fetchMock);

    const { api } = await import('./apiClient');
    const { runtime } = await import('./runtime');
    runtime.mode = 'jwt';

    await Promise.all([api('/api/a'), api('/api/b')]);

    const refreshCalls = fetchMock.mock.calls.filter((call: unknown[]) =>
      (call[0] as string).includes('/api/auth/refresh'),
    );
    expect(refreshCalls).toHaveLength(1);
  });
});

describe('api() — ok responses', () => {
  it('returns the parsed JSON payload on success', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ hello: 'world' }));
    vi.stubGlobal('fetch', fetchMock);
    const { api } = await import('./apiClient');

    await expect(api('/api/state')).resolves.toEqual({ hello: 'world' });
  });

  it('rejects with an ApiError carrying the server error code on non-2xx responses', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(jsonResponse({ error: 'forbidden', message: 'nope' }, { status: 403 }));
    vi.stubGlobal('fetch', fetchMock);
    const { api } = await import('./apiClient');

    await expect(api('/api/admin')).rejects.toMatchObject({ code: 'forbidden', status: 403 });
  });
});
