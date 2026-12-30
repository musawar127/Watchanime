/**
 * Repositories — all SQL for the Watchanime API.
 * Every statement is prepared and parameter-bound; user input never touches SQL text.
 */

import type { Db } from './db';
import type {
  AdminUserRecord,
  AnimeRecord,
  AnimeStatus,
  EpisodeRecord,
  EpisodeSourceRecord,
  EpisodeType,
} from '../types';

interface AnimeRow {
  id: number;
  anilist_id: number;
  anilist_link_id: number | null;
  metadata_source: string;
  slug: string;
  title: string;
  description: string;
  poster: string;
  banner: string;
  genres: string;
  release_year: number | null;
  status: string;
  created_at: string;
  updated_at: string;
}

interface EpisodeRow {
  id: number;
  anime_id: number;
  episode_number: number;
  season_number: number;
  episode_type: string;
  title: string;
  created_at: string;
}

interface SourceRow {
  id: number;
  episode_id: number;
  provider_name: string;
  embed_url: string;
  is_active: number;
  created_at: string;
}

interface AdminRow {
  id: number;
  email: string;
  password_hash: string;
  role: string;
  created_at: string;
}

function parseGenres(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map((genre) => String(genre)) : [];
  } catch {
    return [];
  }
}

function animeFromRow(row: AnimeRow): AnimeRecord {
  return {
    id: row.id,
    anilistId: row.anilist_id,
    anilistLinkedId: row.anilist_link_id ?? null,
    metadataSource: row.metadata_source as 'anilist' | 'kitsu' | 'manual',
    slug: row.slug,
    title: row.title,
    description: row.description,
    poster: row.poster,
    banner: row.banner,
    genres: parseGenres(row.genres),
    releaseYear: row.release_year,
    status: row.status as AnimeStatus,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function episodeFromRow(row: EpisodeRow): EpisodeRecord {
  return {
    id: row.id,
    animeId: row.anime_id,
    episodeNumber: row.episode_number,
    seasonNumber: row.season_number,
    episodeType: row.episode_type as EpisodeType,
    title: row.title,
    createdAt: row.created_at,
  };
}

function sourceFromRow(row: SourceRow): EpisodeSourceRecord {
  return {
    id: row.id,
    episodeId: row.episode_id,
    providerName: row.provider_name,
    embedUrl: row.embed_url,
    isActive: row.is_active === 1,
    createdAt: row.created_at,
  };
}

function adminFromRow(row: AdminRow): AdminUserRecord & { passwordHash: string } {
  return {
    id: row.id,
    email: row.email,
    role: row.role,
    createdAt: row.created_at,
    passwordHash: row.password_hash,
  };
}

export interface NewAnimeInput {
  anilistId: number;
  metadataSource?: 'anilist' | 'kitsu' | 'manual';
  slug: string;
  title: string;
  description: string;
  poster: string;
  banner: string;
  genres: string[];
  releaseYear: number | null;
  status: AnimeStatus;
}

export interface NewEpisodeInput {
  animeId: number;
  episodeNumber: number;
  seasonNumber: number;
  episodeType: EpisodeType;
  title: string;
}

export interface EpisodeWithSources extends EpisodeRecord {
  sources: EpisodeSourceRecord[];
}

export interface EpisodeFeedRow {
  episodeId: number;
  episodeNumber: number;
  seasonNumber: number;
  episodeType: EpisodeType;
  title: string;
  createdAt: string;
  animeId: number;
  animeSlug: string;
  animeTitle: string;
  animePoster: string;
}

export interface SitemapEntries {
  animes: Array<{ slug: string; updatedAt: string }>;
  episodes: Array<{ id: number; createdAt: string }>;
}

export function createRepositories(db: Db) {
  // ---- anime ------------------------------------------------------------

  async function findAnimeBySlug(slug: string): Promise<AnimeRecord | undefined> {
    const row = await db.first<AnimeRow>('SELECT * FROM anime WHERE slug = ?', [slug]);
    return row ? animeFromRow(row) : undefined;
  }

  async function findAnimeByAnilistId(anilistId: number): Promise<AnimeRecord | undefined> {
    const row = await db.first<AnimeRow>('SELECT * FROM anime WHERE anilist_id = ?', [anilistId]);
    return row ? animeFromRow(row) : undefined;
  }

  async function findAnimeByAniListLinkId(anilistId: number): Promise<AnimeRecord | undefined> {
    const row = await db.first<AnimeRow>('SELECT * FROM anime WHERE anilist_link_id = ?', [anilistId]);
    return row ? animeFromRow(row) : undefined;
  }

  async function linkAnimeToAniList(id: number, anilistId: number): Promise<AnimeRecord | undefined> {
    await db.run("UPDATE anime SET anilist_link_id = ?, updated_at = datetime('now') WHERE id = ?", [anilistId, id]);
    return findAnimeById(id);
  }

  async function findAnimeByExternalId(provider: string, externalId: string): Promise<AnimeRecord | undefined> {
    const row = await db.first<AnimeRow>(
      'SELECT a.* FROM anime a JOIN anime_external_ids x ON x.anime_id = a.id WHERE x.provider = ? AND x.external_id = ?',
      [provider, externalId],
    );
    return row ? animeFromRow(row) : undefined;
  }

  /**
   * Attach an external identity only when it is not already owned by another
   * anime and this anime has no conflicting ID for that provider.
   */
  async function attachAnimeExternalId(
    animeId: number,
    provider: string,
    externalId: string,
    mappingMethod = 'authoritative',
    verified = true,
  ): Promise<boolean> {
    const normalizedProvider = provider.trim().toLowerCase();
    const normalizedId = externalId.trim();
    if (!/^[a-z0-9_-]{2,32}$/.test(normalizedProvider) || !normalizedId || normalizedId.length > 128) {
      return false;
    }
    const existingExternal = await db.first<{ anime_id: number }>(
      'SELECT anime_id FROM anime_external_ids WHERE provider = ? AND external_id = ?',
      [normalizedProvider, normalizedId],
    );
    if (existingExternal) return existingExternal.anime_id === animeId;
    const existingProviderForAnime = await db.first<{ external_id: string }>(
      'SELECT external_id FROM anime_external_ids WHERE anime_id = ? AND provider = ?',
      [animeId, normalizedProvider],
    );
    if (existingProviderForAnime) return existingProviderForAnime.external_id === normalizedId;
    await db.run(
      `INSERT OR IGNORE INTO anime_external_ids
        (anime_id, provider, external_id, mapping_method, verified, updated_at)
       VALUES (?, ?, ?, ?, ?, datetime('now'))`,
      [animeId, normalizedProvider, normalizedId, mappingMethod.slice(0, 40), verified ? 1 : 0],
    );
    const saved = await db.first<{ anime_id: number }>(
      'SELECT anime_id FROM anime_external_ids WHERE provider = ? AND external_id = ?',
      [normalizedProvider, normalizedId],
    );
    return saved?.anime_id === animeId;
  }

  async function findAnimeById(id: number): Promise<AnimeRecord | undefined> {
    const row = await db.first<AnimeRow>('SELECT * FROM anime WHERE id = ?', [id]);
    return row ? animeFromRow(row) : undefined;
  }

  async function insertAnime(input: NewAnimeInput): Promise<AnimeRecord> {
    await db.run(
      `INSERT INTO anime (anilist_id, metadata_source, slug, title, description, poster, banner, genres, release_year, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        input.anilistId,
        input.metadataSource ?? 'anilist',
        input.slug,
        input.title,
        input.description,
        input.poster,
        input.banner,
        JSON.stringify(input.genres),
        input.releaseYear,
        input.status,
      ],
    );
    const created = await findAnimeByAnilistId(input.anilistId);
    if (!created) throw new Error('Inserting anime failed');
    return created;
  }

  async function updateAnimeMetadata(id: number, input: NewAnimeInput): Promise<AnimeRecord | undefined> {
    await db.run(
      `UPDATE anime SET title = ?, description = ?, poster = ?, banner = ?, genres = ?, release_year = ?, status = ?, updated_at = datetime('now')
       WHERE id = ?`,
      [
        input.title,
        input.description,
        input.poster,
        input.banner,
        JSON.stringify(input.genres),
        input.releaseYear,
        input.status,
        id,
      ],
    );
    return findAnimeById(id);
  }

  async function deleteAnime(id: number): Promise<boolean> {
    const result = await db.run('DELETE FROM anime WHERE id = ?', [id]);
    return result.changes > 0;
  }

  async function listAnime(options: {
    q: string;
    page: number;
    perPage: number;
  }): Promise<{ items: Array<AnimeRecord & { episodeCount: number; sourceCount: number }>; total: number }> {
    const trimmed = options.q.trim();
    const filter = trimmed ? 'WHERE a.title LIKE ?' : '';
    const likePattern = trimmed ? `%${trimmed.replace(/[%_]/g, '')}%` : null;
    const offset = (options.page - 1) * options.perPage;

    const rows = await db.all<AnimeRow & { episode_count: number; source_count: number }>(
      `SELECT a.*,
              (SELECT COUNT(*) FROM episodes e WHERE e.anime_id = a.id) AS episode_count,
              (SELECT COUNT(*) FROM episode_sources s JOIN episodes e2 ON e2.id = s.episode_id WHERE e2.anime_id = a.id) AS source_count
       FROM anime a ${filter}
       ORDER BY a.id DESC
       LIMIT ? OFFSET ?`,
      likePattern ? [likePattern, options.perPage, offset] : [options.perPage, offset],
    );
    const totalRow = await db.first<{ total: number }>(
      `SELECT COUNT(*) AS total FROM anime a ${filter}`,
      likePattern ? [likePattern] : [],
    );
    return {
      items: rows.map((row) => ({
        ...animeFromRow(row),
        episodeCount: row.episode_count,
        sourceCount: row.source_count,
      })),
      total: totalRow?.total ?? 0,
    };
  }

  async function countAnime(): Promise<number> {
    const row = await db.first<{ n: number }>('SELECT COUNT(*) AS n FROM anime');
    return row?.n ?? 0;
  }

  async function countEpisodes(): Promise<number> {
    const row = await db.first<{ n: number }>('SELECT COUNT(*) AS n FROM episodes');
    return row?.n ?? 0;
  }

  async function countActiveSources(): Promise<number> {
    const row = await db.first<{ n: number }>('SELECT COUNT(*) AS n FROM episode_sources WHERE is_active = 1');
    return row?.n ?? 0;
  }

  async function sourceCoverage(): Promise<{
    totalEpisodes: number;
    episodesWithSource: number;
    episodesWithoutSource: number;
    anime: Array<{ animeId: number; title: string; slug: string; episodeCount: number; withSource: number; withoutSource: number }>;
  }> {
    const totals = await db.first<{ total: number; with_source: number }>(
      `SELECT COUNT(*) AS total,
              COUNT(CASE WHEN EXISTS (
                SELECT 1 FROM episode_sources s WHERE s.episode_id = e.id AND s.is_active = 1
              ) THEN 1 END) AS with_source
       FROM episodes e`,
    );
    const rows = await db.all<{
      anime_id: number; title: string; slug: string; episode_count: number;
      with_source: number; without_source: number;
    }>(
      `SELECT a.id AS anime_id, a.title, a.slug,
              COUNT(DISTINCT e.id) AS episode_count,
              COUNT(DISTINCT CASE WHEN s.id IS NOT NULL THEN e.id END) AS with_source,
              COUNT(DISTINCT e.id) - COUNT(DISTINCT CASE WHEN s.id IS NOT NULL THEN e.id END) AS without_source
       FROM anime a
       LEFT JOIN episodes e ON e.anime_id = a.id
       LEFT JOIN episode_sources s ON s.episode_id = e.id AND s.is_active = 1
       GROUP BY a.id, a.title, a.slug
       HAVING COUNT(DISTINCT e.id) > 0
       ORDER BY without_source DESC, a.title ASC
       LIMIT 100`,
    );
    const totalEpisodes = totals?.total ?? 0;
    const episodesWithSource = totals?.with_source ?? 0;
    return {
      totalEpisodes,
      episodesWithSource,
      episodesWithoutSource: totalEpisodes - episodesWithSource,
      anime: rows.map((row) => ({
        animeId: row.anime_id,
        title: row.title,
        slug: row.slug,
        episodeCount: row.episode_count,
        withSource: row.with_source,
        withoutSource: row.without_source,
      })),
    };
  }

  async function countAdmins(): Promise<number> {
    const row = await db.first<{ n: number }>('SELECT COUNT(*) AS n FROM admin_users');
    return row?.n ?? 0;
  }

  // ---- episodes ----------------------------------------------------------

  async function findEpisodeById(id: number): Promise<EpisodeRecord | undefined> {
    const row = await db.first<EpisodeRow>('SELECT * FROM episodes WHERE id = ?', [id]);
    return row ? episodeFromRow(row) : undefined;
  }

  async function findEpisodeDuplicate(
    animeId: number,
    seasonNumber: number,
    episodeNumber: number,
    episodeType: EpisodeType,
  ): Promise<EpisodeRecord | undefined> {
    const row = await db.first<EpisodeRow>(
      `SELECT * FROM episodes WHERE anime_id = ? AND season_number = ? AND episode_number = ? AND episode_type = ?`,
      [animeId, seasonNumber, episodeNumber, episodeType],
    );
    return row ? episodeFromRow(row) : undefined;
  }

  async function insertEpisode(input: NewEpisodeInput): Promise<EpisodeRecord> {
    const result = await db.run(
      `INSERT INTO episodes (anime_id, episode_number, season_number, episode_type, title)
       VALUES (?, ?, ?, ?, ?)`,
      [input.animeId, input.episodeNumber, input.seasonNumber, input.episodeType, input.title],
    );
    const created = await findEpisodeById(result.lastInsertRowid);
    if (!created) throw new Error('Inserting episode failed');
    return created;
  }

  async function updateEpisodeTitleIfEmpty(id: number, title: string): Promise<boolean> {
    const result = await db.run(
      "UPDATE episodes SET title = ? WHERE id = ? AND TRIM(title) = ''",
      [title, id],
    );
    return result.changes > 0;
  }

  async function deleteEpisode(id: number): Promise<boolean> {
    const result = await db.run('DELETE FROM episodes WHERE id = ?', [id]);
    return result.changes > 0;
  }

  async function episodesForAnime(
    animeId: number,
  ): Promise<Array<EpisodeRecord & { hasSource: boolean }>> {
    const rows = await db.all<EpisodeRow & { active_source_count: number }>(
      `SELECT e.*,
              (SELECT COUNT(*) FROM episode_sources s WHERE s.episode_id = e.id AND s.is_active = 1) AS active_source_count
       FROM episodes e
       WHERE e.anime_id = ?
       ORDER BY e.season_number ASC, e.episode_number ASC, e.episode_type ASC, e.id ASC`,
      [animeId],
    );
    return rows.map((row) => ({
      ...episodeFromRow(row),
      hasSource: row.active_source_count > 0,
    }));
  }

  async function episodesForAnimeAdmin(animeId: number): Promise<EpisodeWithSources[]> {
    const episodes = await episodesForAnime(animeId);
    const result: EpisodeWithSources[] = [];
    for (const episode of episodes) {
      result.push({ ...episode, sources: await sourcesForEpisode(episode.id, false) });
    }
    return result;
  }

  async function episodeNeighbors(
    animeId: number,
    seasonNumber: number,
    episodeType: EpisodeType,
    episodeNumber: number,
  ): Promise<{ prevId: number | null; nextId: number | null }> {
    const next = await db.first<{ id: number }>(
      `SELECT id FROM episodes
       WHERE anime_id = ? AND season_number = ? AND episode_type = ? AND episode_number > ?
       ORDER BY episode_number ASC, id ASC LIMIT 1`,
      [animeId, seasonNumber, episodeType, episodeNumber],
    );
    const prev = await db.first<{ id: number }>(
      `SELECT id FROM episodes
       WHERE anime_id = ? AND season_number = ? AND episode_type = ? AND episode_number < ?
       ORDER BY episode_number DESC, id DESC LIMIT 1`,
      [animeId, seasonNumber, episodeType, episodeNumber],
    );
    return { prevId: prev?.id ?? null, nextId: next?.id ?? null };
  }

  async function recentEpisodes(limit: number): Promise<EpisodeFeedRow[]> {
    const rows = await db.all<{
      episode_id: number;
      episode_number: number;
      season_number: number;
      episode_type: string;
      title: string;
      created_at: string;
      anime_id: number;
      anime_slug: string;
      anime_title: string;
      anime_poster: string;
    }>(
      `SELECT e.id AS episode_id, e.episode_number, e.season_number, e.episode_type, e.title, e.created_at,
              a.id AS anime_id, a.slug AS anime_slug, a.title AS anime_title, a.poster AS anime_poster
       FROM episodes e JOIN anime a ON a.id = e.anime_id
       ORDER BY e.id DESC
       LIMIT ?`,
      [limit],
    );
    return rows.map((row) => ({
      episodeId: row.episode_id,
      episodeNumber: row.episode_number,
      seasonNumber: row.season_number,
      episodeType: row.episode_type as EpisodeType,
      title: row.title,
      createdAt: row.created_at,
      animeId: row.anime_id,
      animeSlug: row.anime_slug,
      animeTitle: row.anime_title,
      animePoster: row.anime_poster,
    }));
  }

  // ---- episode sources ---------------------------------------------------

  async function findSourceById(id: number): Promise<EpisodeSourceRecord | undefined> {
    const row = await db.first<SourceRow>('SELECT * FROM episode_sources WHERE id = ?', [id]);
    return row ? sourceFromRow(row) : undefined;
  }

  async function findSourceDuplicate(
    episodeId: number,
    providerName: string,
  ): Promise<EpisodeSourceRecord | undefined> {
    const row = await db.first<SourceRow>(
      'SELECT * FROM episode_sources WHERE episode_id = ? AND provider_name = ?',
      [episodeId, providerName],
    );
    return row ? sourceFromRow(row) : undefined;
  }

  async function sourcesForEpisode(
    episodeId: number,
    onlyActive: boolean,
  ): Promise<EpisodeSourceRecord[]> {
    const sql = onlyActive
      ? 'SELECT * FROM episode_sources WHERE episode_id = ? AND is_active = 1 ORDER BY provider_name ASC, id ASC'
      : 'SELECT * FROM episode_sources WHERE episode_id = ? ORDER BY provider_name ASC, id ASC';
    const rows = await db.all<SourceRow>(sql, [episodeId]);
    return rows.map(sourceFromRow);
  }

  async function insertEpisodeSource(
    episodeId: number,
    providerName: string,
    embedUrl: string,
  ): Promise<EpisodeSourceRecord> {
    const result = await db.run(
      `INSERT INTO episode_sources (episode_id, provider_name, embed_url, is_active)
       VALUES (?, ?, ?, 1)`,
      [episodeId, providerName, embedUrl],
    );
    const created = await findSourceById(result.lastInsertRowid);
    if (!created) throw new Error('Inserting episode source failed');
    return created;
  }

  async function setSourceActive(id: number, isActive: boolean): Promise<boolean> {
    const result = await db.run('UPDATE episode_sources SET is_active = ? WHERE id = ?', [
      isActive ? 1 : 0,
      id,
    ]);
    return result.changes > 0;
  }

  async function deleteSource(id: number): Promise<boolean> {
    const result = await db.run('DELETE FROM episode_sources WHERE id = ?', [id]);
    return result.changes > 0;
  }

  // ---- admin users ---------------------------------------------------------

  async function findAdminByEmail(
    email: string,
  ): Promise<(AdminUserRecord & { passwordHash: string }) | undefined> {
    const row = await db.first<AdminRow>('SELECT * FROM admin_users WHERE email = ?', [email]);
    return row ? adminFromRow(row) : undefined;
  }

  async function findAdminById(
    id: number,
  ): Promise<(AdminUserRecord & { passwordHash: string }) | undefined> {
    const row = await db.first<AdminRow>('SELECT * FROM admin_users WHERE id = ?', [id]);
    return row ? adminFromRow(row) : undefined;
  }

  async function insertAdminUser(
    email: string,
    passwordHash: string,
    role: string,
  ): Promise<AdminUserRecord> {
    const result = await db.run(
      'INSERT INTO admin_users (email, password_hash, role) VALUES (?, ?, ?)',
      [email, passwordHash, role],
    );
    const created = await findAdminById(result.lastInsertRowid);
    if (!created) throw new Error('Inserting admin user failed');
    const { passwordHash: _ignored, ...user } = created;
    return user;
  }

  // ---- sitemap -------------------------------------------------------------

  async function sitemapEntries(): Promise<SitemapEntries> {
    const animeRows = await db.all<{ slug: string; updated_at: string }>(
      'SELECT slug, updated_at FROM anime ORDER BY id LIMIT 5000',
    );
    const episodeRows = await db.all<{ id: number; created_at: string }>(
      'SELECT id, created_at FROM episodes ORDER BY id LIMIT 20000',
    );
    return {
      animes: animeRows.map((row) => ({ slug: row.slug, updatedAt: row.updated_at })),
      episodes: episodeRows.map((row) => ({ id: row.id, createdAt: row.created_at })),
    };
  }

  return {
    findAnimeBySlug,
    findAnimeByAnilistId,
    findAnimeByAniListLinkId,
    linkAnimeToAniList,
    findAnimeByExternalId,
    attachAnimeExternalId,
    findAnimeById,
    insertAnime,
    updateAnimeMetadata,
    deleteAnime,
    listAnime,
    countAnime,
    countEpisodes,
    countActiveSources,
    sourceCoverage,
    countAdmins,
    findEpisodeById,
    findEpisodeDuplicate,
    insertEpisode,
    updateEpisodeTitleIfEmpty,
    deleteEpisode,
    episodesForAnime,
    episodesForAnimeAdmin,
    episodeNeighbors,
    recentEpisodes,
    findSourceById,
    findSourceDuplicate,
    sourcesForEpisode,
    insertEpisodeSource,
    setSourceActive,
    deleteSource,
    findAdminByEmail,
    findAdminById,
    insertAdminUser,
    sitemapEntries,
  };
}

export type Repositories = ReturnType<typeof createRepositories>;
