-- Provider-neutral external identity map.
-- Keeps MAL/Kitsu/Shikimori/AniDB/AniAPI IDs out of anime.anilist_id.
-- One external record can map to only one Watchanime anime row.
CREATE TABLE IF NOT EXISTS anime_external_ids (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  anime_id        INTEGER NOT NULL REFERENCES anime(id) ON DELETE CASCADE,
  provider        TEXT    NOT NULL,
  external_id     TEXT    NOT NULL,
  mapping_method  TEXT    NOT NULL DEFAULT 'authoritative',
  verified        INTEGER NOT NULL DEFAULT 0 CHECK (verified IN (0, 1)),
  created_at      TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at      TEXT    NOT NULL DEFAULT (datetime('now')),
  UNIQUE(provider, external_id),
  UNIQUE(anime_id, provider)
);
CREATE INDEX IF NOT EXISTS idx_anime_external_ids_anime ON anime_external_ids(anime_id);
CREATE INDEX IF NOT EXISTS idx_anime_external_ids_provider ON anime_external_ids(provider, external_id);
