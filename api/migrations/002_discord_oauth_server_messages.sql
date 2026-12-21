-- Create Embed Discord OAuth and per-server message configuration.
-- Safe additive migration: existing guest creator IDs and templates remain intact.
ALTER TABLE users ADD COLUMN IF NOT EXISTS discord_account_id text;
ALTER TABLE users ADD COLUMN IF NOT EXISTS managed_guilds jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE users ADD COLUMN IF NOT EXISTS discord_oauth_token text;
ALTER TABLE users ADD COLUMN IF NOT EXISTS discord_token_expires_at timestamptz;
CREATE UNIQUE INDEX IF NOT EXISTS users_discord_account_id_unique
  ON users (discord_account_id) WHERE discord_account_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS create_embed_oauth_states (
  state_hash text PRIMARY KEY,
  guest_user_id text REFERENCES users(discord_user_id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS create_embed_oauth_states_expiry_idx
  ON create_embed_oauth_states (expires_at);

CREATE TABLE IF NOT EXISTS guild_message_configs (
  guild_id text NOT NULL CHECK (guild_id ~ '^[0-9]{17,20}$'),
  message_type text NOT NULL CHECK (message_type IN ('welcome','goodbye','boost','ticket','reaction_roles')),
  config jsonb NOT NULL,
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  updated_by text REFERENCES users(discord_user_id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (guild_id, message_type)
);
CREATE INDEX IF NOT EXISTS guild_message_configs_updated_idx
  ON guild_message_configs (updated_at DESC);

DELETE FROM create_embed_oauth_states WHERE expires_at <= now();

CREATE TABLE IF NOT EXISTS kona_guild_presence (
  guild_id text PRIMARY KEY CHECK (guild_id ~ '^[0-9]{17,20}$'),
  last_seen_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS kona_guild_presence_last_seen_idx
  ON kona_guild_presence (last_seen_at DESC);
