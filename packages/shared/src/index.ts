/**
 * Contract shared by `apps/api` and `apps/web`.
 *
 * Everything in the app is identical in both modes. Only the issuing,
 * validation and revocation of the credential changes — see `AuthMode`.
 */

// ---------------------------------------------------------------------------
// Authentication mode
// ---------------------------------------------------------------------------

/**
 * - `session`: the server keeps the state (table `sessions`); the client only
 *   holds an opaque identifier in an httpOnly cookie.
 * - `jwt`: the server keeps no access-token state; everything travels signed
 *   inside the token.
 */
export type AuthMode = 'session' | 'jwt';

export const AUTH_MODES: readonly AuthMode[] = ['session', 'jwt'] as const;

export function isAuthMode(value: unknown): value is AuthMode {
  return value === 'session' || value === 'jwt';
}

export const AUTH_MODE_HEADER = 'x-auth-mode';
/** Names the API instance that answered — used for the load-balancing demo. */
export const SERVED_BY_HEADER = 'x-served-by';
/** Double-submit CSRF pair. The cookie is the only one that is not httpOnly. */
export const CSRF_HEADER = 'x-csrf-token';
export const CSRF_COOKIE = 'poc_csrf';

/**
 * Where the client keeps the access token in JWT mode. A second switch in the
 * UI, to show why `localStorage` is exposed to XSS and memory is not.
 */
export type TokenStorage = 'memory' | 'localStorage';

// ---------------------------------------------------------------------------
// Domain
// ---------------------------------------------------------------------------

export type Role = 'admin' | 'usuario';
export type UserStatus = 'active' | 'blocked';

export interface PublicUser {
  id: string;
  email: string;
  nombre: string;
  role: Role;
  status: UserStatus;
}

export interface AdminUserRow extends PublicUser {
  failedAttempts: number;
  lockedUntil: string | null;
  passwordChangedAt: string;
  /** Live rows in `sessions`; always 0 for users who only ever used JWT. */
  activeSessions: number;
  /** Bumping it invalidates every JWT issued before. */
  tokenVersion: number;
}

// ---------------------------------------------------------------------------
// Authentication responses
// ---------------------------------------------------------------------------

export interface LoginResponse {
  mode: AuthMode;
  user: PublicUser;
  /** JWT mode only; in session mode the credential travels as a cookie. */
  accessToken?: string;
  expiresIn: number;
  /** Short explanation of what just happened, rendered in the UI. */
  explain: string;
}

export interface MeResponse {
  mode: AuthMode;
  user: PublicUser;
  credential: CredentialInfo;
}

export interface CredentialInfo {
  kind: 'session-cookie' | 'jwt-bearer';
  /** Truncated session id or JWT `jti`: identifies it without exposing it. */
  reference: string;
  issuedAt: string;
  expiresAt: string;
  secondsLeft: number;
  /** `stateful` hit the database to validate; `stateless` only checked a signature. */
  validation: 'stateful' | 'stateless';
  dbReadsForAuth: number;
}

export interface RefreshResponse {
  accessToken: string;
  expiresIn: number;
  explain: string;
}

// ---------------------------------------------------------------------------
// Observability panel — what gets projected during the presentation
// ---------------------------------------------------------------------------

export interface AuthStateSnapshot {
  servedBy: string;
  serverTime: string;
  session: {
    active: SessionRow[];
    /** Session rows across every account, not just the current user. */
    totalRowsInDb: number;
  };
  jwt: {
    tokenVersion: number;
    /** The only state JWT needs in order to be revocable. */
    refreshTokens: RefreshTokenRow[];
    /** Access tokens killed before their natural expiry. */
    denylist: DenylistRow[];
  };
  audit: AuditRow[];
}

export interface SessionRow {
  id: string;
  createdAt: string;
  lastSeenAt: string;
  idleExpiresAt: string;
  absoluteExpiresAt: string;
  userAgent: string;
  current: boolean;
}

export interface RefreshTokenRow {
  id: string;
  familyId: string;
  createdAt: string;
  expiresAt: string;
  revokedAt: string | null;
  reason: string | null;
}

export interface DenylistRow {
  jti: string;
  reason: string;
  expiresAt: string;
}

export interface AuditRow {
  id: number;
  event: string;
  detail: Record<string, unknown>;
  mode: AuthMode | null;
  at: string;
}

// ---------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------

/** The client picks its UX from the code: `token_expired` triggers a silent refresh. */
export type ApiErrorCode =
  | 'invalid_credentials'
  | 'account_blocked'
  | 'account_locked'
  | 'unauthenticated'
  | 'token_expired'
  | 'session_expired'
  | 'session_revoked'
  | 'token_revoked'
  | 'stale_token'
  | 'forbidden'
  | 'csrf_failed'
  | 'rate_limited'
  | 'validation_error'
  | 'not_found'
  | 'internal_error'
  /** The browser could not reach the API at all; not returned by the server. */
  | 'network_error';

export interface ApiErrorBody {
  error: ApiErrorCode;
  message: string;
  /** Teaching aid for this POC; a real API would not expose it. */
  explain?: string;
  retryAfter?: number;
}
