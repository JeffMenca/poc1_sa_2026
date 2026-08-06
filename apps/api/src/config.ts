/**
 * Environment configuration.
 *
 * TTLs are deliberately short so expiry and refresh can be demonstrated live.
 */

function num(name: string, fallback: number): number {
  const raw = process.env[name];
  const parsed = raw ? Number(raw) : NaN;
  return Number.isFinite(parsed) ? parsed : fallback;
}

function required(name: string, fallback?: string): string {
  const value = process.env[name] ?? fallback;
  if (!value) throw new Error(`Missing environment variable ${name}`);
  return value;
}

export const config = {
  /** Identifies the instance (api-1 / api-2) in headers, logs and UI. */
  instanceId: process.env.INSTANCE_ID ?? 'api-local',
  port: num('PORT', 4000),
  isProduction: process.env.NODE_ENV === 'production',

  databaseUrl: required('DATABASE_URL', 'postgres://poc:poc_password_dev@localhost:5433/poc_auth'),
  webOrigin: process.env.WEB_ORIGIN ?? 'http://localhost:3000',

  /**
   * HS256 is symmetric: whoever holds this can sign, not just verify. With
   * several consuming services you would use RS256/EdDSA instead.
   */
  jwtSecret: required('JWT_SECRET', 'dev-only-jwt-secret-change-in-production-0123456789abcdef'),

  /**
   * Pepper for session-id hashes. It lives outside the database, so a dump of
   * `sessions` is not enough to rebuild a valid cookie.
   */
  sessionPepper: required('SESSION_PEPPER', 'dev-only-session-pepper-change-in-production-abcdef'),

  ttl: {
    /** Also the revocation window for JWT mode. */
    accessToken: num('ACCESS_TOKEN_TTL', 60),
    refreshToken: num('REFRESH_TOKEN_TTL', 30 * 60),
    /** Renewed on every request. */
    sessionIdle: num('SESSION_IDLE_TTL', 5 * 60),
    /** Never renewed. */
    sessionAbsolute: num('SESSION_ABSOLUTE_TTL', 30 * 60),
    passwordReset: num('PASSWORD_RESET_TTL', 15 * 60),
  },

  lockout: {
    maxFailedAttempts: num('MAX_FAILED_ATTEMPTS', 5),
    seconds: num('LOCKOUT_SECONDS', 120),
  },

  /**
   * Loosened for the demo: logging in repeatedly from one machine is normal
   * during a presentation. Production would use ~5-10 logins/min per IP.
   */
  rateLimit: {
    windowSeconds: num('RATE_LIMIT_WINDOW', 60),
    login: num('RATE_LIMIT_LOGIN', 40),
    forgot: num('RATE_LIMIT_FORGOT', 20),
    reset: num('RATE_LIMIT_RESET', 20),
    refresh: num('RATE_LIMIT_REFRESH', 120),
  },
} as const;

export const JWT_ISSUER = 'poc-auth-api';
export const JWT_AUDIENCE = 'poc-auth-web';
