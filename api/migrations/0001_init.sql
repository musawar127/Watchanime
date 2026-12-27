-- Watchanime — initial D1 schema (Phase 1)
-- Apply with: npx wrangler d1 migrations apply watchanime [--local | --remote]
--
-- Identity rules (see docs/ARCHITECTURE.md):
--   * anime is identified externally by anilist_id (UNIQUE) and by URL slug (UNIQUE).
--   * episodes are identified by (anime_id, season_number, episode_number, episode_type).
--   * episode_sources are identified by (episode_id, provider_name) — many player
--     sources per episode, never duplicate episode pages.
--   * admin_users are identified by email (UNIQUE); passwords are stored as
--     "pbkdf2$iterations$saltB64$hashB64" hashes.

CREATE TABLE IF NOT EXISTS anime (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  anilist_id    INTEGER NOT NULL UNIQUE,
  slug          TEXT    NOT NULL UNIQUE,
  title         TEXT    NOT NULL,
  description   TEXT    NOT NULL DEFAULT '',
  poster        TEXT    NOT NULL DEFAULT '',
  banner        TEXT    NOT NULL DEFAULT '',
  genres        TEXT    NOT NULL DEFAULT '[]',          -- JSON array of AniList genres
  release_year  INTEGER,
  status        TEXT    NOT NULL DEFAULT 'FINISHED',    -- RELEASING | FINISHED | NOT_YET_RELEASED | CANCELLED | HIATUS
  created_at    TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at    TEXT    NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_anime_created_at ON anime (created_at);
CREATE INDEX IF NOT EXISTS idx_anime_status ON anime (status);

CREATE TABLE IF NOT EXISTS episodes (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  anime_id      INTEGER NOT NULL REFERENCES anime (id) ON DELETE CASCADE,
  episode_number REAL    NOT NULL,                       -- REAL to allow e.g. 12.5 specials
  season_number INTEGER NOT NULL DEFAULT 1,
  episode_type  TEXT    NOT NULL DEFAULT 'EPISODE',     -- EPISODE | OVA | SPECIAL | MOVIE
  title         TEXT    NOT NULL DEFAULT '',
  created_at    TEXT    NOT NULL DEFAULT (datetime('now')),
  UNIQUE (anime_id, season_number, episode_number, episode_type)
);
CREATE INDEX IF NOT EXISTS idx_episodes_anime ON episodes (anime_id);
CREATE INDEX IF NOT EXISTS idx_episodes_created_at ON episodes (created_at);

CREATE TABLE IF NOT EXISTS episode_sources (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  episode_id    INTEGER NOT NULL REFERENCES episodes (id) ON DELETE CASCADE,
  provider_name TEXT    NOT NULL,
  embed_url     TEXT    NOT NULL,                        -- https URL, host must be allowlisted
  is_active     INTEGER NOT NULL DEFAULT 1,              -- 1 = active, 0 = deactivated
  created_at    TEXT    NOT NULL DEFAULT (datetime('now')),
  UNIQUE (episode_id, provider_name)
);
CREATE INDEX IF NOT EXISTS idx_episode_sources_episode ON episode_sources (episode_id);
CREATE INDEX IF NOT EXISTS idx_episode_sources_active ON episode_sources (episode_id, is_active);

CREATE TABLE IF NOT EXISTS admin_users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  email         TEXT    NOT NULL UNIQUE,
  password_hash TEXT    NOT NULL,                        -- pbkdf2$iterations$saltB64$hashB64
  role          TEXT    NOT NULL DEFAULT 'admin',
  created_at    TEXT    NOT NULL DEFAULT (datetime('now'))
);
