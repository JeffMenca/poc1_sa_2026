/**
 * One interface, two implementations — the spine of this POC.
 *
 * Its four methods are the four axes of the comparison:
 *
 *   issue()             what the client gets on login       (security / UX)
 *   authenticate()      what the server does per request    (scalability)
 *   revokeCurrent()     manual logout                       (revocation)
 *   revokeAllForUser()  password change / user blocked      (revocation)
 *
 * Nothing outside `auth/` knows which mode is active.
 */
import type { Request, Response } from 'express';
import type { AuthMode, CredentialInfo, PublicUser } from '@poc/shared';
import type { UserRow } from '../domain/users.ts';

export type AuthPrincipal = PublicUser;

export interface AuthenticatedContext {
  principal: AuthPrincipal;
  credential: CredentialInfo;
}

export interface IssueResult {
  /** JWT only. Session mode answers with a cookie and no body token. */
  accessToken?: string;
  expiresIn: number;
  explain: string;
}

export interface AuthStrategy {
  readonly mode: AuthMode;

  issue(user: UserRow, req: Request, res: Response): Promise<IssueResult>;

  /**
   * Throws `ApiError` when the credential is not valid; the error code tells
   * the client how to react (`token_expired` triggers a silent refresh).
   */
  authenticate(req: Request, res: Response): Promise<AuthenticatedContext>;

  /** Kills only this device's credential. */
  revokeCurrent(req: Request, res: Response, reason: string): Promise<RevocationOutcome>;

  /** Must cut access on every device. */
  revokeAllForUser(userId: string, reason: string): Promise<RevocationOutcome>;
}

export interface RevocationOutcome {
  mode: AuthMode;
  revoked: string[];
  /** How long until it actually bites: 0 for sessions, the access-token TTL for JWT. */
  effectiveInSeconds: number;
  explain: string;
}
