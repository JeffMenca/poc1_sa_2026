import type { AuthMode, CredentialInfo, PublicUser } from '@poc/shared';

declare global {
  namespace Express {
    interface Request {
      authMode: AuthMode;
      /** Installed by `requireAuth`. */
      principal?: PublicUser;
      credential?: CredentialInfo;
    }
  }
}

export {};
