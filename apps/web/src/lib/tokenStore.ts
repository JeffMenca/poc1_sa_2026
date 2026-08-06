/**
 * Access-token storage (JWT mode only) — the sharpest security difference in
 * the comparison.
 *
 * In session mode the credential is an httpOnly cookie that JavaScript cannot
 * read. A JWT has to reach the `Authorization` header, so JavaScript does see
 * it, and where it is kept matters:
 *
 *   localStorage  survives reloads, and one injected `getItem` exfiltrates a
 *                 token that works outside the victim's browser.
 *   memory        lost on reload and recovered through the httpOnly refresh
 *                 cookie. XSS can use the session but cannot take anything
 *                 durable. This is the recommended option.
 */
import { runtime } from "./runtime";

const LS_KEY = "poc.accessToken";

let inMemoryToken: string | null = null;

export function setAccessToken(token: string | null): void {
  inMemoryToken = token;

  if (typeof window === "undefined") return;
  if (runtime.tokenStorage === "localStorage" && token) {
    window.localStorage.setItem(LS_KEY, token);
  } else {
    window.localStorage.removeItem(LS_KEY);
  }
}

export function getAccessToken(): string | null {
  if (inMemoryToken) return inMemoryToken;
  if (typeof window === "undefined") return null;
  if (runtime.tokenStorage !== "localStorage") return null;
  inMemoryToken = window.localStorage.getItem(LS_KEY);
  return inMemoryToken;
}

export function clearAccessToken(): void {
  inMemoryToken = null;
  if (typeof window !== "undefined") window.localStorage.removeItem(LS_KEY);
}

/**
 * Decodes the payload for display. A JWT is signed, not encrypted: anyone
 * holding it can read it, which is why nothing sensitive goes inside. Only the
 * server's signature check counts as validation.
 */
export function decodeJwtPayload(token: string): Record<string, unknown> | null {
  try {
    const payload = token.split(".")[1];
    if (!payload) return null;
    const json = atob(payload.replace(/-/g, "+").replace(/_/g, "/"));
    return JSON.parse(json) as Record<string, unknown>;
  } catch {
    return null;
  }
}
