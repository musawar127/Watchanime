/**
 * Kitsu JSON:API metadata fallback.
 * Used only for public discovery when AniList is unavailable. Kitsu is never
 * used as an episode or video source.
 */
import { AppError } from '../lib/errors';
import { slugify } from '../lib/slugify';
import type { AnimeStatus } from '../types';
import type { TtlCache } from './cache';
import type { AniListAnime, EpisodeCatalogItem } from './anilist';

const BASE = 'https://kitsu.io/api/edge';

interface KitsuResource {
  id: string;
  attributes?: {
    canonicalTitle?: string | null;
    titles?: { en?: string | null; en_us?: string | null; en_jp?: string | null; ja_jp?: string | null };
    synopsis?: string | null;
    posterImage?: { large?: string | null; original?: string | null; small?: string | null } | null;
    coverImage?: { large?: string | null; original?: string | null } | null;
    startDate?: string | null;
    status?: string | null;
    episodeCount?: number | null;
    averageRating?: string | number | null;
    userCount?: number | null;
    subtype?: string | null;
    // Episode resource attributes (same JSON:API endpoint).
    en_us?: string | null;
    seasonNumber?: number | null;
    number?: number | null;
    relativeNumber?: number | null;
    airdate?: string | null;
    length?: number | null;
    thumbnail?: { original?: string | null; large?: string | null; small?: string | null } | null;
  };
}
interface KitsuResponse {
  data?: KitsuResource[];
  links?: { next?: string | null };
}

function statusOf(value?: string | null): AnimeStatus {
  switch ((value ?? '').toLowerCase()) {
    case 'current': return 'RELEASING';
    case 'upcoming': return 'NOT_YET_RELEASED';
    case 'finished': return 'FINISHED';
    case 'unreleased': return 'NOT_YET_RELEASED';
    default: return 'FINISHED';
  }
}

export function mapKitsuAnime(item: KitsuResource): AniListAnime {
  const a = item.attributes ?? {};
  const id = Number(item.id);
  const title = a.canonicalTitle || a.titles?.en || a.titles?.en_jp || a.titles?.ja_jp || `Anime ${item.id}`;
  const year = a.startDate ? Number(a.startDate.slice(0, 4)) : NaN;
  const rating = a.averageRating == null ? NaN : Number(a.averageRating);
  return {
    // Negative IDs keep Kitsu discovery records distinct from AniList IDs in D1.
    anilistId: Number.isSafeInteger(id) ? -Math.abs(id) : -Math.abs(slugify(item.id, '1').length),
    slug: slugify(title, `kitsu-${item.id}`),
    title,
    altTitles: {
      romaji: a.titles?.en_jp ?? null,
      english: a.titles?.en ?? null,
      native: a.titles?.ja_jp ?? null,
    },
    description: (a.synopsis ?? '').replace(/<[^>]*>/g, '').slice(0, 2000),
    poster: a.posterImage?.original || a.posterImage?.large || a.posterImage?.small || '',
    banner: a.coverImage?.original || a.coverImage?.large || '',
    genres: [],
    releaseYear: Number.isFinite(year) ? year : null,
    status: statusOf(a.status),
    averageScore: Number.isFinite(rating) ? rating : null,
    episodesPlanned: typeof a.episodeCount === 'number' ? a.episodeCount : null,
    format: a.subtype?.toUpperCase() ?? null,
    popularity: typeof a.userCount === 'number' ? a.userCount : null,
  };
}

export class KitsuAnimeService {
  constructor(
    private readonly cache: TtlCache,
    private readonly fetchImpl: typeof globalThis.fetch = (...args: Parameters<typeof fetch>) => fetch(...args),
  ) {}

  private async request(path: string): Promise<KitsuResponse> {
    let response: Response;
    try {
      response = await this.fetchImpl(`${BASE}/${path}`, {
        headers: { accept: 'application/vnd.api+json', 'user-agent': 'Watchanime/1.0 (anime metadata)' },
        signal: AbortSignal.timeout(8000),
      });
    } catch (error) {
      const timedOut = error instanceof Error && error.name === 'TimeoutError';
      throw new AppError(
        502,
        'UPSTREAM_ERROR',
        timedOut ? 'Backup anime metadata provider timed out' : 'Failed to reach backup anime metadata provider',
      );
    }
    // Kitsu can return 404 for anime without a separately published episode
    // resource collection. Treat that as an empty catalogue so the resilient
    // service can use a clearly labelled planned-episode fallback instead.
    if (response.status === 404) return { data: [] };
    if (!response.ok) {
      throw new AppError(502, 'UPSTREAM_ERROR', `Backup metadata provider responded with HTTP ${response.status}`);
    }
    return await response.json() as KitsuResponse;
  }

  private async cached<T>(key: string, producer: () => Promise<T>): Promise<T> {
    const hit = await this.cache.get<T>(key);
    if (hit !== undefined) return hit;
    const value = await producer();
    await this.cache.set(key, value, 300);
    return value;
  }

  async byId(kitsuAnimeId: number): Promise<AniListAnime | null> {
    const id = Math.abs(Math.trunc(kitsuAnimeId));
    if (!Number.isSafeInteger(id) || id < 1) return null;
    return this.cached(`kitsu:id:${id}`, async () => {
      const result = await this.request(`anime?filter[id]=${id}&page[limit]=1`);
      const item = result.data?.[0];
      return item ? mapKitsuAnime(item) : null;
    });
  }

  async trending(perPage = 24): Promise<AniListAnime[]> {
    const size = Math.min(20, Math.max(1, perPage));
    return this.cached(`kitsu:trending:${size}`, async () => {
      const result = await this.request(`trending/anime?page[limit]=${size}`);
      return (result.data ?? []).map(mapKitsuAnime);
    });
  }

  async popular(perPage = 24): Promise<AniListAnime[]> {
    const size = Math.min(20, Math.max(1, perPage));
    return this.cached(`kitsu:popular:${size}`, async () => {
      const result = await this.request(`anime?sort=-userCount&page[limit]=${size}`);
      return (result.data ?? []).map(mapKitsuAnime);
    });
  }


  /**
   * Return episode names/numbers from Kitsu metadata only.
   * No video or streaming URLs are requested or returned.
   */
  async episodes(kitsuAnimeId: number): Promise<EpisodeCatalogItem[]> {
    const id = Math.abs(Math.trunc(kitsuAnimeId));
    if (!Number.isSafeInteger(id) || id < 1) return [];
    return this.cached(`kitsu:episodes:${id}`, async () => {
      const episodes: EpisodeCatalogItem[] = [];
      const pageSize = 20;
      const maxEpisodes = 500;

      for (let offset = 0; offset < maxEpisodes; offset += pageSize) {
        const result = await this.request(
          `anime/${id}/episodes?page[limit]=${pageSize}&page[offset]=${offset}`,
        );
        const page = result.data ?? [];
        for (let index = 0; index < page.length; index += 1) {
          const item = page[index];
          const attributes = item.attributes ?? {};
          const rawNumber = attributes.relativeNumber ?? attributes.number;
          const parsedNumber = Number(rawNumber);
          const parsedSeason = attributes.seasonNumber == null ? 1 : Number(attributes.seasonNumber);
          const length = attributes.length == null ? null : Number(attributes.length);
          episodes.push({
            externalId: item.id,
            episodeNumber: Number.isFinite(parsedNumber) && parsedNumber >= 0 ? parsedNumber : offset + index + 1,
            seasonNumber: Number.isFinite(parsedSeason) && parsedSeason > 0 ? parsedSeason : 1,
            title: attributes.canonicalTitle || attributes.titles?.en_us || attributes.titles?.en || attributes.titles?.en_jp || attributes.titles?.ja_jp || `Episode ${offset + index + 1}`,
            airDate: attributes.airdate ?? null,
            length: Number.isFinite(length) ? length : null,
            thumbnail: attributes.thumbnail?.original || attributes.thumbnail?.large || attributes.thumbnail?.small || null,
          });
        }
        if (page.length < pageSize || !result.links?.next) break;
      }

      return episodes.sort(
        (a, b) => a.seasonNumber - b.seasonNumber || a.episodeNumber - b.episodeNumber,
      );
    });
  }

  async byGenre(genre: string, page = 1, perPage = 24): Promise<{ items: AniListAnime[]; hasNextPage: boolean }> {
    const normalized = genre.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    if (!normalized) return { items: [], hasNextPage: false };
    const size = Math.min(20, Math.max(1, perPage));
    const currentPage = Math.max(1, page);
    return this.cached(`kitsu:genre:${normalized}:${currentPage}:${size}`, async () => {
      const offset = (currentPage - 1) * size;
      const result = await this.request(`anime?filter[genres]=${encodeURIComponent(normalized)}&sort=-userCount&page[limit]=${size}&page[offset]=${offset}`);
      return { items: (result.data ?? []).map(mapKitsuAnime), hasNextPage: Boolean(result.links?.next) };
    });
  }

  async search(q: string, page = 1, perPage = 24): Promise<{ items: AniListAnime[]; hasNextPage: boolean }> {
    const term = q.trim().slice(0, 100);
    if (term.length < 2) return { items: [], hasNextPage: false };
    const size = Math.min(20, Math.max(1, perPage));
    return this.cached(`kitsu:search:${term}:${page}:${size}`, async () => {
      const offset = (Math.max(1, page) - 1) * size;
      const result = await this.request(`anime?filter[text]=${encodeURIComponent(term)}&page[limit]=${size}&page[offset]=${offset}`);
      return { items: (result.data ?? []).map(mapKitsuAnime), hasNextPage: Boolean(result.links?.next) };
    });
  }
}
