/**
 * Client preferences that affect every request.
 *
 * They live outside React because the HTTP client needs them inside
 * interceptors, where hooks are not available. Only `AuthProvider` writes them.
 */
import type { AuthMode, TokenStorage } from "@poc/shared";

export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8080";

const MODE_KEY = "poc.authMode";
const STORAGE_KEY = "poc.tokenStorage";
const STRICT_KEY = "poc.jwtStrict";

export interface Runtime {
  mode: AuthMode;
  tokenStorage: TokenStorage;
  /** Asks the server to check revocation on every request; JWT stops being stateless. */
  jwtStrict: boolean;
}

export const runtime: Runtime = {
  mode: "session",
  tokenStorage: "memory",
  jwtStrict: false,
};

export function loadRuntime(): Runtime {
  if (typeof window === "undefined") return runtime;
  const mode = window.localStorage.getItem(MODE_KEY);
  const storage = window.localStorage.getItem(STORAGE_KEY);
  runtime.mode = mode === "jwt" ? "jwt" : "session";
  runtime.tokenStorage = storage === "localStorage" ? "localStorage" : "memory";
  runtime.jwtStrict = window.localStorage.getItem(STRICT_KEY) === "1";
  return runtime;
}

export function persistRuntime(next: Partial<Runtime>): Runtime {
  Object.assign(runtime, next);
  if (typeof window !== "undefined") {
    window.localStorage.setItem(MODE_KEY, runtime.mode);
    window.localStorage.setItem(STORAGE_KEY, runtime.tokenStorage);
    window.localStorage.setItem(STRICT_KEY, runtime.jwtStrict ? "1" : "0");
  }
  return runtime;
}
