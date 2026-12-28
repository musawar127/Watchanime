/**
 * AniList GraphQL integration (official API — https://docs.anilist.co).
 *
 * Metadata ONLY: titles, descriptions, covers, banners, genres, status, scores.
 * AniList is never used as a video source.
 *
 * Every response is mapped to our own model and cached to reduce upstream
 * requests (trending/popular/search: 5 min, details: 60 min). An internal
 * fixed-window limiter plus a single retry with backoff protect the upstream.
 */

import { AppError } from '../lib/errors';
import { slugify } from '../lib/slugify';
import type { AnimeStatus } from '../types';
import type { TtlCache } from './cache';
import { FixedWindowRateLimiter } from '../lib/rate-limit';

const ANILIST_ENDPOINT = 'https://graphql.anilist.co';

const MEDIA_FIELDS = `
  id
  title { romaji english native }
  description(asHtml: false)
  coverImage { extraLarge large }
  bannerImage
  genres
  seasonYear
  startDate { year }
  status
  format
  episodes
  averageScore
  popularity
`;

const QUERIES = {
  trending: `query Trending($perPage: Int) {
    Page(page: 1, perPage: $perPage) {
      media(type: ANIME, sort: TRENDING_DESC, isAdult: false) { ${MEDIA_FIELDS} }
    }
  }`,
  popular: `query Popular($perPage: Int) {
    Page(page: 1, perPage: $perPage) {
      media(type: ANIME, sort: POPULARITY_DESC, isAdult: false) { ${MEDIA_FIELDS} }
    }
  }`,
  search: `query Search($q: String!, $page: Int, $perPage: Int) {
    Page(page: $page, perPage: $perPage) {
      pageInfo { hasNextPage }
      media(search: $q, type: ANIME, sort: SEARCH_MATCH, isAdult: false) { ${MEDIA_FIELDS} }
    }
  }`,
  byGenre: `query Genre($genre: String!, $page: Int, $perPage: Int) {
    Page(page: $page, perPage: $perPage) {
      pageInfo { hasNextPage }
      media(type: ANIME, genre: $genre, sort: POPULARITY_DESC, isAdult: false) { ${MEDIA_FIELDS} }
    }
  }`,
  byId: `query Details($id: Int!) {
    Media(id: $id, type: ANIME) { ${MEDIA_FIELDS} }
  }`,
  airing: `query Airing($from: Int!, $to: Int!, $perPage: Int) {
    Page(page: 1, perPage: $perPage) {
      airingSchedules(airingAt_greater: $from, airingAt_lesser: $to, sort: TIME) {
        airingAt
        episode
        media {
          id
          title { romaji english native }
          coverImage { extraLarge large }
        }
      }
    }
  }`,
};

export interface AniListAnime {
  anilistId: number;
  slug: string;
  title: string;
  altTitles: { romaji: string | null; english: string | null; native: string | null };
  description: string;
  poster: string;
  banner: string;
  genres: string[];
  releaseYear: number | null;
  status: AnimeStatus;
  averageScore: number | null;
  episodesPlanned: number | null;
  format: string | null;
  popularity: number | null;
}

export interface AiringScheduleItem {
  anilistId: number;
  title: string;
  slug: string;
  poster: string;
  episode: number;
  airingAt: number;
}

export interface EpisodeCatalogItem {
  externalId: string;
  episodeNumber: number;
  seasonNumber: number;
  title: string;
  airDate: string | null;
  length: number | null;
  thumbnail: string | null;
}

export interface AniListService {
  trending(perPage?: number): Promise<AniListAnime[]>;
  popular(perPage?: number): Promise<AniListAnime[]>;
  search(q: string, page?: number, perPage?: number): Promise<{ items: AniListAnime[]; hasNextPage: boolean }>;
  byGenre(genre: string, page?: number, perPage?: number): Promise<{ items: AniListAnime[]; hasNextPage: boolean }>;
  byId(anilistId: number): Promise<AniListAnime | null>;
  bestTitleMatch(term: string): Promise<AniListAnime | null>;
  /** Optional episode metadata catalogue; it never includes video URLs. */
  episodeCatalog?(anime: AniListAnime): Promise<EpisodeCatalogItem[]>;
  /** Official airing schedule metadata; never includes video URLs. */
  airingSchedule?(from: number, to: number, perPage?: number): Promise<AiringScheduleItem[]>;
}

interface RawMedia {
  id: number;
  title?: { romaji?: string | null; english?: string | null; native?: string | null } | null;
  description?: string | null;
  coverImage?: { extraLarge?: string | null; large?: string | null } | null;
  bannerImage?: string | null;
  genres?: string[] | null;
  seasonYear?: number | null;
  startDate?: { year?: number | null } | null;
  status?: string | null;
  format?: string | null;
  episodes?: number | null;
  averageScore?: number | null;
  popularity?: number | null;
}

const KNOWN_STATUSES: readonly string[] = [
  'FINISHED',
  'RELEASING',
  'NOT_YET_RELEASED',
  'CANCELLED',
  'HIATUS',
];

function normalizeStatus(raw: string | null | undefined): AnimeStatus {
  const status = (raw ?? '').toUpperCase();
  return (KNOWN_STATUSES.find((candidate) => candidate === status) ?? 'FINISHED') as AnimeStatus;
}

/** Strips the light HTML markup AniList puts in descriptions and decodes entities. */
export function stripHtml(input: string | null | undefined): string {
  if (!input) return '';
  let text = input
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n')
    .replace(/<[^>]+>/g, '');
  text = text
    .replace(/&quot;/g, '"')
    .replace(/&#039;|&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/&hellip;/g, '…')
    .replace(/&mdash;/g, '—')
    .replace(/&amp;/g, '&');
  return text.replace(/\n{3,}/g, '\n\n').trim().slice(0, 2000);
}

/** Maps a raw AniList Media object to our model (pure — unit tested). */
export function mapAniListMedia(media: RawMedia): AniListAnime {
  const title =
    media.title?.romaji || media.title?.english || media.title?.native || `anime-${media.id}`;
  return {
    anilistId: media.id,
    slug: slugify(title, `anime-${media.id}`),
    title,
    altTitles: {
      romaji: media.title?.romaji ?? null,
      english: media.title?.english ?? null,
      native: media.title?.native ?? null,
    },
    description: stripHtml(media.description),
    poster: media.coverImage?.extraLarge || media.coverImage?.large || '',
    banner: media.bannerImage || '',
    genres: (media.genres ?? []).map((genre) => String(genre)),
    releaseYear: media.seasonYear ?? media.startDate?.year ?? null,
    status: normalizeStatus(media.status),
    averageScore: typeof media.averageScore === 'number' ? media.averageScore : null,
    episodesPlanned: typeof media.episodes === 'number' ? media.episodes : null,
    format: media.format ?? null,
    popularity: typeof media.popularity === 'number' ? media.popularity : null,
  };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function safeUpstreamErrorBody(body: string, contentType: string): string {
  if (!body) return '';
  if (contentType.toLowerCase().includes('json')) {
    try {
      const parsed = JSON.parse(body) as { errors?: Array<{ message?: string }> };
      const message = parsed.errors?.map((item) => item.message).filter(Boolean).join('; ');
      if (message) return message.slice(0, 300);
    } catch {
      // Fall through to a short, sanitized text preview.
    }
  }
  return body.replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 300);
}

export class GraphqlAniListService implements AniListService {
  private limiter = new FixedWindowRateLimiter(60_000, 25);

  constructor(
    private readonly cache: TtlCache,
    private readonly fetchImpl: typeof globalThis.fetch = (...args: Parameters<typeof fetch>) =>
      fetch(...args),
  ) {}

  private async gql<T>(query: string, variables: Record<string, unknown>): Promise<T> {
    if (!this.limiter.check('anilist').allowed) {
      throw new AppError(429, 'RATE_LIMITED', 'AniList request budget exceeded — please retry shortly');
    }
    const send = async (): Promise<Response> =>
      this.fetchImpl(ANILIST_ENDPOINT, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          accept: 'application/json',
          'user-agent': 'Watchanime/1.0 (https://watchanime-2jk.pages.dev; anime metadata)',
        },
        body: JSON.stringify({ query, variables }),
      });

    let response: Response;
    try {
      response = await send();
    } catch {
      throw new AppError(502, 'UPSTREAM_ERROR', 'Failed to reach AniList');
    }
    if (response.status === 429 || response.status >= 500) {
      await sleep(1200);
      try {
        response = await send();
      } catch {
        throw new AppError(502, 'UPSTREAM_ERROR', 'Failed to reach AniList');
      }
    }
    if (!response.ok) {
      const contentType = response.headers.get('content-type') ?? '';
      const cfRay = response.headers.get('cf-ray');
      const retryAfter = response.headers.get('retry-after');
      const body = safeUpstreamErrorBody(await response.text(), contentType);
      const diagnostics = [
        `HTTP ${response.status}`,
        body,
        cfRay ? `Ray ${cfRay}` : '',
        retryAfter ? `Retry after ${retryAfter}s` : '',
      ].filter(Boolean).join(' — ');
      console.error('[AniList] upstream request rejected', {
        status: response.status,
        contentType,
        cfRay,
        retryAfter,
        body: body.slice(0, 160),
      });
      throw new AppError(502, 'UPSTREAM_ERROR', `AniList request failed: ${diagnostics}`);
    }
    const json = (await response.json()) as {
      data?: T;
      errors?: Array<{ message?: string }>;
    };
    if (json.errors?.length) {
      throw new AppError(502, 'UPSTREAM_ERROR', `AniList error: ${json.errors[0]?.message ?? 'unknown'}`);
    }
    if (!json.data) {
      throw new AppError(502, 'UPSTREAM_ERROR', 'AniList returned no data');
    }
    return json.data;
  }

  private async cached<T>(key: string, ttlSeconds: number, producer: () => Promise<T>): Promise<T> {
    const hit = await this.cache.get<T>(key);
    if (hit !== undefined) return hit;
    const value = await producer();
    if (value !== null && value !== undefined) {
      await this.cache.set(key, value, ttlSeconds);
    }
    return value;
  }

  async trending(perPage = 24): Promise<AniListAnime[]> {
    const size = Math.min(50, Math.max(1, perPage));
    return this.cached(`trending:${size}`, 300, async () => {
      const data = await this.gql<{ Page: { media: RawMedia[] | null } }>(QUERIES.trending, {
        perPage: size,
      });
      return (data.Page?.media ?? []).map(mapAniListMedia);
    });
  }

  async popular(perPage = 24): Promise<AniListAnime[]> {
    const size = Math.min(50, Math.max(1, perPage));
    return this.cached(`popular:${size}`, 300, async () => {
      const data = await this.gql<{ Page: { media: RawMedia[] | null } }>(QUERIES.popular, {
        perPage: size,
      });
      return (data.Page?.media ?? []).map(mapAniListMedia);
    });
  }

  async search(q: string, page = 1, perPage = 24): Promise<{ items: AniListAnime[]; hasNextPage: boolean }> {
    const trimmed = q.trim().slice(0, 100);
    if (trimmed.length < 2) return { items: [], hasNextPage: false };
    return this.cached(`search:${trimmed}:${page}:${perPage}`, 600, async () => {
      const data = await this.gql<{
        Page: { pageInfo: { hasNextPage: boolean } | null; media: RawMedia[] | null };
      }>(QUERIES.search, { q: trimmed, page: Math.max(1, page), perPage });
      return {
        items: (data.Page?.media ?? []).map(mapAniListMedia),
        hasNextPage: data.Page?.pageInfo?.hasNextPage ?? false,
      };
    });
  }

  async byGenre(genre: string, page = 1, perPage = 24): Promise<{ items: AniListAnime[]; hasNextPage: boolean }> {
    return this.cached(`genre:${genre}:${page}:${perPage}`, 600, async () => {
      const data = await this.gql<{
        Page: { pageInfo: { hasNextPage: boolean } | null; media: RawMedia[] | null };
      }>(QUERIES.byGenre, { genre, page: Math.max(1, page), perPage });
      return {
        items: (data.Page?.media ?? []).map(mapAniListMedia),
        hasNextPage: data.Page?.pageInfo?.hasNextPage ?? false,
      };
    });
  }

  async byId(anilistId: number): Promise<AniListAnime | null> {
    const cached = await this.cache.get<AniListAnime>(`id:${anilistId}`);
    if (cached) return cached;
    const data = await this.gql<{ Media: RawMedia | null }>(QUERIES.byId, { id: anilistId });
    const media = data.Media;
    if (!media) return null;
    const mapped = mapAniListMedia(media);
    await this.cache.set(`id:${anilistId}`, mapped, 3600);
    return mapped;
  }

  async airingSchedule(from: number, to: number, perPage = 50): Promise<AiringScheduleItem[]> {
    const safeFrom = Math.max(0, Math.trunc(from));
    const safeTo = Math.max(safeFrom + 1, Math.trunc(to));
    const size = Math.min(50, Math.max(1, Math.trunc(perPage)));
    return this.cached(`airing:${safeFrom}:${safeTo}:${size}`, 300, async () => {
      const data = await this.gql<{
        Page: { airingSchedules: Array<{
          airingAt: number;
          episode: number;
          media: RawMedia | null;
        }> | null };
      }>(QUERIES.airing, { from: safeFrom, to: safeTo, perPage: size });
      return (data.Page?.airingSchedules ?? []).flatMap((entry) => {
        if (!entry.media) return [];
        const anime = mapAniListMedia(entry.media);
        return [{
          anilistId: anime.anilistId,
          title: anime.title,
          slug: anime.slug,
          poster: anime.poster,
          episode: entry.episode,
          airingAt: entry.airingAt,
        }];
      });
    });
  }

  async bestTitleMatch(term: string): Promise<AniListAnime | null> {
    const trimmed = term.trim();
    if (!trimmed) return null;
    const { items } = await this.search(trimmed, 1, 10);
    const target = slugify(trimmed, '');
    return (
      items.find(
        (item) =>
          item.slug === target ||
          (item.altTitles.english ? slugify(item.altTitles.english, '') === target : false),
      ) ?? null
    );
  }
}
