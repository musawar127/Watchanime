import { Hono } from 'hono';
import type { Context } from 'hono';
import type { AppDeps } from '../app';
import type { AniListAnime, EpisodeCatalogItem } from '../services/anilist';
import { createCache } from '../services/cache';
import { identifyAnimeFromImageUrl, latestAnimeNews, listAnimeFactTitles, listAnimeFacts, listGhibliFilms, randomAnimeQuote, randomCommunityImage, searchDanbooruSafe, searchMangaDex, searchShikimori } from '../services/community-apis';
import { ANILIST_GENRES, genreBySlug } from '../lib/genres';
import { AppError, badRequest, notFound } from '../lib/errors';
import { numberParam } from '../lib/validation';

function ipOf(c: Context): string {
  return c.req.header('CF-Connecting-IP') ?? 'local';
}

function episodeSummary(episode: {
  id: number;
  episodeNumber: number;
  seasonNumber: number;
  episodeType: string;
  title: string;
  hasSource: boolean;
}) {
  return {
    id: episode.id,
    episodeNumber: episode.episodeNumber,
    seasonNumber: episode.seasonNumber,
    episodeType: episode.episodeType,
    title: episode.title,
    hasSource: episode.hasSource,
  };
}

/** Public API — mounted at `/api`. */
export function publicRoutes(deps: AppDeps): Hono {
  const pub = new Hono();
  const { repos, anilist, config, limiters } = deps;

  async function episodeCatalogFor(anime: AniListAnime): Promise<EpisodeCatalogItem[]> {
    try {
      return (await anilist.episodeCatalog?.(anime)) ?? [];
    } catch {
      // Episode metadata is optional; a provider outage must not break anime details.
      return [];
    }
  }

  // General per-IP rate limiting (in-memory, per isolate — see docs/ARCHITECTURE.md §8).
  pub.use('*', async (c, next) => {
    const result = limiters.api.check(`api:${ipOf(c)}`);
    if (!result.allowed) {
      throw new AppError(
        429,
        'RATE_LIMITED',
        `Too many requests — retry in ${result.retryAfterSeconds}s`,
      );
    }
    await next();
  });

  pub.get('/health', async (c) => {
    let dbOk = false;
    try {
      await repos.countAnime();
      dbOk = true;
    } catch {
      dbOk = false;
    }
    return c.json({ ok: true, db: dbOk });
  });

  pub.get('/genres', (c) => c.json({ genres: ANILIST_GENRES }));

  // NOTE: static /anime/trending and /anime/popular routes are registered
  // before the parameterized /anime/:slug route.
  pub.get('/anime/trending', async (c) => {
    const perPage = numberParam(c.req.query('perPage'), { min: 1, max: 50, fallback: 24 });
    return c.json({ anime: await anilist.trending(perPage) });
  });

  pub.get('/anime/popular', async (c) => {
    const perPage = numberParam(c.req.query('perPage'), { min: 1, max: 50, fallback: 24 });
    return c.json({ anime: await anilist.popular(perPage) });
  });


  // Optional quote widget. Quotes are supplemental and never imported as anime records.
  pub.get('/quotes/random', async (c) => {
    if (!deps.animeChan) {
      return c.json({ error: { code: 'PROVIDER_DISABLED', message: 'Anime quotes are temporarily unavailable' } }, 503);
    }
    const anime = (c.req.query('anime') ?? '').trim().slice(0, 80);
    try {
      const quote = await deps.animeChan.random(anime || undefined);
      if (!quote) return c.json({ quote: null }, 404);
      return c.json({ quote, provider: 'AnimeChan' });
    } catch (error) {
      console.warn('[AnimeChan] quote request failed', error instanceof Error ? error.message : error);
      return c.json({ error: { code: 'UPSTREAM_ERROR', message: 'Anime quotes are temporarily unavailable' } }, 502);
    }
  });

  pub.get('/airing', async (c) => {
    const now = Math.floor(Date.now() / 1000);
    const from = numberParam(c.req.query('from'), { min: 0, max: 4_102_444_800, fallback: now });
    const to = numberParam(c.req.query('to'), { min: from + 1, max: 4_102_444_800, fallback: from + 7 * 24 * 60 * 60 });
    if (to <= from || to - from > 30 * 24 * 60 * 60) {
      throw badRequest('Airing schedule window must be between 1 minute and 30 days');
    }
    const items = await anilist.airingSchedule?.(from, to, 50) ?? [];
    return c.json({ items, from, to, provider: 'AniList' });
  });

  // Supplementary APIs are kept separate from the canonical anime/episode tables.
  // Shikimori results are discovery suggestions only; no automatic import or ID guessing.
  const communityCache = createCache('community');

  pub.get('/extras/shikimori/search', async (c) => {
    const q = (c.req.query('q') ?? '').trim().slice(0, 80);
    if (q.length < 2) throw badRequest('The "q" query parameter requires at least 2 characters');
    const results = await searchShikimori(q, communityCache);
    return c.json({ provider: 'Shikimori', attribution: 'https://shikimori.io', results });
  });

  pub.get('/extras/quote', async (c) => {
    const quote = await randomAnimeQuote(communityCache);
    return c.json({ quote, attribution: 'https://animechan.io' });
  });

  pub.get('/extras/image', async (c) => {
    const provider = (c.req.query('provider') ?? 'nekosbest').toLowerCase();
    const image = await randomCommunityImage(provider, communityCache);
    return c.json({ image });
  });

  pub.get('/extras/artwork', async (c) => {
    const q = (c.req.query('q') ?? '').trim().slice(0, 60);
    if (q.length < 2) throw badRequest('The "q" query parameter requires at least 2 characters');
    try {
      return c.json({
        provider: 'Danbooru',
        rating: 'g',
        attribution: 'https://danbooru.donmai.us',
        posts: await searchDanbooruSafe(q, communityCache),
      });
    } catch (error) {
      console.warn('[Danbooru] safe artwork unavailable', error instanceof Error ? error.message : error);
      return c.json({ error: { code: 'UPSTREAM_ERROR', message: 'Anime artwork is temporarily unavailable' } }, 502);
    }
  });

  pub.get('/extras/manga/search', async (c) => {
    const q = (c.req.query('q') ?? '').trim().slice(0, 80);
    if (q.length < 2) throw badRequest('The "q" query parameter requires at least 2 characters');
    return c.json({ provider: 'MangaDex', results: await searchMangaDex(q, communityCache) });
  });

  pub.get('/extras/facts/animes', async (c) => {
    try {
      return c.json({ provider: 'AnimeFacts', animes: await listAnimeFactTitles(communityCache) });
    } catch (error) {
      console.warn('[AnimeFacts] anime list unavailable', error instanceof Error ? error.message : error);
      return c.json({ error: { code: 'UPSTREAM_ERROR', message: 'Anime facts are temporarily unavailable' } }, 502);
    }
  });

  pub.get('/extras/facts/:anime', async (c) => {
    const anime = (c.req.param('anime') ?? '').trim().toLowerCase();
    if (!/^[a-z0-9_-]{1,100}$/.test(anime)) throw badRequest('Invalid AnimeFacts anime name');
    try {
      return c.json({ provider: 'AnimeFacts', anime, facts: await listAnimeFacts(anime, communityCache) });
    } catch (error) {
      console.warn('[AnimeFacts] facts unavailable', error instanceof Error ? error.message : error);
      return c.json({ error: { code: 'UPSTREAM_ERROR', message: 'Anime facts are temporarily unavailable' } }, 502);
    }
  });

  pub.get('/extras/ghibli/films', async (c) => {
    return c.json({ provider: 'Studio Ghibli API', films: await listGhibliFilms(communityCache) });
  });

  pub.get('/extras/news', async (c) => {
    return c.json({ provider: 'Anime News Network', items: await latestAnimeNews(communityCache) });
  });

  // This is user-initiated only. The supplied public image URL is sent to Trace Moe;
  // it is never collected from user activity or processed automatically.
  pub.post('/extras/identify', async (c) => {
    let body: { imageUrl?: unknown };
    try { body = await c.req.json<{ imageUrl?: unknown }>(); }
    catch { throw badRequest('A JSON body containing imageUrl is required'); }
    if (typeof body.imageUrl !== 'string' || body.imageUrl.length > 2048) {
      throw badRequest('imageUrl must be a public HTTPS image URL');
    }
    try {
      const results = await identifyAnimeFromImageUrl(body.imageUrl);
      return c.json({ provider: 'Trace Moe', results });
    } catch (error) {
      throw badRequest(error instanceof Error ? error.message : 'Image identification failed');
    }
  });

  pub.get('/episodes/recent', async (c) => {
    const limit = numberParam(c.req.query('limit'), { min: 1, max: 24, fallback: 12 });
    return c.json({ episodes: await repos.recentEpisodes(limit) });
  });

  pub.get('/search', async (c) => {
    const q = (c.req.query('q') ?? '').trim().slice(0, 100);
    if (q.length < 2) {
      throw badRequest('The "q" query parameter requires at least 2 characters');
    }
    const page = numberParam(c.req.query('page'), { min: 1, max: 50, fallback: 1 });
    let items: AniListAnime[] = [];
    let hasNextPage = false;
    try {
      const result = await anilist.search(q, page);
      items = result.items;
      hasNextPage = result.hasNextPage;
    } catch {
      // Keep manually curated library search available if both metadata
      // providers are temporarily unavailable.
    }

    // Manually created library titles are not present in AniList/Kitsu, so
    // include them in the first result page to keep them publicly discoverable.
    if (page === 1) {
      const library = await repos.listAnime({ q, page: 1, perPage: 100 });
      const manual = library.items
        .filter((record) => record.metadataSource === 'manual')
        .filter((record) => !items.some((item) => item.slug === record.slug))
        .map((record): AniListAnime => ({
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
        }));
      const combined = [...manual, ...items].slice(0, 50);
      return c.json({
        anime: combined,
        page,
        hasNextPage: hasNextPage || manual.length + items.length > combined.length || library.items.length === 100,
      });
    }

    return c.json({ anime: items, page, hasNextPage });
  });

  pub.get('/genre/:slug', async (c) => {
    const genre = genreBySlug(c.req.param('slug') ?? '');
    if (!genre) throw notFound('Unknown genre');
    const page = numberParam(c.req.query('page'), { min: 1, max: 50, fallback: 1 });
    const { items, hasNextPage } = await anilist.byGenre(genre, page);
    return c.json({ genre, anime: items, page, hasNextPage });
  });

  pub.get('/anime/:slug', async (c) => {
    const slug = (c.req.param('slug') ?? '').toLowerCase();
    if (!/^[a-z0-9-]{1,100}$/.test(slug)) throw notFound('Anime not found');

    const record = await repos.findAnimeBySlug(slug);
    if (record) {
      // Best-effort AniList enrichment (alternative titles, score, planned episodes).
      let enrichment: {
        averageScore: number | null;
        episodesPlanned: number | null;
        format: string | null;
        altTitles: { romaji: string | null; english: string | null; native: string | null };
      } | null = null;
      try {
        const metadata = record.metadataSource === 'manual'
          ? null
          : await anilist.byId(record.anilistId);
        if (metadata) {
          enrichment = {
            averageScore: metadata.averageScore,
            episodesPlanned: metadata.episodesPlanned,
            format: metadata.format,
            altTitles: metadata.altTitles,
          };
        }
      } catch {
        // enrichment is optional — DB record is served without it
      }
      const episodes = await repos.episodesForAnime(record.id);
      const catalogueTarget: AniListAnime = {
        anilistId: record.anilistId,
        slug: record.slug,
        title: record.title,
        altTitles: enrichment?.altTitles ?? { romaji: null, english: null, native: null },
        description: record.description,
        poster: record.poster,
        banner: record.banner,
        genres: record.genres,
        releaseYear: record.releaseYear,
        status: record.status,
        averageScore: enrichment?.averageScore ?? null,
        episodesPlanned: enrichment?.episodesPlanned ?? null,
        format: enrichment?.format ?? null,
        popularity: null,
      };
      const catalogEpisodes = record.metadataSource === 'manual'
        ? []
        : await episodeCatalogFor(catalogueTarget);
      return c.json({
        imported: true,
        anime: { ...record, anilist: enrichment },
        episodes: episodes.map(episodeSummary),
        episodeCount: episodes.length,
        catalogEpisodes,
      });
    }

    // Anime not in the library yet: best-effort AniList view so discovery links
    // (whose slugs are generated with the same slugify) still resolve.
    let match = null;
    try {
      match = await anilist.bestTitleMatch(slug.replace(/-/g, ' '));
    } catch {
      match = null;
    }
    if (match) {
      return c.json({
        imported: false,
        anime: match,
        catalogEpisodes: await episodeCatalogFor(match),
      });
    }
    throw notFound('Anime not found');
  });

  pub.get('/episodes/:id', async (c) => {
    const raw = c.req.param('id') ?? '';
    if (!/^\d{1,10}$/.test(raw)) throw notFound('Episode not found');
    const id = Number(raw);

    const episode = await repos.findEpisodeById(id);
    if (!episode) throw notFound('Episode not found');
    const anime = await repos.findAnimeById(episode.animeId);
    if (!anime) throw notFound('Episode not found');

    const [sources, neighbors, episodes] = await Promise.all([
      repos.sourcesForEpisode(episode.id, true),
      repos.episodeNeighbors(anime.id, episode.seasonNumber, episode.episodeType, episode.episodeNumber),
      repos.episodesForAnime(anime.id),
    ]);

    return c.json({
      episode,
      anime: {
        id: anime.id,
        slug: anime.slug,
        title: anime.title,
        poster: anime.poster,
        banner: anime.banner,
        description: anime.description,
        genres: anime.genres,
        releaseYear: anime.releaseYear,
        status: anime.status,
      },
      sources: sources.map((source) => ({
        id: source.id,
        providerName: source.providerName,
        embedUrl: source.embedUrl,
      })),
      allowedEmbedHosts: config.embedAllowedHosts,
      prevId: neighbors.prevId,
      nextId: neighbors.nextId,
      episodes: episodes.map(episodeSummary),
    });
  });

  return pub;
}

function xmlEscape(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function isoDate(sqliteDate: string): string {
  return sqliteDate.slice(0, 10);
}

/** Dynamic sitemap from D1 (imported anime + episodes). Mounted at `/sitemap.xml`. */
export function sitemapHandler(deps: AppDeps) {
  return async (c: Context) => {
    const base = deps.config.siteBaseUrl.trim().replace(/\/+$/, '');
    if (!base) {
      throw notFound('Sitemap is not configured — set SITE_BASE_URL on the worker');
    }
    const entries = await deps.repos.sitemapEntries();
    const parts: string[] = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
      `  <url><loc>${xmlEscape(base)}/</loc><changefreq>daily</changefreq><priority>1.0</priority></url>`,
    ];
    for (const anime of entries.animes) {
      parts.push(
        `  <url><loc>${xmlEscape(`${base}/anime/${anime.slug}`)}</loc><lastmod>${isoDate(anime.updatedAt)}</lastmod><changefreq>daily</changefreq><priority>0.8</priority></url>`,
      );
    }
    for (const episode of entries.episodes) {
      parts.push(
        `  <url><loc>${xmlEscape(`${base}/watch/${episode.id}`)}</loc><lastmod>${isoDate(episode.createdAt)}</lastmod><changefreq>hourly</changefreq><priority>0.6</priority></url>`,
      );
    }
    parts.push('</urlset>');
    return c.body(parts.join('\n'), 200, { 'content-type': 'application/xml; charset=utf-8' });
  };
}

/** robots.txt with the real site base URL. Mounted at `/robots.txt`. */
export function robotsHandler(deps: AppDeps) {
  return (c: Context) => {
    const base = deps.config.siteBaseUrl.trim().replace(/\/+$/, '');
    if (!base) {
      throw notFound('robots.txt is not configured — set SITE_BASE_URL on the worker');
    }
    return c.text(
      `User-agent: *\nAllow: /\nDisallow: /admin\n\nSitemap: ${base}/sitemap.xml\n`,
    );
  };
}
