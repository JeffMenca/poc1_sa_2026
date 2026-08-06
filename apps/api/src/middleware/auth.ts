/**
 * Authentication and authorization middleware.
 *
 * There is no `if (mode === 'jwt')` here: the work is delegated to the
 * strategy, which is why adding a third mode would touch no route.
 */
import type { NextFunction, Request, RequestHandler, Response } from 'express';
import type { Role } from '@poc/shared';
import { getQueryCount } from '../db/pool.ts';
import { ApiError } from '../http/errors.ts';
import { getStrategy, resolveMode } from '../auth/index.ts';

export const attachMode: RequestHandler = (req, _res, next) => {
  req.authMode = resolveMode(req);
  next();
};

/** Also measures the SQL cost of authenticating — the scalability number in the UI. */
export const requireAuth: RequestHandler = (req, res, next) => {
  const before = getQueryCount();
  getStrategy(req.authMode)
    .authenticate(req, res)
    .then(({ principal, credential }) => {
      credential.dbReadsForAuth = getQueryCount() - before;
      req.principal = principal;
      req.credential = credential;
      next();
    })
    .catch(next);
};

export function requireRole(...roles: Role[]): RequestHandler {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.principal) return next(ApiError.unauthenticated());
    if (!roles.includes(req.principal.role)) {
      return next(
        ApiError.forbidden(
          `Se requiere rol ${roles.join(' o ')} y la credencial dice "${req.principal.role}". ` +
            (req.authMode === 'jwt'
              ? 'En modo JWT el rol sale del token: si un admin te lo cambio recien, el token ' +
                'viejo sigue diciendo el rol anterior hasta que expire.'
              : 'En modo sesion el rol se lee de la base en cada request, siempre fresco.'),
        ),
      );
    }
    next();
  };
}
