"use client";

/**
 * Application authentication state.
 *
 * The client-side half of the switch: it exposes `mode` and `setMode`, and no
 * other component asks how authentication works. Everything mode-specific is
 * confined to `apiClient.ts` and to the backend strategies.
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type {
  AuthMode,
  CredentialInfo,
  LoginResponse,
  MeResponse,
  PublicUser,
  TokenStorage,
} from "@poc/shared";
import { ApiError, api } from "./apiClient";
import { pushEvent } from "./eventLog";
import { loadRuntime, persistRuntime, runtime } from "./runtime";
import { clearAccessToken, setAccessToken } from "./tokenStore";

interface AuthContextValue {
  ready: boolean;
  /** false when the API could not be reached at all. */
  apiEnLinea: boolean;
  user: PublicUser | null;
  credential: CredentialInfo | null;
  mode: AuthMode;
  tokenStorage: TokenStorage;
  jwtStrict: boolean;
  lastExplain: string;

  login(email: string, password: string): Promise<PublicUser>;
  logout(): Promise<void>;
  logoutAll(): Promise<void>;
  refresh(): Promise<PublicUser | null>;
  setMode(mode: AuthMode): Promise<void>;
  setTokenStorage(storage: TokenStorage): void;
  setJwtStrict(strict: boolean): void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [apiEnLinea, setApiEnLinea] = useState(true);
  const [user, setUser] = useState<PublicUser | null>(null);
  const [credential, setCredential] = useState<CredentialInfo | null>(null);
  const [mode, setModeState] = useState<AuthMode>("session");
  const [tokenStorage, setTokenStorageState] = useState<TokenStorage>("memory");
  const [jwtStrict, setJwtStrictState] = useState(false);
  const [lastExplain, setLastExplain] = useState("");
  const bootstrapped = useRef(false);

  /** Returns null when there is no valid credential. */
  const refresh = useCallback(async (): Promise<PublicUser | null> => {
    try {
      const me = await api<MeResponse>("/api/auth/me");
      setUser(me.user);
      setCredential(me.credential);
      return me.user;
    } catch (error) {
      if (error instanceof ApiError) {
        if (error.code === "network_error") setApiEnLinea(false);
        setUser(null);
        setCredential(null);
        return null;
      }
      throw error;
    }
  }, []);

  useEffect(() => {
    if (bootstrapped.current) return;
    bootstrapped.current = true;

    const current = loadRuntime();
    setModeState(current.mode);
    setTokenStorageState(current.tokenStorage);
    setJwtStrictState(current.jwtStrict);

    void (async () => {
      // Seeds the CSRF token needed by the first POST, the login itself.
      await api("/api/auth/csrf").catch(() => null);

      // On reload the in-memory token is gone; the httpOnly refresh cookie
      // brings the session back without asking the user anything. That extra
      // round trip is the cost of not using localStorage.
      if (current.mode === "jwt" && current.tokenStorage === "memory") {
        pushEvent({
          method: "POST",
          path: "/api/auth/refresh",
          status: 0,
          ok: true,
          mode: current.mode,
          servedBy: "-",
          note: "recarga de pagina: el token en memoria se perdio, se rehidrata con la cookie",
        });
        try {
          const data = await api<{ accessToken: string }>("/api/auth/refresh", {
            method: "POST",
            noRetry: true,
          });
          setAccessToken(data.accessToken);
        } catch {
          /* no valid refresh: stay logged out */
        }
      }

      await refresh().catch(() => null);
      setReady(true);
    })();
  }, [refresh]);

  const login = useCallback(async (email: string, password: string) => {
    const data = await api<LoginResponse>("/api/auth/login", {
      method: "POST",
      body: { email, password },
    });

    // The only mode-specific branch in the whole frontend. Session mode has
    // nothing to store: the cookie already arrived.
    if (data.accessToken) setAccessToken(data.accessToken);

    setUser(data.user);
    setLastExplain(data.explain);
    await refresh();
    return data.user;
  }, [refresh]);

  const logout = useCallback(async () => {
    try {
      const outcome = await api<{ explain: string }>("/api/auth/logout", { method: "POST" });
      setLastExplain(outcome.explain);
    } finally {
      clearAccessToken();
      setUser(null);
      setCredential(null);
    }
  }, []);

  const logoutAll = useCallback(async () => {
    try {
      await api("/api/auth/logout-all", { method: "POST" });
    } finally {
      clearAccessToken();
      setUser(null);
      setCredential(null);
    }
  }, []);

  /**
   * Switching modes drops the current credential: a session cookie is not a
   * bearer token and vice versa. The old one is closed first so no orphan rows
   * are left behind in the database.
   */
  const setMode = useCallback(
    async (next: AuthMode) => {
      if (runtime.mode !== next && user) {
        await logout().catch(() => undefined);
      }
      persistRuntime({ mode: next });
      clearAccessToken();
      setModeState(next);
      setUser(null);
      setCredential(null);
    },
    [user, logout],
  );

  const setTokenStorage = useCallback((next: TokenStorage) => {
    persistRuntime({ tokenStorage: next });
    setTokenStorageState(next);
  }, []);

  const setJwtStrict = useCallback((next: boolean) => {
    persistRuntime({ jwtStrict: next });
    setJwtStrictState(next);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      ready,
      apiEnLinea,
      user,
      credential,
      mode,
      tokenStorage,
      jwtStrict,
      lastExplain,
      login,
      logout,
      logoutAll,
      refresh,
      setMode,
      setTokenStorage,
      setJwtStrict,
    }),
    [
      ready,
      apiEnLinea,
      user,
      credential,
      mode,
      tokenStorage,
      jwtStrict,
      lastExplain,
      login,
      logout,
      logoutAll,
      refresh,
      setMode,
      setTokenStorage,
      setJwtStrict,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth debe usarse dentro de <AuthProvider>");
  return context;
}

export { runtime };
