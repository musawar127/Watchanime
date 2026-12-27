/** Test fixtures: a stub AniList service + full app assembly on SQLite. */

import { createApp, type AppDeps } from '../../src/app';
import { createRepositories } from '../../src/db/repositories';
import { MemoryTtlCache } from '../../src/services/cache';
import { slugify } from '../../src/lib/slugify';
import type { AniListAnime, AniListService } from '../../src/services/anilist';
import { FixedWindowRateLimiter } from '../../src/lib/rate-limit';
import type { AnimeStatus, EpisodeType } from '../../src/types';
import { createTestDb } from './sqlite';

export const FIXTURE_ANIME: AniListAnime = {
  anilistId: 999001,
  slug: 'aura-senkan-guile-gun',
  title: 'Aura Senkan Guile Gun',
  altTitles: { romaji: 'Aura Senkan Guile Gun', english: 'Aura Battleship Guile Gun', native: 'オーラ戦艦' },
  description: 'A test fixture series about a battleship. It exists only for tests.',
  poster: 'https://s4.anilist.co/file/poster.jpg',
  banner: 'https://s4.anilist.co/file/banner.jpg',
  genres: ['Action', 'Sci-Fi'],
  releaseYear: 2026,
  status: 'RELEASING',
  averageScore: 82,
  episodesPlanned: 12,
  format: 'TV',
  popularity: 123456,
};

export const FIXTURE_ANIME_2: AniListAnime = {
  ...FIXTURE_ANIME,
  anilistId: 999002,
  slug: 'kaze-no-tsubasa',
  title: 'Kaze no Tsubasa',
  altTitles: { romaji: 'Kaze no Tsubasa', english: 'Wings of Wind', native: '風の翼' },
  description: 'Second fixture series.',
  genres: ['Fantasy'],
  releaseYear: 2025,
  status: 'FINISHED',
};

export function makeAniListAnime(overrides: Partial<AniListAnime> & { anilistId: number }): AniListAnime {
  const base = { ...FIXTURE_ANIME };
  const title = overrides.title ?? `Fixture ${overrides.anilistId}`;
  return {
    ...base,
    title,
    slug: slugify(title, `anime-${overrides.anilistId}`),
    ...overrides,
  } as AniListAnime;
}

export function stubAniListService(catalog: AniListAnime[] = [FIXTURE_ANIME, FIXTURE_ANIME_2]): AniListService {
  const byId = new Map(catalog.map((anime) => [anime.anilistId, anime]));
  const filterByQuery = (q: string) =>
    catalog.filter(
      (anime) =>
        anime.title.toLowerCase().includes(q.toLowerCase()) ||
        (anime.altTitles.english ?? '').toLowerCase().includes(q.toLowerCase()),
    );

  return {
    trending: async (perPage = 24) => catalog.slice(0, perPage),
    popular: async (perPage = 24) => catalog.slice(0, perPage),
    search: async (q: string, page = 1, perPage = 24) => {
      const matches = filterByQuery(q.trim());
      const start = (page - 1) * perPage;
      return { items: matches.slice(start, start + perPage), hasNextPage: start + perPage < matches.length };
    },
    byGenre: async (_genre: string) => ({ items: catalog, hasNextPage: false }),
    byId: async (anilistId: number) => byId.get(anilistId) ?? null,
    bestTitleMatch: async (term: string) => {
      const target = slugify(term, '');
      return catalog.find((anime) => anime.slug === target) ?? null;
    },
  };
}

export interface TestAppOptions {
  anilist?: AniListService;
  setupKey?: string;
  embedAllowedHosts?: string[];
  siteBaseUrl?: string;
}

export function createTestApp(options: TestAppOptions = {}): {
  app: ReturnType<typeof createApp>;
  anilist: AniListService;
  repos: ReturnType<typeof createRepositories>;
  db: ReturnType<typeof createTestDb>;
} {
  const db = createTestDb();
  const anilist = options.anilist ?? stubAniListService();
  const repos = createRepositories(db);
  const deps: AppDeps = {
    db,
    repos,
    anilist,
    config: {
      jwtSecret: 'test-jwt-secret',
      setupKey: options.setupKey ?? 'test-setup-key',
      embedAllowedHosts: options.embedAllowedHosts ?? ['youtube.com', 'youtube-nocookie.com', 'player.vimeo.com', 'localhost'],
      siteBaseUrl: options.siteBaseUrl ?? 'https://watchanime.test',
      corsOrigins: ['http://localhost:5173'],
      pbkdf2Iterations: 1000,
    },
    limiters: {
      api: new FixedWindowRateLimiter(60_000, 1000),
      login: new FixedWindowRateLimiter(60_000, 1000),
    },
  };
  return { app: createApp(deps), anilist, repos, db };
}

/** Creates the first admin and returns the bearer token. */
export async function setupAdmin(app: ReturnType<typeof createApp>): Promise<string> {
  const response = await app.request('/api/admin/setup', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      setupKey: 'test-setup-key',
      email: 'admin@watchanime.test',
      password: 'supersecret123',
    }),
  });
  if (response.status !== 201) {
    throw new Error(`Admin setup failed with ${response.status}: ${await response.text()}`);
  }
  const body = (await response.json()) as { token: string };
  return body.token;
}

export function authHeaders(token: string): Record<string, string> {
  return { authorization: `Bearer ${token}`, 'content-type': 'application/json' };
}

export async function importFixtureAnime(app: ReturnType<typeof createApp>, token: string): Promise<number> {
  const response = await app.request('/api/admin/import', {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify({ anilistId: 999001 }),
  });
  if (response.status !== 201 && response.status !== 200) {
    throw new Error(`Import failed with ${response.status}: ${await response.text()}`);
  }
  const body = (await response.json()) as { anime: { id: number } };
  return body.anime.id;
}

export interface EpisodePayload {
  episodeNumber: number;
  seasonNumber: number;
  episodeType: EpisodeType;
  title?: string;
}

export async function addEpisode(
  app: ReturnType<typeof createApp>,
  token: string,
  animeId: number,
  payload: EpisodePayload,
): Promise<number> {
  const response = await app.request(`/api/admin/anime/${animeId}/episodes`, {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify(payload),
  });
  if (response.status !== 201) {
    throw new Error(`Add episode failed with ${response.status}: ${await response.text()}`);
  }
  const body = (await response.json()) as { episode: { id: number } };
  return body.episode.id;
}

export const STATUS_SAMPLE: AnimeStatus = 'RELEASING';
