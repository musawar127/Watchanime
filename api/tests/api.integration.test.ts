/**
 * Integration tests: the FULL Hono application running against an in-memory
 * SQLite database created from the real D1 migration file. This verifies the
 * API end-to-end: auth, import, dedupe, episodes, embed allowlist, public
 * routes, sitemap and the recent-episodes feed.
 */

import { beforeEach, describe, expect, it } from 'vitest';
import {
  addEpisode,
  authHeaders,
  createTestApp,
  importFixtureAnime,
  makeAniListAnime,
  setupAdmin,
  stubAniListService,
} from './helpers/app-fixture';

import type { Hono } from 'hono';

let app: Hono;

beforeEach(() => {
  ({ app } = createTestApp());
});

describe('health & discovery', () => {
  it('GET /api/health reports ok with a reachable database', async () => {
    const res = await app.request('/api/health');
    expect(res.status).toBe(200);
    const body = (await res.json()) as { ok: boolean; db: boolean };
    expect(body.ok).toBe(true);
    expect(body.db).toBe(true);
  });

  it('GET /api/anime/trending returns the AniList stub with slugs', async () => {
    const res = await app.request('/api/anime/trending');
    expect(res.status).toBe(200);
    const body = (await res.json()) as { anime: Array<{ slug: string }> };
    expect(body.anime.length).toBeGreaterThan(0);
    expect(body.anime[0].slug).toBeDefined();
  });

  it('GET /api/search validates the query and returns results', async () => {
    const bad = await app.request('/api/search?q=a');
    expect(bad.status).toBe(400);

    const res = await app.request('/api/search?q=aura');
    expect(res.status).toBe(200);
    const body = (await res.json()) as { anime: Array<{ title: string }> };
    expect(body.anime.some((item) => item.title.includes('Aura'))).toBe(true);
  });

  it('GET /api/genre/:slug rejects unknown genres and serves known ones', async () => {
    const bad = await app.request('/api/genre/not-a-genre');
    expect(bad.status).toBe(404);

    const res = await app.request('/api/genre/action');
    expect(res.status).toBe(200);
    const body = (await res.json()) as { genre: string };
    expect(body.genre).toBe('Action');
  });

  it('GET /api/genres returns the AniList genre list', async () => {
    const res = await app.request('/api/genres');
    expect(res.status).toBe(200);
    const body = (await res.json()) as { genres: string[] };
    expect(body.genres).toContain('Action');
    expect(body.genres).toContain('Slice of Life');
  });
});

describe('admin setup, login and auth', () => {
  it('rejects setup with a wrong key', async () => {
    const res = await app.request('/api/admin/setup', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ setupKey: 'wrong-key', email: 'admin@watchanime.test', password: 'supersecret123' }),
    });
    expect(res.status).toBe(403);
  });

  it('creates the first admin, then refuses a second one', async () => {
    const first = await app.request('/api/admin/setup', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ setupKey: 'test-setup-key', email: 'admin@watchanime.test', password: 'supersecret123' }),
    });
    expect(first.status).toBe(201);
    const token = ((await first.json()) as { token: string }).token;
    expect(token.split('.').length).toBe(3);

    const second = await app.request('/api/admin/setup', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ setupKey: 'test-setup-key', email: 'other@watchanime.test', password: 'supersecret123' }),
    });
    expect(second.status).toBe(409);
  });

  it('logs in with correct credentials and rejects wrong ones', async () => {
    await setupAdmin(app);
    const ok = await app.request('/api/admin/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'admin@watchanime.test', password: 'supersecret123' }),
    });
    expect(ok.status).toBe(200);

    const bad = await app.request('/api/admin/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'admin@watchanime.test', password: 'wrongpassword' }),
    });
    expect(bad.status).toBe(401);
  });

  it('protects admin routes — 401 without/with a broken token', async () => {
    const noToken = await app.request('/api/admin/stats');
    expect(noToken.status).toBe(401);

    const broken = await app.request('/api/admin/stats', {
      headers: { authorization: 'Bearer garbage.token.here' },
    });
    expect(broken.status).toBe(401);

    const token = await setupAdmin(app);
    const ok = await app.request('/api/admin/stats', { headers: { authorization: `Bearer ${token}` } });
    expect(ok.status).toBe(200);
  });

  it('rejects invalid bodies with a 422 validation error', async () => {
    const res = await app.request('/api/admin/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'not-an-email', password: 'short' }),
    });
    expect(res.status).toBe(422);
    const body = (await res.json()) as { error: { code: string } };
    expect(body.error.code).toBe('VALIDATION_ERROR');
  });
});

describe('admin source coverage', () => {
  it('counts episodes with active sources once and reports gaps per anime', async () => {
    const token = await setupAdmin(app);
    const animeId = await importFixtureAnime(app, token);
    const firstEpisode = await addEpisode(app, token, animeId, {
      episodeNumber: 1, seasonNumber: 1, episodeType: 'EPISODE', title: 'Episode 1',
    });
    await addEpisode(app, token, animeId, {
      episodeNumber: 2, seasonNumber: 1, episodeType: 'EPISODE', title: 'Episode 2',
    });

    const unauthorized = await app.request('/api/admin/source-coverage');
    expect(unauthorized.status).toBe(401);

    const source = await app.request(`/api/admin/episodes/${firstEpisode}/sources`, {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify({ providerName: 'YouTube', embedUrl: 'https://www.youtube.com/embed/abc123' }),
    });
    expect(source.status).toBe(201);

    const response = await app.request('/api/admin/source-coverage', { headers: authHeaders(token) });
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      totalEpisodes: number; episodesWithSource: number; episodesWithoutSource: number;
      anime: Array<{ animeId: number; episodeCount: number; withSource: number; withoutSource: number }>;
    };
    expect(body).toMatchObject({ totalEpisodes: 2, episodesWithSource: 1, episodesWithoutSource: 1 });
    expect(body.anime).toContainEqual({
      animeId, title: 'Aura Senkan Guile Gun', slug: 'aura-senkan-guile-gun',
      episodeCount: 2, withSource: 1, withoutSource: 1,
    });
  });
});

describe('Kitsu to AniList linking', () => {
  it('links AniList identity without replacing Kitsu metadata ID or existing episodes', async () => {
    const linkedMetadata = makeAniListAnime({
      anilistId: 999101,
      title: 'Ore dake Level Up na Ken',
      altTitles: { romaji: 'Ore dake Level Up na Ken', english: 'Solo Leveling', native: null },
      releaseYear: 2024,
      episodesPlanned: 12,
    });
    const { app: linkApp, repos } = createTestApp({ anilist: stubAniListService([linkedMetadata]) });
    const token = await setupAdmin(linkApp);
    const anime = await repos.insertAnime({
      anilistId: -46231,
      metadataSource: 'kitsu',
      slug: 'ore-dake-level-up-na-ken',
      title: 'Ore Dake Level Up na Ken',
      description: '', poster: '', banner: '', genres: [],
      releaseYear: 2024, status: 'FINISHED',
    });
    const episodeId = await addEpisode(linkApp, token, anime.id, {
      episodeNumber: 1, seasonNumber: 1, episodeType: 'EPISODE', title: 'Episode 1',
    });

    const response = await linkApp.request('/api/admin/anime/' + anime.id + '/link-anilist', {
      method: 'POST', headers: authHeaders(token), body: JSON.stringify({ anilistId: 999101 }),
    });
    expect(response.status).toBe(200);
    const body = (await response.json()) as { anime: { anilistId: number; anilistLinkedId: number; metadataSource: string } };
    expect(body.anime).toMatchObject({ anilistId: -46231, anilistLinkedId: 999101, metadataSource: 'kitsu' });

    const detail = await linkApp.request('/api/admin/anime/' + anime.id, { headers: authHeaders(token) });
    const detailBody = (await detail.json()) as { episodes: Array<{ id: number }> };
    expect(detailBody.episodes.map((episode) => episode.id)).toEqual([episodeId]);
  });
});

describe('import flow', () => {
  it('lets an admin add missing anime manually with optional episode placeholders', async () => {
    const token = await setupAdmin(app);
    const response = await app.request('/api/admin/manual-anime', {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify({
        title: 'Manual Test Anime',
        description: 'Added by an admin.',
        poster: 'https://images.example/manual-poster.jpg',
        banner: '',
        genres: ['Action', 'Fantasy'],
        releaseYear: 2026,
        status: 'RELEASING',
        initialEpisodes: 3,
      }),
    });
    expect(response.status).toBe(201);
    const body = (await response.json()) as {
      anime: { id: number; anilistId: number; metadataSource: string; slug: string };
      episodesCreated: number;
    };
    expect(body.anime.metadataSource).toBe('manual');
    expect(body.anime.anilistId).toBeLessThan(0);
    expect(body.anime.slug).toBe('manual-test-anime');
    expect(body.episodesCreated).toBe(3);

    const publicResponse = await app.request('/api/anime/manual-test-anime');
    expect(publicResponse.status).toBe(200);
    const publicBody = (await publicResponse.json()) as {
      imported: boolean;
      anime: { metadataSource: string; anilist: unknown };
      episodes: Array<{ episodeNumber: number }>;
    };
    expect(publicBody.imported).toBe(true);
    expect(publicBody.anime.metadataSource).toBe('manual');
    expect(publicBody.anime.anilist).toBeNull();
    expect(publicBody.episodes.map((episode) => episode.episodeNumber)).toEqual([1, 2, 3]);

    const publicSearch = await app.request('/api/search?q=manual%20test');
    expect(publicSearch.status).toBe(200);
    const searchBody = (await publicSearch.json()) as { anime: Array<{ slug: string; anilistId: number }> };
    expect(searchBody.anime.some((item) => item.slug === 'manual-test-anime' && item.anilistId < 0)).toBe(true);

    const refresh = await app.request(`/api/admin/anime/${body.anime.id}/refresh`, {
      method: 'POST',
      headers: authHeaders(token),
    });
    expect(refresh.status).toBe(400);
  });

  it('imports catalogue episode titles and safely skips duplicates', async () => {
    const catalogueService = stubAniListService();
    catalogueService.episodeCatalog = async () => [
      {
        externalId: 'catalogue-1',
        episodeNumber: 1,
        seasonNumber: 1,
        title: 'The First Step',
        airDate: '2026-01-01',
        length: 24,
        thumbnail: null,
      },
      {
        externalId: 'catalogue-2',
        episodeNumber: 2,
        seasonNumber: 1,
        title: 'A New Journey',
        airDate: '2026-01-08',
        length: 24,
        thumbnail: null,
      },
    ];
    const { app: catalogueApp } = createTestApp({ anilist: catalogueService });
    const catalogueToken = await setupAdmin(catalogueApp);
    const catalogueAnimeId = await importFixtureAnime(catalogueApp, catalogueToken);
    await addEpisode(catalogueApp, catalogueToken, catalogueAnimeId, {
      episodeNumber: 1,
      seasonNumber: 1,
      episodeType: 'EPISODE',
    });

    const first = await catalogueApp.request(
      `/api/admin/anime/${catalogueAnimeId}/episodes/import-catalogue`,
      { method: 'POST', headers: authHeaders(catalogueToken) },
    );
    expect(first.status).toBe(200);
    expect(await first.json()).toMatchObject({ total: 2, imported: 1, updated: 1, skipped: 0 });

    const second = await catalogueApp.request(
      `/api/admin/anime/${catalogueAnimeId}/episodes/import-catalogue`,
      { method: 'POST', headers: authHeaders(catalogueToken) },
    );
    expect(second.status).toBe(200);
    expect(await second.json()).toMatchObject({ imported: 0, updated: 0, skipped: 2 });

    const details = await catalogueApp.request(
      `/api/admin/anime/${catalogueAnimeId}`,
      { headers: { authorization: `Bearer ${catalogueToken}` } },
    );
    const detailsBody = (await details.json()) as {
      episodes: Array<{ episodeNumber: number; title: string }>;
    };
    expect(detailsBody.episodes.map((episode) => episode.title)).toEqual([
      'The First Step',
      'A New Journey',
    ]);
  });

  it('keeps manual anime searchable when external metadata search is down', async () => {
    const unavailable = stubAniListService();
    unavailable.search = async () => {
      throw new Error('AniList and Kitsu are unavailable');
    };
    const { app: offlineApp } = createTestApp({ anilist: unavailable });
    const offlineToken = await setupAdmin(offlineApp);
    const created = await offlineApp.request('/api/admin/manual-anime', {
      method: 'POST',
      headers: authHeaders(offlineToken),
      body: JSON.stringify({ title: 'Offline Search Anime', status: 'FINISHED' }),
    });
    expect(created.status).toBe(201);

    const search = await offlineApp.request('/api/search?q=offline%20search');
    expect(search.status).toBe(200);
    const body = (await search.json()) as { anime: Array<{ title: string }> };
    expect(body.anime.some((anime) => anime.title === 'Offline Search Anime')).toBe(true);
  });

  it('bulk creates an episode range and skips existing episodes', async () => {
    const token = await setupAdmin(app);
    const animeId = await importFixtureAnime(app, token);
    const first = await app.request(`/api/admin/anime/${animeId}/episodes/bulk`, {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify({ fromEpisode: 1, toEpisode: 3, seasonNumber: 1 }),
    });
    expect(first.status).toBe(200);
    expect(await first.json()).toMatchObject({ created: 3, skipped: 0, total: 3 });

    const second = await app.request(`/api/admin/anime/${animeId}/episodes/bulk`, {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify({ fromEpisode: 2, toEpisode: 4, seasonNumber: 1 }),
    });
    expect(second.status).toBe(200);
    expect(await second.json()).toMatchObject({ created: 1, skipped: 2, total: 3 });

    const detail = await app.request(`/api/admin/anime/${animeId}`, {
      headers: { authorization: `Bearer ${token}` },
    });
    const detailBody = (await detail.json()) as { episodes: unknown[] };
    expect(detailBody.episodes).toHaveLength(4);
  });

  it('imports an anime from AniList and refuses duplicates', async () => {
    const token = await setupAdmin(app);
    const animeId = await importFixtureAnime(app, token);
    expect(animeId).toBeGreaterThan(0);

    const duplicate = await app.request('/api/admin/import', {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify({ anilistId: 999001 }),
    });
    expect(duplicate.status).toBe(200);
    const body = (await duplicate.json()) as { alreadyImported: boolean; anime: { id: number } };
    expect(body.alreadyImported).toBe(true);
    expect(body.anime.id).toBe(animeId);
  });

  it('rejects importing an anime unknown to AniList', async () => {
    const token = await setupAdmin(app);
    const res = await app.request('/api/admin/import', {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify({ anilistId: 9876543 }),
    });
    expect(res.status).toBe(404);
  });

  it('serves imported anime publicly by slug with AniList enrichment', async () => {
    const token = await setupAdmin(app);
    await importFixtureAnime(app, token);

    const res = await app.request('/api/anime/aura-senkan-guile-gun');
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      imported: boolean;
      anime: { anilistId: number; anilist: { averageScore: number | null } | null };
      episodes: unknown[];
      episodeCount: number;
    };
    expect(body.imported).toBe(true);
    expect(body.anime.anilistId).toBe(999001);
    expect(body.anime.anilist?.averageScore).toBe(82);
    expect(body.episodes).toEqual([]);
    expect(body.episodeCount).toBe(0);
  });

  it('falls back to an AniList view for not-yet-imported anime, 404s otherwise', async () => {
    const res = await app.request('/api/anime/kaze-no-tsubasa');
    expect(res.status).toBe(200);
    const body = (await res.json()) as { imported: boolean; anime: { slug: string } };
    expect(body.imported).toBe(false);
    expect(body.anime.slug).toBe('kaze-no-tsubasa');

    const missing = await app.request('/api/anime/definitely-not-in-anilist');
    expect(missing.status).toBe(404);
  });

  it('refreshes metadata on demand without changing the slug', async () => {
    const token = await setupAdmin(app);
    const animeId = await importFixtureAnime(app, token);
    const res = await app.request(`/api/admin/anime/${animeId}/refresh`, {
      method: 'POST',
      headers: authHeaders(token),
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { anime: { slug: string; title: string } };
    expect(body.anime.slug).toBe('aura-senkan-guile-gun');
  });
});

describe('episodes and sources', () => {
  let token: string;
  let animeId: number;

  beforeEach(async () => {
    token = await setupAdmin(app);
    animeId = await importFixtureAnime(app, token);
  });

  it('adds episodes and refuses duplicates with a clear message', async () => {
    const first = await app.request(`/api/admin/anime/${animeId}/episodes`, {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify({ episodeNumber: 1, seasonNumber: 1, episodeType: 'EPISODE' }),
    });
    expect(first.status).toBe(201);

    const duplicate = await app.request(`/api/admin/anime/${animeId}/episodes`, {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify({ episodeNumber: 1, seasonNumber: 1, episodeType: 'EPISODE' }),
    });
    expect(duplicate.status).toBe(409);
    const body = (await duplicate.json()) as { error: { message: string } };
    expect(body.error.message).toContain('already exists');

    // Same number but different type is NOT a duplicate.
    const special = await app.request(`/api/admin/anime/${animeId}/episodes`, {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify({ episodeNumber: 1, seasonNumber: 1, episodeType: 'SPECIAL' }),
    });
    expect(special.status).toBe(201);
  });

  it('enforces the iframe allowlist on sources', async () => {
    const episodeId = await addEpisode(app, token, animeId, {
      episodeNumber: 1,
      seasonNumber: 1,
      episodeType: 'EPISODE',
    });

    const rejected = await app.request(`/api/admin/episodes/${episodeId}/sources`, {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify({ providerName: 'Evil Provider', embedUrl: 'https://evil.example.com/embed/1' }),
    });
    expect(rejected.status).toBe(400);
    const rejectedBody = (await rejected.json()) as { error: { code: string } };
    expect(rejectedBody.error.code).toBe('INVALID_EMBED_URL');

    const javascript = await app.request(`/api/admin/episodes/${episodeId}/sources`, {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify({ providerName: 'XSS Provider', embedUrl: 'javascript:alert(1)' }),
    });
    expect(javascript.status).toBe(400);

    const accepted = await app.request(`/api/admin/episodes/${episodeId}/sources`, {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify({
        providerName: 'YouTube Official',
        embedUrl: 'https://www.youtube.com/embed/abc123',
      }),
    });
    expect(accepted.status).toBe(201);
    const acceptedBody = (await accepted.json()) as { source: { isActive: boolean; embedUrl: string } };
    expect(acceptedBody.source.isActive).toBe(true);
    expect(acceptedBody.source.embedUrl).toBe('https://www.youtube.com/embed/abc123');
  });

  it('rejects a second source with the same provider name on the same episode', async () => {
    const episodeId = await addEpisode(app, token, animeId, {
      episodeNumber: 2,
      seasonNumber: 1,
      episodeType: 'EPISODE',
    });
    const payload = JSON.stringify({
      providerName: 'YouTube Official',
      embedUrl: 'https://www.youtube.com/embed/xyz',
    });
    expect(
      (await app.request(`/api/admin/episodes/${episodeId}/sources`, { method: 'POST', headers: authHeaders(token), body: payload })).status,
    ).toBe(201);
    const duplicate = await app.request(`/api/admin/episodes/${episodeId}/sources`, {
      method: 'POST',
      headers: authHeaders(token),
      body: payload,
    });
    expect(duplicate.status).toBe(409);
  });

  it('serves a watch payload with sources, prev/next and the episode list', async () => {
    const episodeOne = await addEpisode(app, token, animeId, { episodeNumber: 1, seasonNumber: 1, episodeType: 'EPISODE' });
    const episodeTwo = await addEpisode(app, token, animeId, { episodeNumber: 2, seasonNumber: 1, episodeType: 'EPISODE' });
    const episodeThree = await addEpisode(app, token, animeId, { episodeNumber: 3, seasonNumber: 1, episodeType: 'EPISODE' });

    for (const episodeId of [episodeOne, episodeTwo, episodeThree]) {
      const res = await app.request(`/api/admin/episodes/${episodeId}/sources`, {
        method: 'POST',
        headers: authHeaders(token),
        body: JSON.stringify({ providerName: 'YouTube Official', embedUrl: 'https://www.youtube.com/embed/v' + episodeId }),
      });
      expect(res.status).toBe(201);
    }

    const res = await app.request(`/api/episodes/${episodeTwo}`);
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      episode: { id: number; episodeNumber: number };
      anime: { slug: string; title: string };
      sources: Array<{ providerName: string; embedUrl: string }>;
      allowedEmbedHosts: string[];
      prevId: number | null;
      nextId: number | null;
      episodes: Array<{ id: number; hasSource: boolean }>;
    };
    expect(body.episode.id).toBe(episodeTwo);
    expect(body.anime.slug).toBe('aura-senkan-guile-gun');
    expect(body.sources).toHaveLength(1);
    expect(body.sources[0].embedUrl).toContain('youtube.com');
    expect(body.allowedEmbedHosts).toContain('youtube.com');
    expect(body.prevId).toBe(episodeOne);
    expect(body.nextId).toBe(episodeThree);
    expect(body.episodes).toHaveLength(3);
    expect(body.episodes.every((episode) => episode.hasSource)).toBe(true);
  });

  it('deactivating a source hides it from the public watch payload', async () => {
    const episodeId = await addEpisode(app, token, animeId, { episodeNumber: 5, seasonNumber: 1, episodeType: 'EPISODE' });
    const sourceRes = await app.request(`/api/admin/episodes/${episodeId}/sources`, {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify({ providerName: 'Vimeo Official', embedUrl: 'https://player.vimeo.com/video/1' }),
    });
    const source = (await sourceRes.json()) as { source: { id: number } };

    const patch = await app.request(`/api/admin/sources/${source.source.id}`, {
      method: 'PATCH',
      headers: authHeaders(token),
      body: JSON.stringify({ isActive: false }),
    });
    expect(patch.status).toBe(200);

    const publicRes = await app.request(`/api/episodes/${episodeId}`);
    const publicBody = (await publicRes.json()) as { sources: unknown[] };
    expect(publicBody.sources).toHaveLength(0);

    // Admin detail view still shows it.
    const adminDetail = await app.request(`/api/admin/anime/${animeId}`, { headers: { authorization: `Bearer ${token}` } });
    const adminBody = (await adminDetail.json()) as { episodes: Array<{ sources: Array<{ isActive: boolean }> }> };
    const episodeRow = adminBody.episodes.find((episode) => episode.sources.length > 0);
    expect(episodeRow?.sources[0].isActive).toBe(false);
  });

  it('deleting an anime cascades to episodes and sources', async () => {
    const episodeId = await addEpisode(app, token, animeId, { episodeNumber: 6, seasonNumber: 1, episodeType: 'EPISODE' });
    await app.request(`/api/admin/episodes/${episodeId}/sources`, {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify({ providerName: 'YouTube Official', embedUrl: 'https://www.youtube.com/embed/x' }),
    });

    const del = await app.request(`/api/admin/anime/${animeId}`, { method: 'DELETE', headers: { authorization: `Bearer ${token}` } });
    expect(del.status).toBe(200);

    const gone = await app.request(`/api/episodes/${episodeId}`);
    expect(gone.status).toBe(404);
  });

  it('lists recent episodes in the public feed', async () => {
    await addEpisode(app, token, animeId, { episodeNumber: 7, seasonNumber: 1, episodeType: 'EPISODE' });
    const res = await app.request('/api/episodes/recent');
    expect(res.status).toBe(200);
    const body = (await res.json()) as { episodes: Array<{ animeSlug: string; episodeNumber: number }> };
    expect(body.episodes).toHaveLength(1);
    expect(body.episodes[0].animeSlug).toBe('aura-senkan-guile-gun');
    expect(body.episodes[0].episodeNumber).toBe(7);
  });

  it('shows library stats', async () => {
    await addEpisode(app, token, animeId, { episodeNumber: 8, seasonNumber: 1, episodeType: 'EPISODE' });
    const res = await app.request('/api/admin/stats', { headers: { authorization: `Bearer ${token}` } });
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      animeCount: number;
      episodeCount: number;
      activeSourceCount: number;
      adminCount: number;
    };
    expect(body.animeCount).toBe(1);
    expect(body.episodeCount).toBe(1);
    expect(body.adminCount).toBe(1);
  });
});

describe('sitemap and robots', () => {
  it('generates the sitemap from the database', async () => {
    const token = await setupAdmin(app);
    const animeId = await importFixtureAnime(app, token);
    const episodeId = await addEpisode(app, token, animeId, { episodeNumber: 1, seasonNumber: 1, episodeType: 'EPISODE' });

    const res = await app.request('/sitemap.xml');
    expect(res.status).toBe(200);
    const xml = await res.text();
    expect(xml).toContain('<urlset');
    expect(xml).toContain('https://watchanime.test/anime/aura-senkan-guile-gun');
    expect(xml).toContain(`https://watchanime.test/watch/${episodeId}`);
    expect((res.headers.get('content-type') ?? '')).toContain('application/xml');
  });

  it('serves robots.txt with the sitemap link', async () => {
    const res = await app.request('/robots.txt');
    expect(res.status).toBe(200);
    const text = await res.text();
    expect(text).toContain('Disallow: /admin');
    expect(text).toContain('Sitemap: https://watchanime.test/sitemap.xml');
  });

  it('returns 404 for the sitemap when SITE_BASE_URL is not configured', async () => {
    const { app: unconfigured } = createTestApp({ siteBaseUrl: '' });
    const res = await unconfigured.request('/sitemap.xml');
    expect(res.status).toBe(404);
  });
});

describe('AniList failure isolation', () => {
  it('serves an imported anime even when AniList is down (enrichment is optional)', async () => {
    const failingService = stubAniListService();
    failingService.byId = async () => {
      throw new Error('AniList is down');
    };
    const { app: isolated, repos } = createTestApp({ anilist: failingService });

    // Seed the library directly (the import route legitimately needs AniList).
    await repos.insertAnime({
      anilistId: 999001,
      slug: 'aura-senkan-guile-gun',
      title: 'Aura Senkan Guile Gun',
      description: 'A fixture series.',
      poster: 'poster.jpg',
      banner: 'banner.jpg',
      genres: ['Action'],
      releaseYear: 2026,
      status: 'RELEASING',
    });

    const res = await isolated.request('/api/anime/aura-senkan-guile-gun');
    expect(res.status).toBe(200);
    const body = (await res.json()) as { imported: boolean; anime: { anilist: unknown } };
    expect(body.imported).toBe(true);
    expect(body.anime.anilist).toBeNull();
  });
});
