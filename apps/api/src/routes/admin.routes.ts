/**
 * Admin panel — blocking users.
 *
 * The hardest revocation case: a third party decides while the victim is using
 * the app. Sessions cut on the next request; JWT keeps working until the access
 * token expires. Both numbers come back in the response so the UI can show them.
 */
import { Router, type Request } from 'express';
import type { AdminUserRow } from '@poc/shared';
import { revokeEverywhere } from '../auth/revocation.ts';
import { audit } from '../domain/audit.ts';
import { listUsersForAdmin, setStatus } from '../domain/users.ts';
import { ApiError, asyncHandler } from '../http/errors.ts';
import { requireAuth, requireRole } from '../middleware/auth.ts';
import { requireCsrf } from '../middleware/csrf.ts';

export const adminRouter = Router();

// Authorization for the whole router, so any route added later is protected
// by default.
adminRouter.use(requireAuth, requireRole('admin'));

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Route params are user input too, and get validated like any body. */
function userIdParam(req: Request): string {
  const id = String(req.params.id ?? '');
  if (!UUID_RE.test(id)) throw ApiError.validation('Identificador de usuario invalido.');
  return id;
}

adminRouter.get(
  '/users',
  asyncHandler(async (_req, res) => {
    const rows = await listUsersForAdmin();
    const users: AdminUserRow[] = rows.map((u) => ({
      id: u.id,
      email: u.email,
      nombre: u.nombre,
      role: u.role,
      status: u.status,
      failedAttempts: u.failed_attempts,
      lockedUntil: u.locked_until ? u.locked_until.toISOString() : null,
      passwordChangedAt: u.password_changed_at.toISOString(),
      activeSessions: Number(u.active_sessions),
      tokenVersion: u.token_version,
    }));
    res.json({ users });
  }),
);

adminRouter.post(
  '/users/:id/block',
  requireCsrf,
  asyncHandler(async (req, res) => {
    const targetId = userIdParam(req);

    // Guards against locking the system out of its own administration.
    if (targetId === req.principal!.id) {
      throw ApiError.forbidden('No podes bloquear tu propia cuenta.');
    }

    await setStatus(targetId, 'blocked');
    const revocation = await revokeEverywhere(targetId, 'user_blocked');

    await audit(targetId, 'user_blocked', req.authMode, { by: req.principal!.email });

    res.json({
      ok: true,
      revocation,
      explain:
        'Sesiones revocadas al instante. Los access tokens JWT ya emitidos siguen siendo ' +
        `validos hasta ${revocation.jwt.effectiveInSeconds}s (o hasta el proximo refresh, que ` +
        'ya falla). Con "verificacion estricta" el corte es inmediato a cambio de una ' +
        'consulta a la base por request.',
    });
  }),
);

adminRouter.post(
  '/users/:id/unblock',
  requireCsrf,
  asyncHandler(async (req, res) => {
    const targetId = userIdParam(req);
    await setStatus(targetId, 'active');
    await audit(targetId, 'user_unblocked', req.authMode, { by: req.principal!.email });
    res.json({
      ok: true,
      explain:
        'La cuenta vuelve a estar activa, pero las credenciales revocadas NO reviven: el ' +
        'usuario tiene que iniciar sesion de nuevo.',
    });
  }),
);

/** Force a logout without blocking the account. */
adminRouter.post(
  '/users/:id/revoke-sessions',
  requireCsrf,
  asyncHandler(async (req, res) => {
    const targetId = userIdParam(req);
    const revocation = await revokeEverywhere(targetId, 'admin_forced_logout');
    await audit(targetId, 'sessions_revoked', req.authMode, { by: req.principal!.email });
    res.json({ ok: true, revocation });
  }),
);
