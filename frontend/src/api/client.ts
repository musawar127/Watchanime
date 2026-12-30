/**
 * Single typed API client for the whole SPA.
 *
 * - Default mode: relative `/api` requests (Vite dev proxy locally, Cloudflare
 *   Pages `_redirects` proxy in production).
 * - Cross-origin mode: set VITE_API_BASE_URL at build time.
 * - The admin token is attached only to /api/admin/* calls.
 * - Embed URLs are re-validated client-side before any iframe is rendered.
 */

import { getAdminToken } from '../lib/admin-auth';
import type {
  AdminAnimeDetailResponse,
  AiringScheduleItem,
  AdminAnimeListResponse,
  AdminEpisodePayload,
  AdminLoginResponse,
  AdminStats,
  AdminUser,
  BulkEpisodeRangePayload,
  BulkEpisodeResult,
  ManualAnimePayload,
  AnimeDetailResponse,
  AnimeRecord,
  EpisodeFeedItem,
  EpisodeSourceAdmin,
  EpisodeWatchResponse,
  GenresResponse,
  GenreResponse,
  SearchResponse,
} from '../lib/types';

const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/+$/, '');

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = { accept: 'application/json' };
  if (init.body) headers['content-type'] = 'application/json';
  for (const [key, value] of Object.entries(init.headers ?? {})) {
    if (typeof value === 'string') headers[key] = value;
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, { ...init, headers });
  } catch {
    throw new ApiError(0, 'NETWORK', 'Could not reach the Watchanime API.');
  }

  if (!response.ok) {
    let code = `HTTP_${response.status}`;
    let message = `Request failed (${response.status}).`;
    try {
      const body = (await response.json()) as { error?: { code?: string; message?: string } };
      if (body?.error) {
        if (body.error.code) code = body.error.code;
        if (body.error.message) message = body.error.message;
      }
    } catch {
      // non-JSON error body — keep defaults
    }
    throw new ApiError(response.status, code, message);
  }
  return (await response.json()) as T;
}

function adminHeaders(): Record<string, string> {
  const token = getAdminToken();
  return token ? { authorization: `Bearer ${token}` } : {};
}

/**
 * Client-side iframe host re-validation — mirrors the backend allowlist check.
 * The iframe is only rendered when BOTH the server and this check agree.
 */
export function isEmbedUrlAllowed(url: string, allowedHosts: string[]): boolean {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.toLowerCase();
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    return allowedHosts.some((entry) => {
      const base = entry.trim().toLowerCase();
      if (!base) return false;
      return host === base || host.endsWith('.' + base);
    });
  } catch {
    return false;
  }
}

export const api = {
  trending: () => request<{ anime: SearchResponse['anime'] }>('/api/anime/trending'),
  popular: () => request<{ anime: SearchResponse['anime'] }>('/api/anime/popular'),
  latestEpisodes: () => request<{ episodes: EpisodeFeedItem[] }>('/api/episodes/recent?limit=12'),
  airingSchedule: (from?: number, to?: number) => {
    const params = new URLSearchParams();
    if (from !== undefined) params.set('from', String(from));
    if (to !== undefined) params.set('to', String(to));
    return request<{ items: AiringScheduleItem[]; from: number; to: number; provider: string }>(`/api/airing?${params.toString()}`);
  },
  search: (q: string, page = 1) =>
    request<SearchResponse>(`/api/search?q=${encodeURIComponent(q)}&page=${page}`),
  genres: () => request<GenresResponse>('/api/genres'),
  genre: (slug: string, page = 1) =>
    request<GenreResponse>(`/api/genre/${encodeURIComponent(slug)}?page=${page}`),
  anime: (slug: string) => request<AnimeDetailResponse>(`/api/anime/${encodeURIComponent(slug)}`),
  episode: (id: string) => request<EpisodeWatchResponse>(`/api/episodes/${encodeURIComponent(id)}`),

  extras: {
    quote: () => request<{ quote: { quote: string; character: string; anime: string; provider: string }; attribution: string }>('/api/extras/quote'),
    image: (provider = 'nekosbest') => request<{ image: { url: string; provider: string } }>(`/api/extras/image?provider=${encodeURIComponent(provider)}`),
    news: () => request<{ items: Array<{ title: string; url: string; publishedAt: string | null; provider: string }> }>('/api/extras/news'),
    shikimoriSearch: (q: string) => request<{ results: Array<{ id: string; name: string; russian: string | null; url: string; score: number | null; poster: string | null; provider: string }> }>(`/api/extras/shikimori/search?q=${encodeURIComponent(q)}`),
    mangaSearch: (q: string) => request<{ results: Array<{ id: string; title: string; description: string; cover: string | null; url: string; provider: string }> }>(`/api/extras/manga/search?q=${encodeURIComponent(q)}`),
    ghibliFilms: () => request<{ films: Array<{ id: string; title: string; originalTitle: string; description: string; releaseDate: string | null; image: string | null; provider: string }> }>('/api/extras/ghibli/films'),
    artwork: (q: string) => request<{ posts: Array<{ id: number; imageUrl: string; postUrl: string; tags: string[]; score: number; provider: string }> }>(`/api/extras/artwork?q=${encodeURIComponent(q)}`),
    facts: (anime: string) => request<{ facts: Array<{ id: number; fact: string }> }>(`/api/extras/facts/${encodeURIComponent(anime)}`),
    factAnimeList: () => request<{ animes: Array<{ name: string; image: string | null; provider: string }> }>('/api/extras/facts/animes'),
    identify: (imageUrl: string) => request<{ results: Array<{ anilistId: number | null; title: string | null; episode: number | string | null; similarity: number | null; provider: string }> }>('/api/extras/identify', {
      method: 'POST', body: JSON.stringify({ imageUrl }),
    }),
  },

  admin: {
    setup: (setupKey: string, email: string, password: string) =>
      request<AdminLoginResponse>('/api/admin/setup', {
        method: 'POST',
        body: JSON.stringify({ setupKey, email, password }),
      }),
    login: (email: string, password: string) =>
      request<AdminLoginResponse>('/api/admin/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      }),
    me: () => request<{ user: AdminUser }>('/api/admin/me', { headers: adminHeaders() }),
    stats: () => request<AdminStats>('/api/admin/stats', { headers: adminHeaders() }),
    sourceCoverage: () => request<{ totalEpisodes: number; episodesWithSource: number; episodesWithoutSource: number; anime: Array<{ animeId: number; title: string; slug: string; episodeCount: number; withSource: number; withoutSource: number }> }>('/api/admin/source-coverage', { headers: adminHeaders() }),
    runBulkCatalogueSync: () => request<{ queued: boolean; message: string }>('/api/admin/sync/bulk', {
      method: 'POST', headers: adminHeaders(),
    }),
    listAnime: (q = '', page = 1, perPage = 20) =>
      request<AdminAnimeListResponse>(
        `/api/admin/anime?q=${encodeURIComponent(q)}&page=${page}&perPage=${perPage}`,
        { headers: adminHeaders() },
      ),
    getAnime: (id: number) =>
      request<AdminAnimeDetailResponse>(`/api/admin/anime/${id}`, { headers: adminHeaders() }),
    deleteAnime: (id: number) =>
      request<{ ok: boolean }>(`/api/admin/anime/${id}`, {
        method: 'DELETE',
        headers: adminHeaders(),
      }),
    importAnime: (anilistId: number) =>
      request<{ anime: AnimeRecord; alreadyImported: boolean }>('/api/admin/import', {
        method: 'POST',
        body: JSON.stringify({ anilistId }),
        headers: adminHeaders(),
      }),
    createManualAnime: (payload: ManualAnimePayload) =>
      request<{ anime: AnimeRecord; episodesCreated: number }>('/api/admin/manual-anime', {
        method: 'POST',
        body: JSON.stringify(payload),
        headers: adminHeaders(),
      }),
    bulkCreateEpisodes: (animeId: number, payload: BulkEpisodeRangePayload) =>
      request<BulkEpisodeResult>(`/api/admin/anime/${animeId}/episodes/bulk`, {
        method: 'POST',
        body: JSON.stringify(payload),
        headers: adminHeaders(),
      }),
    importEpisodeCatalogue: (animeId: number) =>
      request<BulkEpisodeResult>(`/api/admin/anime/${animeId}/episodes/import-catalogue`, {
        method: 'POST',
        headers: adminHeaders(),
      }),
    refreshAnime: (id: number) =>
      request<{ anime: AnimeRecord }>(`/api/admin/anime/${id}/refresh`, {
        method: 'POST',
        headers: adminHeaders(),
      }),
    linkAniList: (id: number, anilistId: number) =>
      request<{ anime: AnimeRecord }>(`/api/admin/anime/${id}/link-anilist`, {
        method: 'POST', body: JSON.stringify({ anilistId }), headers: adminHeaders(),
      }),
    addEpisode: (animeId: number, episode: AdminEpisodePayload) =>
      request<{ episode: { id: number } }>(`/api/admin/anime/${animeId}/episodes`, {
        method: 'POST',
        body: JSON.stringify(episode),
        headers: adminHeaders(),
      }),
    deleteEpisode: (id: number) =>
      request<{ ok: boolean }>(`/api/admin/episodes/${id}`, {
        method: 'DELETE',
        headers: adminHeaders(),
      }),
    addMegaVidSources: (animeId: number, payload: { anilistId: number; fromEpisode: number; toEpisode: number; seasonNumber: number }) =>
      request<{ episodesCreated: number; sourcesCreated: number; skipped: number; total: number }>(`/api/admin/anime/${animeId}/megavid-sources/bulk`, {
        method: 'POST',
        body: JSON.stringify(payload),
        headers: adminHeaders(),
      }),
    addSource: (episodeId: number, providerName: string, embedUrl: string) =>
      request<{ source: EpisodeSourceAdmin }>(`/api/admin/episodes/${episodeId}/sources`, {
        method: 'POST',
        body: JSON.stringify({ providerName, embedUrl }),
        headers: adminHeaders(),
      }),
    setSourceActive: (id: number, isActive: boolean) =>
      request<{ source: EpisodeSourceAdmin }>(`/api/admin/sources/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive }),
        headers: adminHeaders(),
      }),
    deleteSource: (id: number) =>
      request<{ ok: boolean }>(`/api/admin/sources/${id}`, {
        method: 'DELETE',
        headers: adminHeaders(),
      }),
  },
};
