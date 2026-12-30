/**
 * Scheduled catalogue synchronization.
 * Metadata and episode names come from AniList/Kitsu APIs. Video sources are
 * generated only from a configured provider's documented embed URL pattern.
 */
import { createD1Db } from '../db/d1';
import { createRepositories, type Repositories } from '../db/repositories';
import { parseAllowedHosts, validateEmbedUrl } from '../lib/embed-url';
import type { AniListAnime, AniListService, EpisodeCatalogItem } from '../services/anilist';
import type { AnimeRecord, EpisodeType } from '../types';

export interface EpisodeSourceCandidate {
  anilistId: number;
  seasonNumber: number;
  episodeNumber: number;
  episodeType: EpisodeType;
  title?: string;
  providerName: string;
  embedUrl: string;
  /** Existing episode row supplied by the catalogue pass to avoid a redundant D1 lookup. */
  episodeId?: number;
}

export interface SyncContext {
  log: (...args: unknown[]) => void;
  repos: Repositories;
  allowedHosts: string[];
}

export interface EpisodeSourceConnector {
  readonly id: string;
  readonly displayName: string;
  readonly enabled: boolean;
  fetchEpisodeSources(ctx: SyncContext, anime: AnimeRecord): Promise<EpisodeSourceCandidate[]>;
}

/**
 * Resolve a Kitsu record through Kitsu's own cross-reference graph.
 * Only a single distinct externalSite=anilist/anime ID is accepted.
 * Title similarity is deliberately not used to assign provider IDs.
 */
async function resolveKitsuAniListId(kitsuId: number): Promise<number | null> {
  const id = Math.abs(Math.trunc(kitsuId));
  if (!Number.isSafeInteger(id) || id < 1) return null;
  const response = await fetch(`https://kitsu.io/api/edge/anime/${id}/mappings`, {
    headers: { accept: 'application/vnd.api+json', 'user-agent': 'Watchanime/1.0 (metadata cross-reference)' },
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error('Kitsu mapping endpoint returned HTTP ' + response.status);
  const payload = await response.json() as {
    data?: Array<{ attributes?: { externalSite?: string | null; externalId?: string | null } }>;
  };
  const ids = [...new Set((payload.data ?? [])
    .filter((mapping) => mapping.attributes?.externalSite === 'anilist/anime')
    .map((mapping) => Number(mapping.attributes?.externalId))
    .filter((value) => Number.isSafeInteger(value) && value > 0))];
  return ids.length === 1 ? ids[0] : null;
}

/**
 * MegaVid uses the URL shape explicitly supplied and tested by the site owner:
 * https://megavid.buzz/ani/{AniList ID}/{episode}/sub
 *
 * This only creates iframe/embed candidates; it does not inspect, extract, or
 * proxy the provider's underlying video stream. Provider availability can vary.
 */
const megaVidEmbedConnector: EpisodeSourceConnector = {
  id: 'megavid-embed-pattern',
  displayName: 'MegaVid episode embeds',
  enabled: true,
  async fetchEpisodeSources(ctx, anime) {
    const providerId = anime.anilistLinkedId ?? (anime.anilistId > 0 ? anime.anilistId : null);
    if (!providerId) return [];

    const episodes = await ctx.repos.episodesForAnime(anime.id);
    return episodes
      .filter((episode) => episode.episodeType === 'EPISODE' && episode.episodeNumber >= 1)
      .slice(0, 150)
      .map((episode) => ({
        anilistId: providerId,
        episodeId: episode.id,
        seasonNumber: episode.seasonNumber,
        episodeNumber: episode.episodeNumber,
        episodeType: episode.episodeType,
        title: episode.title,
        providerName: 'MegaVid',
        embedUrl: `https://megavid.buzz/ani/${providerId}/${episode.episodeNumber}/sub`,
      }));
  },
};

// Connectors are automatically run by the scheduled three-hour sync.
export const connectorRegistry: EpisodeSourceConnector[] = [megaVidEmbedConnector];

export interface SyncEnv {
  DB: Parameters<typeof createD1Db>[0];
  EMBED_ALLOWED_HOSTS?: string;
}

function storedAnimeLookup(
  record: NonNullable<Awaited<ReturnType<Repositories['findAnimeById']>>>,
): AniListAnime {
  return {
    anilistId: record.anilistId,
    slug: record.slug,
    title: record.title,
    altTitles: { romaji: null, english: null, native: null },
    description: record.description,
    poster: record.poster,
    banner: record.banner,
    genres: record.genres,
    releaseYear: record.releaseYear,
    status: record.status,
    averageScore: null,
    episodesPlanned: null,
    format: null,
    popularity: null,
  };
}

async function importAnimeMetadata(
  repos: Repositories,
  anime: AniListAnime,
): Promise<{ animeId: number; created: boolean } | null> {
  const existing = await repos.findAnimeByAnilistId(anime.anilistId);
  if (existing) return { animeId: existing.id, created: false };

  // If this AniList ID already belongs to a Kitsu-backed row, reuse that row.
  if (anime.anilistId > 0) {
    const linked = await repos.findAnimeByAniListLinkId(anime.anilistId);
    if (linked) return { animeId: linked.id, created: false };
  }

  // Avoid unique-slug collisions between aliases/sequels; never overwrite an existing record.
  if (await repos.findAnimeBySlug(anime.slug)) return null;

  const created = await repos.insertAnime({
    anilistId: anime.anilistId,
    metadataSource: anime.anilistId < 0 ? 'kitsu' : 'anilist',
    slug: anime.slug,
    title: anime.title,
    description: anime.description,
    poster: anime.poster,
    banner: anime.banner,
    genres: anime.genres,
    releaseYear: anime.releaseYear,
    status: anime.status,
  });
  return { animeId: created.id, created: true };
}

/**
 * Prefer the Kitsu episode resource list. If it is unavailable or empty,
 * use the explicitly linked AniList record's episode count for TV formats.
 * These are visibly generic numbered placeholders, never fabricated titles.
 */
async function episodeCatalogueForRecord(
  animeService: AniListService,
  record: AnimeRecord,
): Promise<EpisodeCatalogItem[]> {
  const catalogue = animeService.episodeCatalog
    ? await animeService.episodeCatalog(storedAnimeLookup(record))
    : [];
  if (catalogue.length > 0 || !record.anilistLinkedId) return catalogue;

  const canonical = await animeService.byId(record.anilistLinkedId);
  if (!canonical || !['TV', 'ONA', 'TV_SHORT'].includes(canonical.format ?? '')) return [];
  const planned = canonical.episodesPlanned ?? 0;
  if (!Number.isInteger(planned) || planned < 1) return [];
  const count = Math.min(planned, 150);
  return Array.from({ length: count }, (_, index) => ({
    externalId: `anilist-${canonical.anilistId}-planned-${index + 1}`,
    episodeNumber: index + 1,
    seasonNumber: 1,
    title: `Episode ${index + 1}`,
    airDate: null,
    length: null,
    thumbnail: null,
  }));
}

async function importEpisodeMetadata(
  repos: Repositories,
  animeId: number,
  items: EpisodeCatalogItem[],
): Promise<number> {
  let imported = 0;
  for (const item of items.slice(0, 150)) {
    if (!Number.isInteger(item.episodeNumber) || item.episodeNumber < 0) continue;
    const seasonNumber = Number.isInteger(item.seasonNumber) && item.seasonNumber > 0
      ? item.seasonNumber
      : 1;
    const existing = await repos.findEpisodeDuplicate(animeId, seasonNumber, item.episodeNumber, 'EPISODE');
    if (existing) {
      if (item.title) await repos.updateEpisodeTitleIfEmpty(existing.id, item.title);
      continue;
    }
    await repos.insertEpisode({
      animeId,
      episodeNumber: item.episodeNumber,
      seasonNumber,
      episodeType: 'EPISODE',
      title: item.title || 'Episode ' + item.episodeNumber,
    });
    imported += 1;
  }
  return imported;
}

async function applyCandidate(
  ctx: SyncContext,
  candidate: EpisodeSourceCandidate,
): Promise<'imported' | 'skipped' | 'rejected'> {
  const validation = validateEmbedUrl(candidate.embedUrl, ctx.allowedHosts);
  if (!validation.valid) {
    ctx.log('[sync] rejected candidate from ' + candidate.providerName + ': ' + validation.reason);
    return 'rejected';
  }
  // The MegaVid catalogue connector passes the episode row it just read.
  // This avoids a second anime-ID lookup for every episode (Kitsu rows use
  // negative internal metadata IDs plus a separate positive AniList link ID).
  let episodeId = candidate.episodeId;
  if (!episodeId) {
    const anime = await ctx.repos.findAnimeByAnilistId(candidate.anilistId)
      ?? await ctx.repos.findAnimeByAniListLinkId(candidate.anilistId);
    if (!anime) return 'skipped';
    const existing = await ctx.repos.findEpisodeDuplicate(
      anime.id, candidate.seasonNumber, candidate.episodeNumber, candidate.episodeType,
    );
    const episode = existing ?? (await ctx.repos.insertEpisode({
      animeId: anime.id,
      episodeNumber: candidate.episodeNumber,
      seasonNumber: candidate.seasonNumber,
      episodeType: candidate.episodeType,
      title: candidate.title ?? '',
    }));
    episodeId = episode.id;
  }
  if (await ctx.repos.findSourceDuplicate(episodeId, candidate.providerName)) return 'skipped';
  await ctx.repos.insertEpisodeSource(
    episodeId, candidate.providerName, validation.normalizedUrl ?? candidate.embedUrl,
  );
  return 'imported';
}

/**
 * Runs every three hours: imports trending/popular catalogue records, fills
 * available episode metadata, maps Kitsu IDs to AniList IDs using Kitsu's
 * authoritative cross-reference endpoint, then applies enabled embed patterns.
 */
export async function runScheduledSync(env: SyncEnv, animeService: AniListService): Promise<void> {
  const startedAt = new Date().toISOString();
  const repos = createRepositories(createD1Db(env.DB));
  const ctx: SyncContext = {
    log: console.log,
    repos,
    allowedHosts: [...new Set([...parseAllowedHosts(env.EMBED_ALLOWED_HOSTS), 'megavid.buzz'])],
  };

  let animeCreated = 0;
  let episodesCreated = 0;
  let episodeLookups = 0;
  let catalogueErrors = 0;
  let idMappingLookups = 0;
  let idsLinked = 0;
  let idMappingConflicts = 0;
  const newlyImportedIds: number[] = [];

  try {
    const [trending, popular] = await Promise.all([
      animeService.trending(30),
      animeService.popular(30),
    ]);
    const unique = new Map<number, AniListAnime>();
    for (const item of [...trending, ...popular]) unique.set(item.anilistId, item);

    for (const item of [...unique.values()].slice(0, 30)) {
      try {
        const imported = await importAnimeMetadata(repos, item);
        if (!imported) continue;
        if (imported.created) {
          animeCreated += 1;
          newlyImportedIds.push(imported.animeId);
        }

      } catch (error) {
        catalogueErrors += 1;
        console.error('[sync] catalogue item failed (' + item.anilistId + ')', error);
      }
    }
  } catch (error) {
    catalogueErrors += 1;
    console.error('[sync] metadata catalogue fetch failed', error);
  }

  // Map saved Kitsu records through Kitsu's explicit AniList cross-reference.
  // Never guess from title alone, and never overwrite the original Kitsu ID.
  try {
    const library = await repos.listAnime({ q: '', page: 1, perPage: 500 });
    for (const record of library.items) {
      if (record.metadataSource !== 'kitsu' || record.anilistId >= 0 || record.anilistLinkedId !== null) continue;
      try {
        const mappedId = await resolveKitsuAniListId(Math.abs(record.anilistId));
        idMappingLookups += 1;
        if (!mappedId) continue;
        const linkedOwner = await repos.findAnimeByAniListLinkId(mappedId);
        const canonicalRecord = await repos.findAnimeByAnilistId(mappedId);
        if ((linkedOwner && linkedOwner.id !== record.id) || (canonicalRecord && canonicalRecord.id !== record.id)) {
          idMappingConflicts += 1;
          console.warn('[sync] AniList mapping conflict; left unlinked', record.title, mappedId);
          continue;
        }
        await repos.linkAnimeToAniList(record.id, mappedId);
        idsLinked += 1;
        console.log('[sync] linked Kitsu anime ID ' + Math.abs(record.anilistId) + ' to AniList ID ' + mappedId);
      } catch (error) {
        catalogueErrors += 1;
        console.error('[sync] Kitsu ID mapping failed (' + record.anilistId + ')', error);
      }
    }
  } catch (error) {
    catalogueErrors += 1;
    console.error('[sync] Kitsu ID mapping library scan failed', error);
  }

  // Newly discovered anime get episode metadata immediately (up to four per run).
  // The remaining budget rotates through the saved library so older entries are not starved.
  if (animeService.episodeCatalog) {
    const processedAnimeIds = new Set<number>();
    for (const animeId of newlyImportedIds.slice(0, 4)) {
      try {
        const record = await repos.findAnimeById(animeId);
        if (!record) continue;
        const episodeItems = await episodeCatalogueForRecord(animeService, record);
        episodeLookups += 1;
        episodesCreated += await importEpisodeMetadata(repos, record.id, episodeItems);
        processedAnimeIds.add(record.id);
      } catch (error) {
        catalogueErrors += 1;
        console.error('[sync] new anime episode catalogue failed (' + animeId + ')', error);
      }
    }

    // Backfill the complete saved library each three-hour run. The importer is idempotent:
    // existing episodes are preserved and only missing records/titles are added.
    // Keep a ceiling so unusually large libraries do not create an unbounded run.
    const batchSize = 30;
    try {
      const librarySummary = await repos.listAnime({ q: '', page: 1, perPage: 1 });
      const batchCount = Math.max(1, Math.ceil(librarySummary.total / batchSize));
      const threeHourSlot = Math.floor(Date.now() / (3 * 60 * 60 * 1000));
      const batchPage = (threeHourSlot % batchCount) + 1;
      const batch = await repos.listAnime({ q: '', page: batchPage, perPage: batchSize });

      for (const record of batch.items) {
        if (processedAnimeIds.has(record.id)) continue;
        try {
          const episodeItems = await animeService.episodeCatalog(storedAnimeLookup(record));
          episodeLookups += 1;
          episodesCreated += await importEpisodeMetadata(repos, record.id, episodeItems);
        } catch (error) {
          catalogueErrors += 1;
          console.error('[sync] episode catalogue failed (' + record.anilistId + ')', error);
        }
      }
      console.log('[sync] episode catalogue batch ' + batchPage + '/' + batchCount +
        ' checked ' + batch.items.length + ' saved anime');
    } catch (error) {
      catalogueErrors += 1;
      console.error('[sync] episode catalogue batch failed', error);
    }
  }

  let sourcesImported = 0;
  let sourcesSkipped = 0;
  let sourcesRejected = 0;
  const enabled = connectorRegistry.filter((connector) => connector.enabled);
  for (const connector of enabled) {
    try {
      console.log('[sync] running automatic embed connector ' + connector.id);
      const library = await repos.listAnime({ q: '', page: 1, perPage: 500 });
      for (const anime of library.items) {
        try {
          const candidates = await connector.fetchEpisodeSources(ctx, anime);
          for (const candidate of candidates) {
            const outcome = await applyCandidate(ctx, candidate);
            if (outcome === 'imported') sourcesImported += 1;
            else if (outcome === 'skipped') sourcesSkipped += 1;
            else sourcesRejected += 1;
          }
        } catch (error) {
          // One bad D1 read or provider record must not cancel source coverage
          // for every remaining anime in this scheduled run.
          console.error('[sync] source connector failed for anime ' + anime.id, error instanceof Error
            ? { name: error.name, message: error.message, stack: error.stack }
            : String(error));
        }
      }
    } catch (error) {
      console.error('[sync] source connector ' + connector.id + ' failed', error);
    }
  }

  console.log(
    '[sync] ' + startedAt + ' complete: animeCreated=' + animeCreated +
    ' episodesCreated=' + episodesCreated + ' episodeLookups=' + episodeLookups + ' catalogueErrors=' + catalogueErrors +
    ' idMappingLookups=' + idMappingLookups + ' idsLinked=' + idsLinked + ' idMappingConflicts=' + idMappingConflicts +
    ' sourceConnectors=' + enabled.length + ' sourcesImported=' + sourcesImported +
    ' sourcesSkipped=' + sourcesSkipped + ' sourcesRejected=' + sourcesRejected,
  );
}
