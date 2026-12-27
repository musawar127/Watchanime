ALTER TABLE anime ADD COLUMN anilist_link_id INTEGER;
CREATE UNIQUE INDEX IF NOT EXISTS idx_anime_anilist_link_id ON anime (anilist_link_id) WHERE anilist_link_id IS NOT NULL;
