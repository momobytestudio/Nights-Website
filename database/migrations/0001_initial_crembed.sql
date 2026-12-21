-- Nights CreMbed Studio — initial schema
-- Apply with a migration runner against the Nights schema-dev branch first.
-- This file intentionally contains no Kona tables or credentials.

CREATE TABLE IF NOT EXISTS app_schema_migrations (
  version text PRIMARY KEY,
  applied_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS users (
  discord_user_id text PRIMARY KEY CHECK (discord_user_id ~ '^[0-9]{17,20}$'),
  username varchar(32) NOT NULL,
  global_name varchar(64),
  avatar_hash text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS oauth_states (
  state_hash text PRIMARY KEY CHECK (length(state_hash) = 64),
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS oauth_states_expires_at_idx ON oauth_states (expires_at);

CREATE TABLE IF NOT EXISTS sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL REFERENCES users(discord_user_id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE CHECK (length(token_hash) = 64),
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS sessions_user_id_idx ON sessions (user_id);
CREATE INDEX IF NOT EXISTS sessions_expires_at_idx ON sessions (expires_at);

CREATE TABLE IF NOT EXISTS templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id text NOT NULL REFERENCES users(discord_user_id) ON DELETE CASCADE,
  title varchar(100) NOT NULL,
  category varchar(32) NOT NULL DEFAULT 'other'
    CHECK (category IN ('welcome','announcement','support','utility','other')),
  visibility varchar(12) NOT NULL DEFAULT 'private'
    CHECK (visibility IN ('public','unlisted','private')),
  status varchar(12) NOT NULL DEFAULT 'active'
    CHECK (status IN ('active','removed')),
  share_code varchar(20) UNIQUE
    CHECK (share_code IS NULL OR share_code ~ '^NIGHT-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{8}$'),
  content jsonb NOT NULL CHECK (jsonb_typeof(content) = 'object'),
  source_template_id uuid REFERENCES templates(id) ON DELETE SET NULL,
  source_creator_id text REFERENCES users(discord_user_id) ON DELETE SET NULL,
  source_credit_state varchar(20) NOT NULL DEFAULT 'none'
    CHECK (source_credit_state IN ('none','credited','community_creator')),
  published_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((visibility = 'private' AND share_code IS NULL) OR visibility <> 'private'),
  CHECK ((visibility = 'public' AND published_at IS NOT NULL) OR visibility <> 'public')
);
CREATE INDEX IF NOT EXISTS templates_owner_updated_idx ON templates (owner_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS templates_public_gallery_idx ON templates (category, published_at DESC)
  WHERE visibility = 'public' AND status = 'active';
CREATE INDEX IF NOT EXISTS templates_source_creator_idx ON templates (source_creator_id)
  WHERE source_creator_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS template_likes (
  template_id uuid NOT NULL REFERENCES templates(id) ON DELETE CASCADE,
  user_id text NOT NULL REFERENCES users(discord_user_id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (template_id, user_id)
);

CREATE TABLE IF NOT EXISTS template_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  template_id uuid NOT NULL REFERENCES templates(id) ON DELETE CASCADE,
  reporter_id text NOT NULL REFERENCES users(discord_user_id) ON DELETE CASCADE,
  reason varchar(24) NOT NULL
    CHECK (reason IN ('phishing','harassment','malware','copyright','spam','other')),
  details varchar(2000),
  status varchar(16) NOT NULL DEFAULT 'open'
    CHECK (status IN ('open','reviewing','actioned','dismissed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz,
  UNIQUE (template_id, reporter_id)
);
CREATE INDEX IF NOT EXISTS template_reports_status_created_idx ON template_reports (status, created_at);

CREATE TABLE IF NOT EXISTS moderation_actions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  template_id uuid REFERENCES templates(id) ON DELETE SET NULL,
  actor_id text REFERENCES users(discord_user_id) ON DELETE SET NULL,
  action varchar(24) NOT NULL
    CHECK (action IN ('reviewed','removed','restored','dismissed_report')),
  reason varchar(2000),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS rate_limit_counters (
  bucket_key text NOT NULL,
  action varchar(48) NOT NULL,
  window_start timestamptz NOT NULL,
  hits integer NOT NULL DEFAULT 0 CHECK (hits >= 0),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (bucket_key, action, window_start)
);
CREATE INDEX IF NOT EXISTS rate_limit_counters_updated_idx ON rate_limit_counters (updated_at);

-- Call this inside the account-deletion transaction. Owned templates are
-- removed by ON DELETE CASCADE; imported copies keep their JSONB content.
-- Attribution is neutralized without retaining the deleted Discord user ID.
CREATE OR REPLACE FUNCTION delete_nights_account(p_discord_user_id text)
RETURNS void
LANGUAGE plpgsql
AS $$
BEGIN
  UPDATE templates
     SET source_creator_id = NULL,
         source_credit_state = 'community_creator',
         source_template_id = NULL,
         updated_at = now()
   WHERE source_creator_id = p_discord_user_id;

  DELETE FROM users WHERE discord_user_id = p_discord_user_id;
END;
$$;

INSERT INTO app_schema_migrations (version)
VALUES ('0001_initial_crembed')
ON CONFLICT (version) DO NOTHING;
