/**
 * Global revocation for a user.
 *
 * A password change or an administrative block must cut access regardless of
 * which mode the user logged in with, so both strategies run. The comparison
 * is in the result: 0 seconds for sessions, the access-token TTL for JWT.
 */
import type { RevocationOutcome } from './strategy.ts';
import { jwtStrategy } from './jwt.strategy.ts';
import { sessionStrategy } from './session.strategy.ts';

export interface GlobalRevocation {
  session: RevocationOutcome;
  jwt: RevocationOutcome;
  worstCaseSeconds: number;
}

export async function revokeEverywhere(
  userId: string,
  reason: string,
): Promise<GlobalRevocation> {
  const [session, jwt] = await Promise.all([
    sessionStrategy.revokeAllForUser(userId, reason),
    jwtStrategy.revokeAllForUser(userId, reason),
  ]);

  return {
    session,
    jwt,
    worstCaseSeconds: Math.max(session.effectiveInSeconds, jwt.effectiveInSeconds),
  };
}
