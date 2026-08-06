/** User repository — the only thing both authentication modes share. */
import type { PublicUser, Role, UserStatus } from '@poc/shared';
import { query, queryOne } from '../db/pool.ts';
import { config } from '../config.ts';
import { hashPassword } from '../security/password.ts';

export interface UserRow {
  id: string;
  email: string;
  nombre: string;
  password_hash: string;
  role: Role;
  status: UserStatus;
  failed_attempts: number;
  locked_until: Date | null;
  password_changed_at: Date;
  token_version: number;
  created_at: Date;
}

export function toPublicUser(row: UserRow): PublicUser {
  return {
    id: row.id,
    email: row.email,
    nombre: row.nombre,
    role: row.role,
    status: row.status,
  };
}

export function findByEmail(email: string): Promise<UserRow | null> {
  return queryOne<UserRow>('SELECT * FROM users WHERE email = $1', [normalizeEmail(email)]);
}

export function findById(id: string): Promise<UserRow | null> {
  return queryOne<UserRow>('SELECT * FROM users WHERE id = $1', [id]);
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function isTemporarilyLocked(user: UserRow): boolean {
  return user.locked_until !== null && user.locked_until.getTime() > Date.now();
}

export function secondsUntilUnlock(user: UserRow): number {
  if (!user.locked_until) return 0;
  return Math.max(0, Math.ceil((user.locked_until.getTime() - Date.now()) / 1000));
}

/**
 * Brute-force defence. The counter lives in the database, not in memory: with
 * two API instances a per-process counter would double the attacker's budget.
 */
export async function registerFailedAttempt(userId: string): Promise<UserRow | null> {
  return queryOne<UserRow>(
    `UPDATE users
        SET failed_attempts = failed_attempts + 1,
            locked_until = CASE
              WHEN failed_attempts + 1 >= $2 THEN now() + make_interval(secs => $3)
              ELSE locked_until
            END
      WHERE id = $1
      RETURNING *`,
    [userId, config.lockout.maxFailedAttempts, config.lockout.seconds],
  );
}

export async function clearFailedAttempts(userId: string): Promise<void> {
  await query('UPDATE users SET failed_attempts = 0, locked_until = NULL WHERE id = $1', [userId]);
}

/**
 * Bumping `token_version` is the JWT half of revocation: every token issued
 * before carries the old value and stops matching. Sessions and refresh tokens
 * are revoked separately, in `auth/revocation.ts`.
 */
export async function updatePassword(userId: string, newPassword: string): Promise<void> {
  const hash = await hashPassword(newPassword);
  await query(
    `UPDATE users
        SET password_hash = $2,
            password_changed_at = now(),
            token_version = token_version + 1,
            failed_attempts = 0,
            locked_until = NULL
      WHERE id = $1`,
    [userId, hash],
  );
}

/** Blocking also bumps `token_version`; without that an issued JWT would still verify. */
export async function setStatus(userId: string, status: UserStatus): Promise<void> {
  if (status === 'blocked') {
    await query(
      `UPDATE users SET status = 'blocked', token_version = token_version + 1 WHERE id = $1`,
      [userId],
    );
  } else {
    await query(
      `UPDATE users SET status = 'active', failed_attempts = 0, locked_until = NULL WHERE id = $1`,
      [userId],
    );
  }
}

export interface AdminUserQueryRow extends UserRow {
  active_sessions: string;
}

export function listUsersForAdmin(): Promise<AdminUserQueryRow[]> {
  return query<AdminUserQueryRow>(
    `SELECT u.*,
            (SELECT count(*) FROM sessions s
              WHERE s.user_id = u.id
                AND s.revoked_at IS NULL
                AND s.idle_expires_at > now()
                AND s.absolute_expires_at > now()) AS active_sessions
       FROM users u
      ORDER BY u.role, u.nombre`,
  );
}
