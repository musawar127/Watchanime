/**
 * Keep AniList as the canonical metadata source, with Kitsu as a discovery
 * fallback for trending, popular and search when AniList is unavailable.
 */
import type { AiringScheduleItem, AniListAnime, AniListService, EpisodeCatalogItem } from './anilist';
import { KitsuAnimeService } from './kitsu';

export class ResilientAnimeService implements AniListService {
  constructor(
    private readonly primary: AniListService,
    private readonly fallback: KitsuAnimeService,
  ) {}

  async trending(perPage = 24): Promise<AniListAnime[]> {
    try { return await this.primary.trending(perPage); }
    catch { return this.fallback.trending(perPage); }
  }

  async popular(perPage = 24): Promise<AniListAnime[]> {
    try { return await this.primary.popular(perPage); }
    catch { return this.fallback.popular(perPage); }
  }

  async search(q: string, page = 1, perPage = 24): Promise<{ items: AniListAnime[]; hasNextPage: boolean }> {
    let primary: { items: AniListAnime[]; hasNextPage: boolean };
    try {
      primary = await this.primary.search(q, page, perPage);
    } catch {
      return this.fallback.search(q, page, perPage);
    }

    // Search Kitsu as well, even when AniList returns partial results, so an
    // anime missing from AniList can still be discovered and imported.
    try {
      const backup = await this.fallback.search(q, page, perPage);
      const titleKeys = new Set(
        primary.items.flatMap((anime) =>
          [anime.title, anime.altTitles.english, anime.altTitles.romaji, anime.altTitles.native]
            .filter((value): value is string => Boolean(value))
            .map((value) => value.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()),
        ),
      );
      const additional = backup.items.filter((anime) => {
        const aliases = [anime.title, anime.altTitles.english, anime.altTitles.romaji, anime.altTitles.native]
          .filter((value): value is string => Boolean(value))
          .map((value) => value.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim());
        if (aliases.some((alias) => titleKeys.has(alias))) return false;
        aliases.forEach((alias) => titleKeys.add(alias));
        return true;
      });
      return {
        items: [...primary.items, ...additional].slice(0, 50),
        hasNextPage: primary.hasNextPage || backup.hasNextPage,
      };
    } catch {
      return primary;
    }
  }

  async byGenre(genre: string, page = 1, perPage = 24): Promise<{ items: AniListAnime[]; hasNextPage: boolean }> {
    try { return await this.primary.byGenre(genre, page, perPage); }
    catch { return this.fallback.byGenre(genre, page, perPage); }
  }

  byId(anilistId: number) {
    // Kitsu records use negative IDs to avoid colliding with AniList IDs.
    return anilistId < 0 ? this.fallback.byId(Math.abs(anilistId)) : this.primary.byId(anilistId);
  }

  async episodeCatalog(anime: AniListAnime): Promise<EpisodeCatalogItem[]> {
    // Kitsu discovery records carry a negative ID to distinguish them from AniList IDs.
    if (anime.anilistId < 0) {
      const kitsuId = Math.abs(anime.anilistId);
      const catalog = await this.fallback.episodes(kitsuId);
      if (catalog.length > 0) return catalog;

      // Some Kitsu records expose an episodeCount but have no episode resources.
      // Preserve the episode list instead of leaving the anime with zero rows;
      // these entries are numbered placeholders, not claimed episode titles.
      const metadata = await this.fallback.byId(kitsuId);
      const planned = metadata?.episodesPlanned ?? 0;
      if (!Number.isFinite(planned) || planned < 1) return [];
      const count = Math.min(Math.trunc(planned), 150);
      return Array.from({ length: count }, (_, index) => ({
        externalId: `kitsu-${kitsuId}-planned-${index + 1}`,
        episodeNumber: index + 1,
        seasonNumber: 1,
        title: `Episode ${index + 1}`,
        airDate: null,
        length: null,
        thumbnail: null,
      }));
    }

    const normalize = (value: string | null | undefined): string =>
      (value ?? '')
        .normalize('NFKD')
        .replace(/[\\u0300-\\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, ' ')
        .trim();

    const wanted = new Set(
      [anime.title, anime.altTitles.english, anime.altTitles.romaji, anime.altTitles.native]
        .map(normalize)
        .filter(Boolean),
    );
    if (!wanted.size) return [];

    // Search several known title variants; only exact title/alias matches are accepted.
    for (const term of [anime.title, anime.altTitles.english, anime.altTitles.romaji]) {
      if (!term) continue;
      const { items } = await this.fallback.search(term, 1, 20);
      const match = items.find((candidate) =>
        [candidate.title, candidate.altTitles.english, candidate.altTitles.romaji, candidate.altTitles.native]
          .some((title) => !!title && wanted.has(normalize(title))),
      );
      if (match?.anilistId && match.anilistId < 0) {
        return this.fallback.episodes(Math.abs(match.anilistId));
      }
    }
    return [];
  }

  async airingSchedule(from: number, to: number, perPage = 50): Promise<AiringScheduleItem[]> {
    if (!this.primary.airingSchedule) return [];
    try { return await this.primary.airingSchedule(from, to, perPage); }
    catch { return []; }
  }

  async bestTitleMatch(term: string): Promise<AniListAnime | null> {
    const target = term.trim();
    if (!target) return null;
    const { items } = await this.search(target, 1, 10);
    const normalized = target.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    return items.find((item) =>
      item.slug === normalized ||
      (item.altTitles.english?.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') === normalized)
    ) ?? null;
  }
}
