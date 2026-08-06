import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';

const apiMock = vi.fn();

vi.mock('./apiClient', async () => {
  const actual = await vi.importActual<typeof import('./apiClient')>('./apiClient');
  return { ...actual, api: (...args: unknown[]) => apiMock(...args) };
});

const { AuthProvider, useAuth } = await import('./AuthProvider');

function wrapper({ children }: { children: ReactNode }) {
  return <AuthProvider>{children}</AuthProvider>;
}

beforeEach(() => {
  apiMock.mockReset();
  window.localStorage.clear();
});

describe('AuthProvider bootstrap', () => {
  it('seeds csrf and resolves /me; ends up ready with no user when unauthenticated', async () => {
    apiMock.mockImplementation(async (path: string) => {
      if (path === '/api/auth/csrf') return {};
      if (path === '/api/auth/me') {
        const { ApiError } = await import('./apiClient');
        throw new ApiError(401, 'unauthenticated', 'No hay sesion activa.');
      }
      throw new Error(`unexpected path ${path}`);
    });

    const { result } = renderHook(() => useAuth(), { wrapper });

    await waitFor(() => expect(result.current.ready).toBe(true));
    expect(result.current.user).toBeNull();
    expect(result.current.apiEnLinea).toBe(true);
  });

  it('marks the API offline when /me fails with a network_error', async () => {
    apiMock.mockImplementation(async (path: string) => {
      if (path === '/api/auth/csrf') return {};
      if (path === '/api/auth/me') {
        const { ApiError } = await import('./apiClient');
        throw new ApiError(0, 'network_error', 'no api');
      }
      throw new Error(`unexpected path ${path}`);
    });

    const { result } = renderHook(() => useAuth(), { wrapper });

    await waitFor(() => expect(result.current.ready).toBe(true));
    expect(result.current.apiEnLinea).toBe(false);
  });
});

describe('AuthProvider login/logout', () => {
  function stubBootstrap() {
    apiMock.mockImplementation(async (path: string) => {
      if (path === '/api/auth/csrf') return {};
      if (path === '/api/auth/me') {
        const { ApiError } = await import('./apiClient');
        throw new ApiError(401, 'unauthenticated', 'No hay sesion activa.');
      }
      throw new Error(`unexpected path in bootstrap: ${path}`);
    });
  }

  it('login() stores the user and the last explanation from the server', async () => {
    stubBootstrap();
    const { result } = renderHook(() => useAuth(), { wrapper });
    await waitFor(() => expect(result.current.ready).toBe(true));

    const user = { id: 'user-1', email: 'ana@example.com', nombre: 'Ana', role: 'usuario', status: 'active' };
    apiMock.mockReset();
    apiMock.mockImplementation(async (path: string) => {
      if (path === '/api/auth/login') {
        return { mode: 'session', user, expiresIn: 300, explain: 'cookie de sesion emitida' };
      }
      if (path === '/api/auth/me') return { mode: 'session', user, credential: {} };
      throw new Error(`unexpected path ${path}`);
    });

    await act(async () => {
      await result.current.login('ana@example.com', 'Contrasena123');
    });

    expect(result.current.user).toEqual(user);
    expect(result.current.lastExplain).toBe('cookie de sesion emitida');
  });

  it('logout() clears the user even if the request fails', async () => {
    stubBootstrap();
    const { result } = renderHook(() => useAuth(), { wrapper });
    await waitFor(() => expect(result.current.ready).toBe(true));

    apiMock.mockReset();
    apiMock.mockImplementation(async (path: string) => {
      if (path === '/api/auth/logout') throw new Error('network down');
      throw new Error(`unexpected path ${path}`);
    });

    await act(async () => {
      await result.current.logout().catch(() => undefined);
    });

    expect(result.current.user).toBeNull();
    expect(result.current.credential).toBeNull();
  });
});
