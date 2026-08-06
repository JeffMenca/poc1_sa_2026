/**
 * Observability endpoints that feed the panel projected during the
 * presentation. They exist to make the server-side state of each mode visible,
 * and would not belong in a real application.
 */
import { Router } from 'express';
import type { AuthStateSnapshot, AuditRow, DenylistRow, RefreshTokenRow, SessionRow } from '@poc/shared';
import { config } from '../config.ts';
import { query, queryOne } from '../db/pool.ts';
import { asyncHandler } from '../http/errors.ts';
import { requireAuth } from '../middleware/auth.ts';
import { SESSION_COOKIE } from '../http/cookies.ts';
import { fingerprint, hashToken } from '../security/tokens.ts';

export const stateRouter = Router();

stateRouter.get('/health', (_req, res) => {
  res.json({ ok: true, instance: config.instanceId, time: new Date().toISOString() });
});

stateRouter.get('/config', (_req, res) => {
  res.json({
    instance: config.instanceId,
    ttl: config.ttl,
    lockout: config.lockout,
  });
});

stateRouter.get(
  '/state',
  requireAuth,
  asyncHandler(async (req, res) => {
    const userId = req.principal!.id;
    const currentSessionHash = req.cookies?.[SESSION_COOKIE]
      ? hashToken(req.cookies[SESSION_COOKIE] as string)
      : null;

    const [sessionRows, totalSessions, user, refreshRows, denylistRows, auditRows] =
      await Promise.all([
        query<{
          id_hash: string;
          created_at: Date;
          last_seen_at: Date;
          idle_expires_at: Date;
          absolute_expires_at: Date;
          user_agent: string;
        }>(
          `SELECT id_hash, created_at, last_seen_at, idle_expires_at, absolute_expires_at, user_agent
             FROM sessions
            WHERE user_id = $1 AND revoked_at IS NULL
              AND idle_expires_at > now() AND absolute_expires_at > now()
            ORDER BY created_at DESC`,
          [userId],
        ),
        queryOne<{ count: string }>(
          `SELECT count(*) FROM sessions WHERE revoked_at IS NULL AND idle_expires_at > now()`,
        ),
        queryOne<{ token_version: number }>('SELECT token_version FROM users WHERE id = $1', [userId]),
        query<{
          id: string;
          family_id: string;
          created_at: Date;
          expires_at: Date;
          revoked_at: Date | null;
          reason: string | null;
        }>(
          `SELECT id, family_id, created_at, expires_at, revoked_at, reason
             FROM refresh_tokens
            WHERE user_id = $1
            ORDER BY created_at DESC
            LIMIT 8`,
          [userId],
        ),
        query<{ jti: string; reason: string; expires_at: Date }>(
          `SELECT jti, reason, expires_at FROM access_denylist
            WHERE user_id = $1 AND expires_at > now()
            ORDER BY revoked_at DESC`,
          [userId],
        ),
        query<{ id: string; event: string; mode: string | null; detail: Record<string, unknown>; at: Date }>(
          `SELECT id, event, mode, detail, at FROM audit_log
            WHERE user_id = $1 ORDER BY at DESC LIMIT 25`,
          [userId],
        ),
      ]);

    const sessions: SessionRow[] = sessionRows.map((s) => ({
      id: fingerprint(s.id_hash),
      createdAt: s.created_at.toISOString(),
      lastSeenAt: s.last_seen_at.toISOString(),
      idleExpiresAt: s.idle_expires_at.toISOString(),
      absoluteExpiresAt: s.absolute_expires_at.toISOString(),
      userAgent: s.user_agent.slice(0, 60),
      current: currentSessionHash === s.id_hash,
    }));

    const refreshTokens: RefreshTokenRow[] = refreshRows.map((r) => ({
      id: r.id.slice(0, 8),
      familyId: r.family_id.slice(0, 8),
      createdAt: r.created_at.toISOString(),
      expiresAt: r.expires_at.toISOString(),
      revokedAt: r.revoked_at ? r.revoked_at.toISOString() : null,
      reason: r.reason,
    }));

    const denylist: DenylistRow[] = denylistRows.map((d) => ({
      jti: d.jti.slice(0, 8),
      reason: d.reason,
      expiresAt: d.expires_at.toISOString(),
    }));

    const auditTrail: AuditRow[] = auditRows.map((a) => ({
      id: Number(a.id),
      event: a.event,
      mode: (a.mode as AuditRow['mode']) ?? null,
      detail: a.detail,
      at: a.at.toISOString(),
    }));

    const snapshot: AuthStateSnapshot = {
      servedBy: config.instanceId,
      serverTime: new Date().toISOString(),
      session: { active: sessions, totalRowsInDb: Number(totalSessions?.count ?? 0) },
      jwt: { tokenVersion: user?.token_version ?? 0, refreshTokens, denylist },
      audit: auditTrail,
    };

    res.json(snapshot);
  }),
);
