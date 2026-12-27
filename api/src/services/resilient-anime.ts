/**
 * Keep AniList as the canonical metadata source, with Kitsu as a discovery
 * fallback for trending, popular and search when AniList is unavailable.
 */
import type { AniListAnime, AniListService } from './anilist';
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
    try { return await this.primary.search(q, page, perPage); }
    catch { return this.fallback.search(q, page, perPage); }
  }

  async byGenre(genre: string, page = 1, perPage = 24): Promise<{ items: AniListAnime[]; hasNextPage: boolean }> {
    try { return await this.primary.byGenre(genre, page, perPage); }
    catch { return this.fallback.byGenre(genre, page, perPage); }
  }

  byId(anilistId: number) {
    return this.primary.byId(anilistId);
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
