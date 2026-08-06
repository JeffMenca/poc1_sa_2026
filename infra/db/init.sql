-- Schema for the Session-Based vs JWT POC.
--
--   users            shared by both modes
--   sessions         state the session mode needs
--   refresh_tokens   state JWT needs in order to be revocable
--   access_denylist  the price of revoking a JWT before it expires
--   audit_log        timeline projected during the demo
--
-- Postgres runs this once, when the volume is created. Re-run it with
-- `npm run infra:reset`.

CREATE TABLE users (
  id                  UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  email               TEXT        NOT NULL UNIQUE,
  nombre              TEXT        NOT NULL,
  password_hash       TEXT        NOT NULL,
  role                TEXT        NOT NULL DEFAULT 'usuario' CHECK (role IN ('admin', 'usuario')),

  -- Administrative block, toggled from the admin dashboard.
  status              TEXT        NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'blocked')),

  -- Automatic lockout after repeated failures (brute-force defence).
  failed_attempts     INT         NOT NULL DEFAULT 0,
  locked_until        TIMESTAMPTZ,

  password_changed_at TIMESTAMPTZ NOT NULL DEFAULT now(),

  -- Revokes every issued JWT without storing any of them: the counter travels
  -- inside the token and stops matching once this is bumped.
  token_version       INT         NOT NULL DEFAULT 0,

  created_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- One row per live session. Revoking is an UPDATE, so it is immediate; the
-- cost is that this store must be shared across API instances.
CREATE TABLE sessions (
  -- The hash of the session id, never the id itself: a leaked dump grants
  -- nothing.
  id_hash              TEXT        PRIMARY KEY,
  user_id              UUID        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),

  -- Idle timeout, renewed on every request.
  last_seen_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  idle_expires_at      TIMESTAMPTZ NOT NULL,

  -- Absolute timeout, never renewed: bounds the damage of a stolen cookie.
  absolute_expires_at  TIMESTAMPTZ NOT NULL,

  user_agent           TEXT        NOT NULL DEFAULT '',
  ip                   TEXT        NOT NULL DEFAULT '',

  revoked_at           TIMESTAMPTZ,
  revoked_reason       TEXT
);

CREATE INDEX sessions_user_id_idx ON sessions (user_id) WHERE revoked_at IS NULL;
CREATE INDEX sessions_idle_expires_idx ON sessions (idle_expires_at);

-- The access token is stateless and never stored; the refresh token is, because
-- it is the only place a long session can be cut. `family_id` groups a rotation
-- chain so reuse can kill all of it at once (RFC 6819).
CREATE TABLE refresh_tokens (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash  TEXT        NOT NULL UNIQUE,
  family_id   UUID        NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at  TIMESTAMPTZ NOT NULL,
  used_at     TIMESTAMPTZ,
  revoked_at  TIMESTAMPTZ,
  reason      TEXT
);

CREATE INDEX refresh_tokens_user_idx ON refresh_tokens (user_id) WHERE revoked_at IS NULL;
CREATE INDEX refresh_tokens_family_idx ON refresh_tokens (family_id);

-- Needed only for immediate logout: a valid JWT cannot be un-signed, so the
-- only way to kill it early is to remember its jti. Rows can be deleted once
-- the token would have expired anyway, so the table stays small.
CREATE TABLE access_denylist (
  jti         TEXT        PRIMARY KEY,
  user_id     UUID        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reason      TEXT        NOT NULL,
  revoked_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at  TIMESTAMPTZ NOT NULL
);

CREATE INDEX access_denylist_expires_idx ON access_denylist (expires_at);

-- Single-use, short-lived, stored hashed.
CREATE TABLE password_resets (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash  TEXT        NOT NULL UNIQUE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at  TIMESTAMPTZ NOT NULL,
  used_at     TIMESTAMPTZ
);

CREATE TABLE audit_log (
  id         BIGSERIAL   PRIMARY KEY,
  user_id    UUID        REFERENCES users(id) ON DELETE CASCADE,
  event      TEXT        NOT NULL,
  mode       TEXT        CHECK (mode IN ('session', 'jwt')),
  detail     JSONB       NOT NULL DEFAULT '{}'::jsonb,
  served_by  TEXT        NOT NULL DEFAULT '',
  at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX audit_log_user_at_idx ON audit_log (user_id, at DESC);
