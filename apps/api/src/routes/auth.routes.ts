/**
 * Authentication routes.
 *
 * Every route is mode-agnostic: it asks `getStrategy(req.authMode)` and lets
 * the strategy decide. /refresh is the only JWT-specific endpoint.
 */
import { Router } from 'express';
import { z } from 'zod';
import type { LoginResponse, MeResponse, RefreshResponse } from '@poc/shared';
import { config } from '../config.ts';
import { getStrategy } from '../auth/index.ts';
import { rotateRefreshToken } from '../auth/jwt.strategy.ts';
import { revokeEverywhere } from '../auth/revocation.ts';
import { query, queryOne } from '../db/pool.ts';
import { ApiError, asyncHandler } from '../http/errors.ts';
import { setCsrfCookie } from '../http/cookies.ts';
import { requireAuth } from '../middleware/auth.ts';
import { requireCsrf } from '../middleware/csrf.ts';
import { rateLimit } from '../middleware/rateLimit.ts';
import {
  clearFailedAttempts,
  findByEmail,
  findById,
  isTemporarilyLocked,
  registerFailedAttempt,
  secondsUntilUnlock,
  toPublicUser,
  updatePassword,
} from '../domain/users.ts';
import { audit } from '../domain/audit.ts';
import {
  fakeVerifyToEqualizeTiming,
  validatePasswordPolicy,
  verifyPassword,
} from '../security/password.ts';
import { generateOpaqueToken, hashToken } from '../security/tokens.ts';

export const authRouter = Router();

const loginSchema = z.object({
  email: z.string().email('Correo invalido').max(200),
  password: z.string().min(1, 'Ingresa tu contrasena').max(200),
});

const emailSchema = z.object({ email: z.string().email().max(200) });

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(200),
  newPassword: z.string().min(1).max(200),
});

const resetSchema = z.object({
  token: z.string().min(10).max(200),
  newPassword: z.string().min(1).max(200),
});

function parse<T>(schema: z.ZodType<T>, body: unknown): T {
  const result = schema.safeParse(body);
  if (!result.success) {
    throw ApiError.validation(result.error.issues[0]?.message ?? 'Datos invalidos.');
  }
  return result.data;
}

/** Seeds the CSRF token so the first POST — the login itself — can be sent. */
authRouter.get('/csrf', (_req, res) => {
  const token = generateOpaqueToken();
  setCsrfCookie(res, token);
  res.json({ csrfToken: token });
});

authRouter.post(
  '/login',
  rateLimit({ windowSeconds: config.rateLimit.windowSeconds, max: config.rateLimit.login, key: 'login' }),
  asyncHandler(async (req, res) => {
    const { email, password } = parse(loginSchema, req.body);
    const mode = req.authMode;
    const user = await findByEmail(email);

    // Same message and same CPU cost whether or not the account exists.
    if (!user) {
      await fakeVerifyToEqualizeTiming(password);
      await audit(null, 'login_failed', mode, { email, reason: 'unknown_user' });
      throw new ApiError(
        401,
        'invalid_credentials',
        'Correo o contrasena incorrectos.',
        'Mensaje y tiempo de respuesta identicos exista o no la cuenta (anti user-enumeration).',
      );
    }

    // Checked before the password: otherwise an attacker could keep probing a
    // locked account and spot the right password by the different message.
    if (isTemporarilyLocked(user)) {
      const retryAfter = secondsUntilUnlock(user);
      await audit(user.id, 'login_locked', mode, { retryAfter });
      throw new ApiError(
        423,
        'account_locked',
        `Cuenta bloqueada temporalmente. Reintenta en ${retryAfter}s.`,
        `Se alcanzaron ${config.lockout.maxFailedAttempts} intentos fallidos. El contador vive ` +
          'en la base para que las dos instancias de API lo compartan.',
        retryAfter,
      );
    }

    const passwordOk = await verifyPassword(password, user.password_hash);
    if (!passwordOk) {
      const updated = await registerFailedAttempt(user.id);
      await audit(user.id, 'login_failed', mode, {
        failedAttempts: updated?.failed_attempts ?? null,
      });
      throw new ApiError(401, 'invalid_credentials', 'Correo o contrasena incorrectos.');
    }

    // Reported only after the password checks out, so the account's status is
    // never revealed to someone who does not know the credentials.
    if (user.status === 'blocked') {
      await audit(user.id, 'login_blocked', mode, {});
      throw new ApiError(
        403,
        'account_blocked',
        'Tu cuenta fue bloqueada por un administrador.',
        'Se verifica en el login y tambien en cada request (sesion) o en cada refresh (JWT).',
      );
    }

    await clearFailedAttempts(user.id);

    // The only point in the whole flow where the two modes diverge.
    const issued = await getStrategy(mode).issue(user, req, res);
    await audit(user.id, 'login_ok', mode, { instance: config.instanceId });

    const body: LoginResponse = {
      mode,
      user: toPublicUser(user),
      accessToken: issued.accessToken,
      expiresIn: issued.expiresIn,
      explain: issued.explain,
    };
    res.json(body);
  }),
);

/** The ordinary request of the app; `credential.dbReadsForAuth` measures each mode. */
authRouter.get(
  '/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    const body: MeResponse = {
      mode: req.authMode,
      user: req.principal!,
      credential: req.credential!,
    };
    res.json(body);
  }),
);

/**
 * JWT only. Session mode needs no equivalent: its cookie renews itself on every
 * request, and that difference is pure UX.
 */
authRouter.post(
  '/refresh',
  // Cookie-based, so CSRF applies even in JWT mode.
  requireCsrf,
  rateLimit({ windowSeconds: config.rateLimit.windowSeconds, max: config.rateLimit.refresh, key: 'refresh' }),
  asyncHandler(async (req, res) => {
    if (req.authMode !== 'jwt') {
      throw ApiError.validation('El refresh solo existe en modo JWT.');
    }
    const result = await rotateRefreshToken(req, res);
    const body: RefreshResponse = {
      accessToken: result.accessToken,
      expiresIn: result.expiresIn,
      explain: result.explain,
    };
    res.json(body);
  }),
);

authRouter.post(
  '/logout',
  requireCsrf,
  asyncHandler(async (req, res) => {
    const strategy = getStrategy(req.authMode);

    // Logging out must work with an expired credential too, otherwise the user
    // is left with stale cookies. The lookup is only for the audit trail.
    let userId: string | null = null;
    try {
      const ctx = await strategy.authenticate(req, res);
      userId = ctx.principal.id;
    } catch {
      /* expired or missing credential: clean up anyway */
    }

    const outcome = await strategy.revokeCurrent(req, res, 'logout');
    if (userId) await audit(userId, 'logout', req.authMode, { revoked: outcome.revoked });

    res.json(outcome);
  }),
);

authRouter.post(
  '/logout-all',
  requireAuth,
  requireCsrf,
  asyncHandler(async (req, res) => {
    const result = await revokeEverywhere(req.principal!.id, 'logout_all');
    await audit(req.principal!.id, 'sessions_revoked', req.authMode, {
      worstCaseSeconds: result.worstCaseSeconds,
    });
    await getStrategy(req.authMode).revokeCurrent(req, res, 'logout_all');
    res.json(result);
  }),
);

authRouter.post(
  '/change-password',
  requireAuth,
  requireCsrf,
  asyncHandler(async (req, res) => {
    const { currentPassword, newPassword } = parse(changePasswordSchema, req.body);

    // Re-authentication: a sensitive operation asks for the current password
    // even with an active session.
    const user = await findById(req.principal!.id);
    if (!user || !(await verifyPassword(currentPassword, user.password_hash))) {
      throw new ApiError(401, 'invalid_credentials', 'La contrasena actual no coincide.');
    }

    const policyError = validatePasswordPolicy(newPassword);
    if (policyError) throw ApiError.validation(policyError);

    await updatePassword(user.id, newPassword);
    const revocation = await revokeEverywhere(user.id, 'password_changed');
    await audit(user.id, 'password_changed', req.authMode, {
      worstCaseSeconds: revocation.worstCaseSeconds,
    });

    // Re-issue for this device: changing your password should not lock you out
    // of the session you did it from.
    const refreshed = await findById(user.id);
    const issued = await getStrategy(req.authMode).issue(refreshed!, req, res);

    res.json({
      revocation,
      reissued: { accessToken: issued.accessToken, expiresIn: issued.expiresIn },
      explain:
        'Cambiar la contrasena revoca todo lo emitido antes. En modo sesion el corte es ' +
        `inmediato; en modo JWT los access tokens vivos duran hasta ${config.ttl.accessToken}s ` +
        'mas, salvo verificacion estricta. Este dispositivo recibio una credencial nueva.',
    });
  }),
);

authRouter.post(
  '/forgot-password',
  rateLimit({ windowSeconds: config.rateLimit.windowSeconds, max: config.rateLimit.forgot, key: 'forgot' }),
  asyncHandler(async (req, res) => {
    const { email } = parse(emailSchema, req.body);
    const user = await findByEmail(email);

    let devToken: string | undefined;

    if (user) {
      const token = generateOpaqueToken();
      await query(
        `INSERT INTO password_resets (user_id, token_hash, expires_at)
         VALUES ($1, $2, now() + make_interval(secs => $3))`,
        [user.id, hashToken(token), config.ttl.passwordReset],
      );
      await audit(user.id, 'password_reset_requested', req.authMode, {});
      // A real app emails this and never returns it. Exposed outside
      // production only so the demo can follow the link.
      if (!config.isProduction) devToken = token;
    }

    // Identical response whether or not the account exists.
    res.json({
      ok: true,
      message: 'Si el correo existe, enviamos las instrucciones.',
      devToken,
      explain:
        'La respuesta es la misma para un correo registrado y para uno que no existe. El ' +
        `token se guarda hasheado, expira en ${config.ttl.passwordReset / 60} minutos y es ` +
        'de un solo uso.',
    });
  }),
);

authRouter.post(
  '/reset-password',
  rateLimit({ windowSeconds: config.rateLimit.windowSeconds, max: config.rateLimit.reset, key: 'reset' }),
  asyncHandler(async (req, res) => {
    const { token, newPassword } = parse(resetSchema, req.body);

    const row = await queryOne<{ id: string; user_id: string; expires_at: Date; used_at: Date | null }>(
      'SELECT id, user_id, expires_at, used_at FROM password_resets WHERE token_hash = $1',
      [hashToken(token)],
    );

    if (!row || row.used_at || row.expires_at.getTime() <= Date.now()) {
      throw ApiError.validation('El enlace es invalido o ya expiro.');
    }

    const policyError = validatePasswordPolicy(newPassword);
    if (policyError) throw ApiError.validation(policyError);

    await query('UPDATE password_resets SET used_at = now() WHERE id = $1', [row.id]);
    await updatePassword(row.user_id, newPassword);

    // This is what keeps whoever stole the account from staying in after the
    // legitimate owner resets it.
    const revocation = await revokeEverywhere(row.user_id, 'password_reset');
    await audit(row.user_id, 'password_reset_completed', req.authMode, {
      worstCaseSeconds: revocation.worstCaseSeconds,
    });

    res.json({
      ok: true,
      revocation,
      explain:
        'Token marcado como usado, contrasena actualizada y todas las credenciales previas revocadas.',
    });
  }),
);
