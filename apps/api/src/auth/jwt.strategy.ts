/**
 * JWT — state on the client.
 *
 * Validating costs no database read, so any instance holding the key can do it.
 * The trade-off: a signed token stays valid until its `exp` and cannot be
 * un-signed. Revoking earlier means storing state again — a denylist, or the
 * `token_version` counter — which is exactly what made JWT attractive.
 *
 * Shape used here is the industry default: short access token in memory plus a
 * long refresh token in an httpOnly cookie, rotated with reuse detection.
 */
import { randomUUID } from 'node:crypto';
import type { Request, Response } from 'express';
import { SignJWT, errors as joseErrors, jwtVerify } from 'jose';
import type { AuthMode, CredentialInfo, Role, UserStatus } from '@poc/shared';
import { JWT_AUDIENCE, JWT_ISSUER, config } from '../config.ts';
import { query, queryOne } from '../db/pool.ts';
import { ApiError } from '../http/errors.ts';
import {
  REFRESH_COOKIE,
  clearCsrfCookie,
  clearRefreshCookie,
  setCsrfCookie,
  setRefreshCookie,
} from '../http/cookies.ts';
import { generateOpaqueToken, hashToken } from '../security/tokens.ts';
import { audit } from '../domain/audit.ts';
import type { UserRow } from '../domain/users.ts';
import type {
  AuthStrategy,
  AuthenticatedContext,
  IssueResult,
  RevocationOutcome,
} from './strategy.ts';

const secretKey = new TextEncoder().encode(config.jwtSecret);

/**
 * Turns on revocation checks per request. A demo switch, not something a real
 * deployment would leave to the client: there you pick one policy and keep it.
 */
export const JWT_STRICT_HEADER = 'x-jwt-strict';

export interface AccessTokenClaims {
  sub: string;
  email: string;
  nombre: string;
  role: Role;
  status: UserStatus;
  /** Copy of the user's `token_version` at signing time. */
  tv: number;
  jti: string;
  iat: number;
  exp: number;
}

export async function signAccessToken(user: UserRow): Promise<{ token: string; jti: string }> {
  const jti = randomUUID();

  const token = await new SignJWT({
    email: user.email,
    nombre: user.nombre,
    role: user.role,
    status: user.status,
    tv: user.token_version,
  })
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setSubject(user.id)
    .setJti(jti)
    .setIssuedAt()
    .setIssuer(JWT_ISSUER)
    .setAudience(JWT_AUDIENCE)
    .setExpirationTime(`${config.ttl.accessToken}s`)
    .sign(secretKey);

  return { token, jti };
}

async function createRefreshToken(userId: string, familyId: string): Promise<string> {
  const token = generateOpaqueToken();
  await query(
    `INSERT INTO refresh_tokens (user_id, token_hash, family_id, expires_at)
     VALUES ($1, $2, $3, now() + make_interval(secs => $4))`,
    [userId, hashToken(token), familyId, config.ttl.refreshToken],
  );
  return token;
}

export const jwtStrategy: AuthStrategy = {
  mode: 'jwt' as AuthMode,

  async issue(user, _req, res): Promise<IssueResult> {
    const { token } = await signAccessToken(user);

    // A fresh family groups this device's rotation chain; on reuse the whole
    // family dies at once.
    const refresh = await createRefreshToken(user.id, randomUUID());
    setRefreshCookie(res, refresh);
    setCsrfCookie(res, generateOpaqueToken());

    return {
      accessToken: token,
      expiresIn: config.ttl.accessToken,
      explain:
        `Se firmo un JWT de ${config.ttl.accessToken}s (no se guardo en ninguna tabla) y ` +
        'se creo 1 refresh token en la base, entregado en cookie httpOnly.',
    };
  },

  async authenticate(req, _res): Promise<AuthenticatedContext> {
    const header = req.get('authorization');
    if (!header?.startsWith('Bearer ')) {
      throw ApiError.unauthenticated('No llego el header Authorization: Bearer.');
    }
    const token = header.slice('Bearer '.length).trim();

    let claims: AccessTokenClaims;
    try {
      // Pinning `algorithms` is mandatory: without it an attacker can send
      // alg "none" or swap RS256 for HS256 (algorithm confusion).
      const { payload } = await jwtVerify(token, secretKey, {
        algorithms: ['HS256'],
        issuer: JWT_ISSUER,
        audience: JWT_AUDIENCE,
        clockTolerance: 5,
      });
      claims = payload as unknown as AccessTokenClaims;
    } catch (error) {
      if (error instanceof joseErrors.JWTExpired) {
        // This code is what triggers the silent refresh on the client.
        throw new ApiError(
          401,
          'token_expired',
          'El token de acceso expiro.',
          `Vida util de ${config.ttl.accessToken}s cumplida. El cliente deberia pedir ` +
            '/auth/refresh y reintentar sin molestar al usuario.',
        );
      }
      throw ApiError.unauthenticated('Firma invalida o token manipulado.');
    }

    const credential: CredentialInfo = {
      kind: 'jwt-bearer',
      reference: claims.jti.slice(0, 8),
      issuedAt: new Date(claims.iat * 1000).toISOString(),
      expiresAt: new Date(claims.exp * 1000).toISOString(),
      secondsLeft: Math.max(0, claims.exp - Math.floor(Date.now() / 1000)),
      validation: 'stateless',
      dbReadsForAuth: 0,
    };

    // Strict mode: revocation becomes immediate, and the mode stops being
    // stateless. That trade-off is the centre of the whole comparison.
    if (req.get(JWT_STRICT_HEADER) === '1') {
      credential.validation = 'stateful';

      const row = await queryOne<{ token_version: number; status: UserStatus; denied: boolean }>(
        `SELECT u.token_version,
                u.status,
                EXISTS (SELECT 1 FROM access_denylist d WHERE d.jti = $2) AS denied
           FROM users u
          WHERE u.id = $1`,
        [claims.sub, claims.jti],
      );

      if (!row) throw ApiError.unauthenticated('El usuario del token ya no existe.');

      if (row.denied) {
        await audit(claims.sub, 'access_denied_revoked', 'jwt', { jti: claims.jti });
        throw new ApiError(
          401,
          'token_revoked',
          'Este token fue revocado.',
          'Su jti figura en `access_denylist`. Es la unica forma de matar un JWT antes ' +
            'de su exp, y obliga a guardar estado.',
        );
      }

      if (row.token_version !== claims.tv) {
        await audit(claims.sub, 'access_denied_stale_token', 'jwt', {
          tokenVersion: claims.tv,
          currentVersion: row.token_version,
        });
        throw new ApiError(
          401,
          'stale_token',
          'Tus credenciales cambiaron. Inicia sesion de nuevo.',
          `El token trae tv=${claims.tv} y el usuario ya va en tv=${row.token_version} ` +
            '(cambio de contrasena o bloqueo). Un solo contador invalida todos los tokens previos.',
        );
      }

      if (row.status === 'blocked') {
        throw new ApiError(403, 'account_blocked', 'Tu cuenta fue bloqueada.', undefined);
      }
    }

    return {
      // Outside strict mode this comes from the TOKEN, not the database: if an
      // admin changed the role ten seconds ago, the old one is still in force.
      principal: {
        id: claims.sub,
        email: claims.email,
        nombre: claims.nombre,
        role: claims.role,
        status: claims.status,
      },
      credential,
    };
  },

  async revokeCurrent(req, res, reason): Promise<RevocationOutcome> {
    const revoked: string[] = [];

    // The refresh token can be killed: it is in the database.
    const refresh = req.cookies?.[REFRESH_COOKIE] as string | undefined;
    if (refresh) {
      const row = await queryOne<{ family_id: string }>(
        `UPDATE refresh_tokens
            SET revoked_at = now(), reason = $2
          WHERE token_hash = $1 AND revoked_at IS NULL
          RETURNING family_id`,
        [hashToken(refresh), reason],
      );
      if (row) revoked.push(`refresh-family:${row.family_id.slice(0, 8)}`);
    }

    // The access token cannot — unless we remember it. Denylist rows are
    // short-lived (they expire with the token), but they are state all the same.
    const header = req.get('authorization');
    if (header?.startsWith('Bearer ')) {
      try {
        const { payload } = await jwtVerify(header.slice(7).trim(), secretKey, {
          algorithms: ['HS256'],
          issuer: JWT_ISSUER,
          audience: JWT_AUDIENCE,
        });
        const claims = payload as unknown as AccessTokenClaims;
        await query(
          `INSERT INTO access_denylist (jti, user_id, reason, expires_at)
           VALUES ($1, $2, $3, to_timestamp($4))
           ON CONFLICT (jti) DO NOTHING`,
          [claims.jti, claims.sub, reason, claims.exp],
        );
        revoked.push(`access-jti:${claims.jti.slice(0, 8)}`);
      } catch {
        // Already expired or invalid: nothing left to revoke.
      }
    }

    clearRefreshCookie(res);
    clearCsrfCookie(res);

    return {
      mode: 'jwt',
      revoked,
      effectiveInSeconds: config.ttl.accessToken,
      explain:
        'El refresh token quedo revocado, asi que la sesion no se puede renovar. Pero el ' +
        `access token ya emitido sigue siendo valido hasta ${config.ttl.accessToken}s. Para ` +
        'cortarlo ya hay que consultar la denylist en cada request.',
    };
  },

  async revokeAllForUser(userId, reason): Promise<RevocationOutcome> {
    const rows = await query<{ id: string }>(
      `UPDATE refresh_tokens
          SET revoked_at = now(), reason = $2
        WHERE user_id = $1 AND revoked_at IS NULL
        RETURNING id`,
      [userId, reason],
    );

    // Live access tokens cannot be listed — the server never stored them — so
    // the global cut is `users.token_version + 1`, applied by whoever changed
    // the password or blocked the account, and seen only by strict validation.
    const user = await queryOne<{ token_version: number }>(
      'SELECT token_version FROM users WHERE id = $1',
      [userId],
    );

    return {
      mode: 'jwt',
      revoked: [
        ...rows.map((r) => `refresh:${r.id.slice(0, 8)}`),
        `token_version -> ${user?.token_version ?? '?'}`,
      ],
      effectiveInSeconds: config.ttl.accessToken,
      explain:
        `Se revocaron ${rows.length} refresh token(s) y se subio token_version. Los access ` +
        'tokens ya emitidos no se pueden enumerar: mueren al vencer su TTL ' +
        `(${config.ttl.accessToken}s) o antes, con verificacion estricta.`,
    };
  },
};

export interface RotationResult {
  user: UserRow;
  accessToken: string;
  expiresIn: number;
  explain: string;
}

interface RefreshJoinRow {
  id: string;
  family_id: string;
  expires_at: Date;
  used_at: Date | null;
  revoked_at: Date | null;
  reason: string | null;
  user_id: string;
}

/**
 * Refresh rotation with reuse detection (OAuth 2.0 BCP / RFC 6819).
 *
 * Each refresh token is redeemed once. If an already-redeemed one shows up,
 * two copies are circulating: assume theft and kill the whole family.
 */
export async function rotateRefreshToken(req: Request, res: Response): Promise<RotationResult> {
  const presented = req.cookies?.[REFRESH_COOKIE] as string | undefined;
  if (!presented) {
    throw ApiError.unauthenticated('No hay refresh token: la sesion termino.');
  }

  const row = await queryOne<RefreshJoinRow>(
    `SELECT id, family_id, expires_at, used_at, revoked_at, reason, user_id
       FROM refresh_tokens WHERE token_hash = $1`,
    [hashToken(presented)],
  );

  if (!row) {
    clearRefreshCookie(res);
    throw new ApiError(401, 'token_revoked', 'Refresh token desconocido.');
  }

  // Already redeemed means possible theft. Revoked for any other reason
  // (logout, block, password change) is not an attack and must not be reported
  // as one.
  if (row.used_at) {
    await query(
      `UPDATE refresh_tokens
          SET revoked_at = now(), reason = 'reuse_detected'
        WHERE family_id = $1 AND revoked_at IS NULL`,
      [row.family_id],
    );
    await audit(row.user_id, 'refresh_reuse_detected', 'jwt', { family: row.family_id });
    clearRefreshCookie(res);
    throw new ApiError(
      401,
      'token_revoked',
      'Se detecto un uso sospechoso de tu sesion. Volve a iniciar sesion.',
      'Llego un refresh token ya canjeado: hay dos copias circulando. Se revoco la ' +
        'familia completa para cortar al posible atacante.',
    );
  }

  if (row.revoked_at) {
    clearRefreshCookie(res);
    throw new ApiError(
      401,
      'token_revoked',
      'Tu sesion fue cerrada. Inicia sesion de nuevo.',
      `El refresh token esta revocado (motivo: ${row.reason ?? 'n/d'}). Este es el punto ` +
        'donde una revocacion global se hace efectiva en modo JWT.',
    );
  }

  if (row.expires_at.getTime() <= Date.now()) {
    clearRefreshCookie(res);
    throw new ApiError(
      401,
      'session_expired',
      'Tu sesion expiro.',
      `El refresh token vivio ${config.ttl.refreshToken}s. Aca si hay que volver a autenticarse.`,
    );
  }

  const user = await queryOne<UserRow>('SELECT * FROM users WHERE id = $1', [row.user_id]);
  if (!user) throw ApiError.unauthenticated('El usuario ya no existe.');

  // The refresh is JWT's natural checkpoint: even with a stateless access
  // token, real user state is re-read once per minute here.
  if (user.status === 'blocked') {
    await query(
      `UPDATE refresh_tokens SET revoked_at = now(), reason = 'user_blocked'
        WHERE family_id = $1 AND revoked_at IS NULL`,
      [row.family_id],
    );
    clearRefreshCookie(res);
    throw new ApiError(
      403,
      'account_blocked',
      'Tu cuenta fue bloqueada.',
      'El refresh es el punto donde JWT vuelve a consultar el estado real del usuario.',
    );
  }

  await query(
    `UPDATE refresh_tokens SET used_at = now(), revoked_at = now(), reason = 'rotated' WHERE id = $1`,
    [row.id],
  );
  const nextRefresh = await createRefreshToken(user.id, row.family_id);
  setRefreshCookie(res, nextRefresh);

  const { token } = await signAccessToken(user);
  await audit(user.id, 'access_token_refreshed', 'jwt', { family: row.family_id });

  return {
    user,
    accessToken: token,
    expiresIn: config.ttl.accessToken,
    explain:
      'Refresh rotado (el anterior quedo invalido) y nuevo access token firmado con ' +
      `token_version=${user.token_version}. El usuario no vio nada: la UI reintento sola.`,
  };
}

/** Keeps the denylist from growing: rows are useless once the token expires. */
export async function purgeExpiredJwtState(): Promise<void> {
  await query('DELETE FROM access_denylist WHERE expires_at < now()');
  await query(`DELETE FROM refresh_tokens WHERE expires_at < now() - interval '1 day'`);
}
