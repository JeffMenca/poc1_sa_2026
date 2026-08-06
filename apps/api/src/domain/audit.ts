/**
 * Security audit trail. Standard practice on its own, and the source of the
 * timeline the UI renders to show exactly when a credential was revoked.
 */
import type { AuthMode } from '@poc/shared';
import { query } from '../db/pool.ts';
import { config } from '../config.ts';

export type AuditEvent =
  | 'login_ok'
  | 'login_failed'
  | 'login_blocked'
  | 'login_locked'
  | 'logout'
  | 'session_expired_idle'
  | 'session_expired_absolute'
  | 'access_token_expired'
  | 'access_token_refreshed'
  | 'refresh_reuse_detected'
  | 'password_changed'
  | 'password_reset_requested'
  | 'password_reset_completed'
  | 'user_blocked'
  | 'user_unblocked'
  | 'sessions_revoked'
  | 'tokens_revoked'
  | 'access_denied_stale_token'
  | 'access_denied_revoked';

export async function audit(
  userId: string | null,
  event: AuditEvent,
  mode: AuthMode | null,
  detail: Record<string, unknown> = {},
): Promise<void> {
  await query(
    'INSERT INTO audit_log (user_id, event, mode, detail, served_by) VALUES ($1, $2, $3, $4, $5)',
    [userId, event, mode, JSON.stringify(detail), config.instanceId],
  );
}
