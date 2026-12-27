-- Track where anime metadata came from so manually added entries are not
-- treated as AniList or Kitsu records during refresh and episode discovery.
ALTER TABLE anime ADD COLUMN metadata_source TEXT NOT NULL DEFAULT 'anilist';
CREATE INDEX IF NOT EXISTS idx_anime_metadata_source ON anime (metadata_source);
