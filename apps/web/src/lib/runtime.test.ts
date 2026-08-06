import { beforeEach, describe, expect, it } from 'vitest';

beforeEach(() => {
  window.localStorage.clear();
});

describe('runtime defaults', () => {
  it('defaults to session mode, memory storage and non-strict jwt', async () => {
    const { runtime } = await import('./runtime');
    expect(runtime.mode).toBe('session');
    expect(runtime.tokenStorage).toBe('memory');
    expect(runtime.jwtStrict).toBe(false);
  });
});

describe('loadRuntime', () => {
  it('reads persisted values from localStorage', async () => {
    window.localStorage.setItem('poc.authMode', 'jwt');
    window.localStorage.setItem('poc.tokenStorage', 'localStorage');
    window.localStorage.setItem('poc.jwtStrict', '1');

    const { loadRuntime } = await import('./runtime');
    const runtime = loadRuntime();

    expect(runtime.mode).toBe('jwt');
    expect(runtime.tokenStorage).toBe('localStorage');
    expect(runtime.jwtStrict).toBe(true);
  });

  it('falls back to session/memory/false for unknown or missing values', async () => {
    window.localStorage.setItem('poc.authMode', 'something-else');

    const { loadRuntime } = await import('./runtime');
    const runtime = loadRuntime();

    expect(runtime.mode).toBe('session');
    expect(runtime.tokenStorage).toBe('memory');
    expect(runtime.jwtStrict).toBe(false);
  });
});

describe('persistRuntime', () => {
  it('merges the given fields into the shared runtime object and persists them', async () => {
    const { persistRuntime, runtime } = await import('./runtime');

    const result = persistRuntime({ mode: 'jwt', jwtStrict: true });

    expect(result).toBe(runtime);
    expect(runtime.mode).toBe('jwt');
    expect(runtime.jwtStrict).toBe(true);
    expect(window.localStorage.getItem('poc.authMode')).toBe('jwt');
    expect(window.localStorage.getItem('poc.jwtStrict')).toBe('1');
  });

  it('writes "0" for jwtStrict when disabled', async () => {
    const { persistRuntime } = await import('./runtime');
    persistRuntime({ jwtStrict: false });
    expect(window.localStorage.getItem('poc.jwtStrict')).toBe('0');
  });
});
