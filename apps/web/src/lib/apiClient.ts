/**
 * The app's single HTTP client, and where the UX difference between the two
 * modes lives.
 *
 * Session mode needs `credentials: "include"` and nothing else — the browser
 * sends and renews the cookie on its own. JWT mode needs everything below:
 * store the token, attach it, detect expiry, refresh, retry. That complexity
 * is the price of the user not noticing anything.
 */
import {
  AUTH_MODE_HEADER,
  CSRF_COOKIE,
  CSRF_HEADER,
  SERVED_BY_HEADER,
  type ApiErrorBody,
  type ApiErrorCode,
} from "@poc/shared";
import { API_URL, runtime } from "./runtime";
import { clearAccessToken, getAccessToken, setAccessToken } from "./tokenStore";
import { pushEvent } from "./eventLog";

const JWT_STRICT_HEADER = "x-jwt-strict";

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: ApiErrorCode,
    message: string,
    readonly explain?: string,
    readonly retryAfter?: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

function readCsrfCookie(): string | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.match(new RegExp(`(?:^|; )${CSRF_COOKIE}=([^;]*)`));
  return match?.[1] ? decodeURIComponent(match[1]) : null;
}

interface RequestOptions {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  body?: unknown;
  /** Set on the refresh call itself, so a failure cannot loop. */
  noRetry?: boolean;
  note?: string;
}

async function rawRequest(path: string, options: RequestOptions): Promise<Response> {
  const method = options.method ?? "GET";
  const headers: Record<string, string> = {
    [AUTH_MODE_HEADER]: runtime.mode,
  };

  if (options.body !== undefined) headers["Content-Type"] = "application/json";

  // Explicit per request, which is also why it is immune to CSRF: a foreign
  // site cannot set this header.
  if (runtime.mode === "jwt") {
    const token = getAccessToken();
    if (token) headers.Authorization = `Bearer ${token}`;
    if (runtime.jwtStrict) headers[JWT_STRICT_HEADER] = "1";
  }

  // Needed by session mode, and by /auth/refresh and /auth/logout in JWT mode,
  // since those do travel on a cookie.
  if (method !== "GET") {
    const csrf = readCsrfCookie();
    if (csrf) headers[CSRF_HEADER] = csrf;
  }

  try {
    return await fetch(`${API_URL}${path}`, {
      method,
      headers,
      credentials: "include",
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
  } catch {
    // The API is not running. Turned into an ApiError so the UI can say so
    // instead of hanging forever on a blank screen.
    pushEvent({
      method,
      path,
      status: 0,
      ok: false,
      mode: runtime.mode,
      servedBy: "-",
      note: "sin conexión con la API",
    });
    throw new ApiError(
      0,
      "network_error",
      "No se pudo conectar con la API.",
      "Levanta la infraestructura con `npm run infra:up`.",
    );
  }
}

/** Single-flight, so N simultaneous expiries do not trigger N refreshes. */
let refreshInFlight: Promise<boolean> | null = null;

async function refreshAccessToken(): Promise<boolean> {
  refreshInFlight ??= (async () => {
    try {
      const response = await rawRequest("/api/auth/refresh", { method: "POST", noRetry: true }).catch(
        () => null,
      );
      if (!response) return false;
      const servedBy = response.headers.get(SERVED_BY_HEADER) ?? "?";

      if (!response.ok) {
        pushEvent({
          method: "POST",
          path: "/api/auth/refresh",
          status: response.status,
          ok: false,
          mode: runtime.mode,
          servedBy,
          note: "refresh rechazado -> hay que volver a iniciar sesión",
        });
        clearAccessToken();
        return false;
      }

      const data = (await response.json()) as { accessToken: string };
      setAccessToken(data.accessToken);
      pushEvent({
        method: "POST",
        path: "/api/auth/refresh",
        status: 200,
        ok: true,
        mode: runtime.mode,
        servedBy,
        note: "refresh silencioso: token nuevo sin molestar al usuario",
      });
      return true;
    } finally {
      refreshInFlight = null;
    }
  })();

  return refreshInFlight;
}

export async function api<T>(path: string, options: RequestOptions = {}): Promise<T> {
  let response = await rawRequest(path, options);
  let servedBy = response.headers.get(SERVED_BY_HEADER) ?? "?";
  let note = options.note;

  if (response.status === 401 && runtime.mode === "jwt" && !options.noRetry) {
    const body = (await response.clone().json().catch(() => null)) as ApiErrorBody | null;

    if (body?.error === "token_expired") {
      pushEvent({
        method: options.method ?? "GET",
        path,
        status: 401,
        ok: false,
        mode: runtime.mode,
        servedBy,
        note: "access token expirado",
      });

      if (await refreshAccessToken()) {
        response = await rawRequest(path, { ...options, noRetry: true });
        servedBy = response.headers.get(SERVED_BY_HEADER) ?? "?";
        note = "reintento automático tras refresh";
      }
    }
  }

  const payload = (await response.json().catch(() => null)) as unknown;

  pushEvent({
    method: options.method ?? "GET",
    path,
    status: response.status,
    ok: response.ok,
    mode: runtime.mode,
    servedBy,
    dbReads: extractDbReads(payload),
    note,
  });

  if (!response.ok) {
    const error = (payload ?? {}) as ApiErrorBody;
    throw new ApiError(
      response.status,
      error.error ?? "internal_error",
      error.message ?? "Error de red",
      error.explain,
      error.retryAfter,
    );
  }

  return payload as T;
}

function extractDbReads(payload: unknown): number | undefined {
  if (payload && typeof payload === "object" && "credential" in payload) {
    const credential = (payload as { credential?: { dbReadsForAuth?: number } }).credential;
    return credential?.dbReadsForAuth;
  }
  return undefined;
}
