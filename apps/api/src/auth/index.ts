/** Strategy selector — the server-side half of the switch. */
import type { Request } from 'express';
import type { AuthMode } from '@poc/shared';
import { AUTH_MODE_HEADER, isAuthMode } from '@poc/shared';
import { SESSION_COOKIE } from '../http/cookies.ts';
import type { AuthStrategy } from './strategy.ts';
import { jwtStrategy } from './jwt.strategy.ts';
import { sessionStrategy } from './session.strategy.ts';

export const strategies: Record<AuthMode, AuthStrategy> = {
  session: sessionStrategy,
  jwt: jwtStrategy,
};

/**
 * Takes the mode from the `x-auth-mode` header, or infers it from the
 * credential presented.
 *
 * Letting the client choose the mode is safe — it still has to present a valid
 * credential of that kind. Letting it choose the signature algorithm would not
 * be; see `algorithms: ['HS256']` in jwt.strategy.ts.
 */
export function resolveMode(req: Request): AuthMode {
  const header = req.get(AUTH_MODE_HEADER);
  if (isAuthMode(header)) return header;
  if (req.get('authorization')?.startsWith('Bearer ')) return 'jwt';
  if (req.cookies?.[SESSION_COOKIE]) return 'session';
  return 'session';
}

export function getStrategy(mode: AuthMode): AuthStrategy {
  return strategies[mode];
}

export { sessionStrategy, jwtStrategy };
export type { AuthStrategy } from './strategy.ts';
