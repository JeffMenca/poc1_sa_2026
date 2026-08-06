/**
 * CSRF protection, double-submit cookie.
 *
 * Cookies travel automatically, so a foreign site can trigger a state-changing
 * request. It cannot read our cookie (same-origin policy), so requiring the
 * same value in a header defeats it.
 *
 * Session mode needs this on every unsafe method. JWT mode does not for the
 * `Authorization` header — but /auth/refresh and /auth/logout do use a cookie,
 * which is the part usually forgotten in "JWT has no CSRF".
 */
import type { RequestHandler } from 'express';
import { CSRF_HEADER } from '@poc/shared';
import { CSRF_COOKIE } from '../http/cookies.ts';
import { ApiError } from '../http/errors.ts';
import { safeEqual } from '../security/tokens.ts';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export const requireCsrf: RequestHandler = (req, _res, next) => {
  if (SAFE_METHODS.has(req.method)) return next();

  const cookieToken = req.cookies?.[CSRF_COOKIE] as string | undefined;
  const headerToken = req.get(CSRF_HEADER);

  if (!cookieToken || !headerToken || !safeEqual(cookieToken, headerToken)) {
    return next(
      new ApiError(
        403,
        'csrf_failed',
        'Verificacion CSRF fallida.',
        'La cookie poc_csrf y el header x-csrf-token no coinciden. Un sitio externo puede ' +
          'hacer que la cookie viaje, pero no puede leerla para armar el header.',
      ),
    );
  }

  next();
};
