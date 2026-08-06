/**
 * SESSION-BASED — state on the server.
 *
 * The server is the single source of truth, so revoking is an UPDATE and takes
 * effect on the next request. The cost is at least one read per request against
 * a store that must be SHARED across instances (Postgres here, Redis in
 * production) for horizontal scaling to work.
 */
import type { Request, Response } from 'express';
import type { AuthMode, CredentialInfo } from '@poc/shared';
import { config } from '../config.ts';
import { query, queryOne } from '../db/pool.ts';
import { ApiError } from '../http/errors.ts';
import {
  SESSION_COOKIE,
  clearCsrfCookie,
  clearSessionCookie,
  setCsrfCookie,
  setSessionCookie,
} from '../http/cookies.ts';
import { fingerprint, generateOpaqueToken, hashToken } from '../security/tokens.ts';
import { audit } from '../domain/audit.ts';
import type { UserRow } from '../domain/users.ts';
import { toPublicUser } from '../domain/users.ts';
import type {
  AuthStrategy,
  AuthenticatedContext,
  IssueResult,
  RevocationOutcome,
} from './strategy.ts';

const RENEWAL_THROTTLE_SECONDS = 5;

interface SessionJoinRow {
  id_hash: string;
  created_at: Date;
  last_seen_at: Date;
  idle_expires_at: Date;
  absolute_expires_at: Date;
  revoked_at: Date | null;
  revoked_reason: string | null;
  u_id: string;
  u_email: string;
  u_nombre: string;
  u_role: UserRow['role'];
  u_status: UserRow['status'];
}

export const sessionStrategy: AuthStrategy = {
  mode: 'session' as AuthMode,

  async issue(user, req, res): Promise<IssueResult> {
    // Opaque identifier: it carries neither the user id nor the role, so it
    // cannot be tampered with or read client-side.
    const sid = generateOpaqueToken();

    await query(
      `INSERT INTO sessions
         (id_hash, user_id, idle_expires_at, absolute_expires_at, user_agent, ip)
       VALUES ($1, $2, now() + make_interval(secs => $3), now() + make_interval(secs => $4), $5, $6)`,
      [
        hashToken(sid),
        user.id,
        config.ttl.sessionIdle,
        config.ttl.sessionAbsolute,
        req.get('user-agent') ?? '',
        req.ip ?? '',
      ],
    );

    setSessionCookie(res, sid);
    // The browser sends the session cookie automatically, so CSRF applies.
    setCsrfCookie(res, generateOpaqueToken());

    return {
      expiresIn: config.ttl.sessionIdle,
      explain:
        'Se creo 1 fila en la tabla "sessions" y se envio una cookie httpOnly. ' +
        'El navegador la adjunta solo; el JS de la pagina no puede leerla.',
    };
  },

  async authenticate(req, res): Promise<AuthenticatedContext> {
    const sid = req.cookies?.[SESSION_COOKIE] as string | undefined;
    if (!sid) {
      throw ApiError.unauthenticated('No llego la cookie de sesion.');
    }

    // The one read JWT mode saves. Session and user come together.
    const row = await queryOne<SessionJoinRow>(
      `SELECT s.id_hash, s.created_at, s.last_seen_at, s.idle_expires_at,
              s.absolute_expires_at, s.revoked_at, s.revoked_reason,
              u.id AS u_id, u.email AS u_email, u.nombre AS u_nombre,
              u.role AS u_role, u.status AS u_status
         FROM sessions s
         JOIN users u ON u.id = s.user_id
        WHERE s.id_hash = $1`,
      [hashToken(sid)],
    );

    if (!row) {
      clearSessionCookie(res);
      throw ApiError.unauthenticated('La cookie no corresponde a ninguna sesion.');
    }

    if (row.revoked_at) {
      clearSessionCookie(res);
      throw new ApiError(
        401,
        'session_revoked',
        'Tu sesion fue cerrada.',
        `La fila existe pero tiene revoked_at (motivo: ${row.revoked_reason ?? 'n/d'}). ` +
          'Revocar fue un UPDATE y se aplico en la primera request siguiente.',
      );
    }

    if (row.idle_expires_at.getTime() <= Date.now()) {
      clearSessionCookie(res);
      await audit(row.u_id, 'session_expired_idle', 'session', {
        session: fingerprint(row.id_hash),
      });
      throw new ApiError(
        401,
        'session_expired',
        'Tu sesion expiro por inactividad.',
        `Pasaron mas de ${config.ttl.sessionIdle}s sin actividad. La ventana se renovaba en cada request.`,
      );
    }

    // The absolute limit is never renewed: it bounds the damage of a stolen cookie.
    if (row.absolute_expires_at.getTime() <= Date.now()) {
      clearSessionCookie(res);
      await audit(row.u_id, 'session_expired_absolute', 'session', {
        session: fingerprint(row.id_hash),
      });
      throw new ApiError(
        401,
        'session_expired',
        'Tu sesion alcanzo su duracion maxima.',
        `Limite absoluto de ${config.ttl.sessionAbsolute}s. Aunque un atacante mantenga ` +
          'la cookie "activa", muere igual.',
      );
    }

    // Read fresh from the database on every request — this is why blocking a
    // user takes effect immediately in this mode.
    if (row.u_status === 'blocked') {
      throw new ApiError(
        403,
        'account_blocked',
        'Tu cuenta fue bloqueada por un administrador.',
        'El estado del usuario se lee de la base en cada request, no de la credencial.',
      );
    }

    // Sliding expiration, throttled so a GET does not become an UPDATE. That
    // write amplification is the real cost of sessions at scale.
    const secondsSinceLastSeen = (Date.now() - row.last_seen_at.getTime()) / 1000;
    let idleExpiresAt = row.idle_expires_at;
    if (secondsSinceLastSeen > RENEWAL_THROTTLE_SECONDS) {
      const updated = await queryOne<{ idle_expires_at: Date }>(
        `UPDATE sessions
            SET last_seen_at = now(),
                idle_expires_at = now() + make_interval(secs => $2)
          WHERE id_hash = $1
          RETURNING idle_expires_at`,
        [row.id_hash, config.ttl.sessionIdle],
      );
      if (updated) idleExpiresAt = updated.idle_expires_at;
    }

    const credential: CredentialInfo = {
      kind: 'session-cookie',
      reference: fingerprint(row.id_hash),
      issuedAt: row.created_at.toISOString(),
      expiresAt: idleExpiresAt.toISOString(),
      secondsLeft: Math.max(0, Math.round((idleExpiresAt.getTime() - Date.now()) / 1000)),
      validation: 'stateful',
      dbReadsForAuth: 0, // filled in by the middleware from the real counter
    };

    return {
      principal: toPublicUser({
        id: row.u_id,
        email: row.u_email,
        nombre: row.u_nombre,
        role: row.u_role,
        status: row.u_status,
      } as UserRow),
      credential,
    };
  },

  async revokeCurrent(req, res, reason): Promise<RevocationOutcome> {
    const sid = req.cookies?.[SESSION_COOKIE] as string | undefined;
    const revoked: string[] = [];

    if (sid) {
      const row = await queryOne<{ id_hash: string }>(
        `UPDATE sessions
            SET revoked_at = now(), revoked_reason = $2
          WHERE id_hash = $1 AND revoked_at IS NULL
          RETURNING id_hash`,
        [hashToken(sid), reason],
      );
      if (row) revoked.push(`session:${fingerprint(row.id_hash)}`);
    }

    clearSessionCookie(res);
    clearCsrfCookie(res);

    return {
      mode: 'session',
      revoked,
      effectiveInSeconds: 0,
      explain:
        'UPDATE de una fila + borrado de la cookie. La credencial deja de servir en la ' +
        'siguiente request, sin ventana de gracia. Las otras sesiones del mismo usuario ' +
        'siguen vivas.',
    };
  },

  async revokeAllForUser(userId, reason): Promise<RevocationOutcome> {
    const rows = await query<{ id_hash: string }>(
      `UPDATE sessions
          SET revoked_at = now(), revoked_reason = $2
        WHERE user_id = $1 AND revoked_at IS NULL
        RETURNING id_hash`,
      [userId, reason],
    );

    return {
      mode: 'session',
      revoked: rows.map((r) => `session:${fingerprint(r.id_hash)}`),
      effectiveInSeconds: 0,
      explain:
        `Un solo UPDATE revoco ${rows.length} sesion(es). Es la ventaja estructural del ` +
        'estado en servidor: existe una lista de credenciales vivas y se puede recorrer.',
    };
  },
};
