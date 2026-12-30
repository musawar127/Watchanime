import { Hono } from 'hono';
import type { Context } from 'hono';
import type { AppDeps } from '../app';
import type { AniListAnime } from '../services/anilist';
import { AppError, badRequest, conflict, forbidden, isUniqueViolation, notFound, unauthorized } from '../lib/errors';
import { validateEmbedUrl } from '../lib/embed-url';
import { hashPassword, verifyPassword } from '../lib/password';
import { signAdminJwt, verifyAdminJwt } from '../lib/jwt';
import { slugify } from '../lib/slugify';
import {
  episodeCreateSchema,
  bulkEpisodeRangeSchema,
  importSchema,
  linkAniListSchema,
  manualAnimeSchema,
  loginSchema,
  numberParam,
  parseBody,
  setupSchema,
  sourceCreateSchema,
  sourcePatchSchema,
  megaVidBulkSourceSchema,
} from '../lib/validation';

function ipOf(c: Context): string {
  return c.req.header('CF-Connecting-IP') ?? 'local';
}

function idParam(c: Context): number {
  const raw = c.req.param('id') ?? '';
  if (!/^\d{1,10}$/.test(raw)) throw notFound('Resource not found');
  return Number(raw);
}

/** Admin API — mounted at `/api/admin`. Secrets stay server-side at all times. */
export function adminRoutes(deps: AppDeps): Hono {
  const admin = new Hono();
  const { repos, anilist, config, limiters } = deps;

  async function loadEpisodeCatalogue(anime: Awaited<ReturnType<typeof repos.findAnimeById>>) {
    if (!anime) return { items: [], provider: 'none' };
    let metadata: AniListAnime | null = null;
    try {
      metadata = anime.metadataSource === 'manual'
        ? await anilist.bestTitleMatch(anime.title)
        : await anilist.byId(anime.anilistId);
    } catch {
      return { items: [], provider: 'unavailable' };
    }
    if (!metadata) return { items: [], provider: 'none' };
    const items = (await anilist.episodeCatalog?.(metadata)) ?? [];
    return {
      items,
      provider: metadata.anilistId < 0 ? 'Kitsu' : 'AniList-linked Kitsu catalogue',
    };
  }

  // ---- public (one-time setup + login) --------------------------------------

  admin.post('/setup', async (c) => {
    const body = await parseBody(c, setupSchema);
    if (!config.setupKey || body.setupKey !== config.setupKey) {
      throw forbidden('Invalid setup key — set ADMIN_SETUP_KEY as a worker secret');
    }
    if ((await repos.countAdmins()) > 0) {
      throw conflict('An admin account already exists — sign in instead');
    }
    const passwordHash = await hashPassword(body.password, config.pbkdf2Iterations);
    const user = await repos.insertAdminUser(body.email, passwordHash, 'admin');
    const token = await signAdminJwt(
      { sub: user.id, email: user.email, role: user.role },
      config.jwtSecret,
    );
    return c.json({ token, user: { id: user.id, email: user.email, role: user.role } }, 201);
  });

  admin.post('/login', async (c) => {
    const limited = limiters.login.check(`login:${ipOf(c)}`);
    if (!limited.allowed) {
      throw new AppError(
        429,
        'RATE_LIMITED',
        `Too many login attempts — retry in ${limited.retryAfterSeconds}s`,
      );
    }
    const body = await parseBody(c, loginSchema);
    const user = await repos.findAdminByEmail(body.email);
    if (!user || !(await verifyPassword(body.password, user.passwordHash))) {
      throw unauthorized('Invalid email or password');
    }
    const token = await signAdminJwt(
      { sub: user.id, email: user.email, role: user.role },
      config.jwtSecret,
    );
    return c.json({ token, user: { id: user.id, email: user.email, role: user.role } });
  });

  // ---- authenticated --------------------------------------------------------

  const authed = new Hono<{
    Variables: { adminUser: { id: number; email: string; role: string } };
  }>();

  authed.use('*', async (c, next) => {
    const header = c.req.header('Authorization') ?? '';
    const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
    if (!token) throw unauthorized('Admin token required');
    const claims = await verifyAdminJwt(token, config.jwtSecret);
    if (!claims) throw unauthorized('Invalid or expired admin token');
    c.set('adminUser', { id: claims.sub, email: claims.email, role: claims.role });
    await next();
  });

  authed.get('/me', (c) => c.json({ user: c.get('adminUser') }));

  authed.get('/stats', async (c) =>
    c.json({
      animeCount: await repos.countAnime(),
      episodeCount: await repos.countEpisodes(),
      activeSourceCount: await repos.countActiveSources(),
      adminCount: await repos.countAdmins(),
    }),
  );

  authed.get('/source-coverage', async (c) => c.json(await repos.sourceCoverage()));

  authed.post('/sync/bulk', (c) => {
    if (!deps.triggerCatalogueSync) {
      throw new AppError(503, 'INTERNAL', 'Bulk catalogue sync is unavailable');
    }
    c.executionCtx.waitUntil(
      deps.triggerCatalogueSync().catch((error) => {
        console.error('[admin] bulk catalogue sync failed', error);
      }),
    );
    return c.json({ queued: true, message: 'Bulk catalogue sync started in the background.' }, 202);
  });

  authed.get('/anime', async (c) => {
    const q = (c.req.query('q') ?? '').slice(0, 100);
    const page = numberParam(c.req.query('page'), { min: 1, max: 500, fallback: 1 });
    const perPage = numberParam(c.req.query('perPage'), { min: 1, max: 100, fallback: 20 });
    const { items, total } = await repos.listAnime({ q, page, perPage });
    return c.json({
      anime: items,
      total,
      page,
      perPage,
      totalPages: Math.max(1, Math.ceil(total / perPage)),
    });
  });

  authed.get('/anime/:id', async (c) => {
    const anime = await repos.findAnimeById(idParam(c));
    if (!anime) throw notFound('Anime not found');
    return c.json({ anime, episodes: await repos.episodesForAnimeAdmin(anime.id) });
  });

  authed.post('/anime/:id/link-anilist', async (c) => {
    const anime = await repos.findAnimeById(idParam(c));
    if (!anime) throw notFound('Anime not found');
    const { anilistId } = await parseBody(c, linkAniListSchema);
    const metadata = await anilist.byId(anilistId);
    if (!metadata || metadata.anilistId !== anilistId) throw notFound(`No AniList anime with id ${anilistId}`);
    const normalizeTitle = (value: string) => value.toLowerCase().normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
    const knownTitles = [metadata.title, metadata.altTitles.romaji, metadata.altTitles.english, metadata.altTitles.native]
      .filter((value): value is string => Boolean(value)).map(normalizeTitle);
    if (!knownTitles.includes(normalizeTitle(anime.title))) {
      throw badRequest('AniList title does not match this anime. Check the ID before linking.');
    }
    if (anime.releaseYear && metadata.releaseYear && anime.releaseYear !== metadata.releaseYear) {
      throw badRequest('AniList release year does not match this anime. Check the ID before linking.');
    }
    const existingNative = await repos.findAnimeByAnilistId(anilistId);
    if (existingNative && existingNative.id !== anime.id) throw conflict('This AniList anime already exists as a separate library entry. Manage that entry instead of creating a duplicate link.');
    const existingLink = await repos.findAnimeByAniListLinkId(anilistId);
    if (existingLink && existingLink.id !== anime.id) throw conflict('This AniList ID is already linked to another anime in your library.');
    const updated = await repos.linkAnimeToAniList(anime.id, anilistId);
    if (!updated) throw notFound('Anime not found');
    return c.json({ anime: updated, linkedMetadata: metadata });
  });

  authed.delete('/anime/:id', async (c) => {
    const ok = await repos.deleteAnime(idParam(c));
    if (!ok) throw notFound('Anime not found');
    return c.json({ ok: true });
  });

  authed.post('/anime/:id/refresh', async (c) => {
    const anime = await repos.findAnimeById(idParam(c));
    if (!anime) throw notFound('Anime not found');
    if (anime.metadataSource === 'manual') {
      throw badRequest('This anime was added manually and has no provider metadata to refresh');
    }
    const metadata = await anilist.byId(anime.anilistId);
    if (!metadata) throw notFound('AniList no longer returns this anime — metadata not refreshed');
    const updated = await repos.updateAnimeMetadata(anime.id, {
      anilistId: anime.anilistId,
      slug: anime.slug, // slug intentionally stays stable — URLs never break
      title: metadata.title,
      description: metadata.description,
      poster: metadata.poster || anime.poster,
      banner: metadata.banner || anime.banner,
      genres: metadata.genres,
      releaseYear: metadata.releaseYear,
      status: metadata.status,
    });
    return c.json({ anime: updated });
  });

  authed.post('/manual-anime', async (c) => {
    const body = await parseBody(c, manualAnimeSchema);
    const slug = slugify(body.title, `manual-${Date.now()}`);
    if (await repos.findAnimeBySlug(slug)) {
      throw conflict('An anime with this title or URL slug already exists');
    }

    // Reserve a timestamp-sized negative ID for manual records. Kitsu IDs are
    // much smaller; metadata_source keeps the two providers distinct.
    let syntheticId = -Date.now();
    while (await repos.findAnimeByAnilistId(syntheticId)) syntheticId -= 1;

    const anime = await repos.insertAnime({
      anilistId: syntheticId,
      metadataSource: 'manual',
      slug,
      title: body.title,
      description: body.description,
      poster: body.poster,
      banner: body.banner,
      genres: body.genres,
      releaseYear: body.releaseYear,
      status: body.status,
    });

    for (let number = 1; number <= body.initialEpisodes; number += 1) {
      await repos.insertEpisode({
        animeId: anime.id,
        episodeNumber: number,
        seasonNumber: 1,
        episodeType: 'EPISODE',
        title: '',
      });
    }
    return c.json({ anime, episodesCreated: body.initialEpisodes }, 201);
  });

  authed.post('/import', async (c) => {
    const { anilistId } = await parseBody(c, importSchema);
    const existing = await repos.findAnimeByAnilistId(anilistId);
    if (existing) return c.json({ anime: existing, alreadyImported: true });

    const metadata = await anilist.byId(anilistId);
    if (!metadata) throw notFound(`No AniList anime with id ${anilistId}`);
    try {
      const created = await repos.insertAnime({
        anilistId: metadata.anilistId,
        metadataSource: metadata.anilistId < 0 ? 'kitsu' : 'anilist',
        slug: metadata.slug,
        title: metadata.title,
        description: metadata.description,
        poster: metadata.poster,
        banner: metadata.banner,
        genres: metadata.genres,
        releaseYear: metadata.releaseYear,
        status: metadata.status,
      });
      return c.json({ anime: created, alreadyImported: false }, 201);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw conflict('Could not import — the generated slug collides with an existing anime');
      }
      throw error;
    }
  });

  authed.post('/anime/:id/episodes/bulk', async (c) => {
    const anime = await repos.findAnimeById(idParam(c));
    if (!anime) throw notFound('Anime not found');
    const body = await parseBody(c, bulkEpisodeRangeSchema);
    let created = 0;
    let skipped = 0;
    for (let number = body.fromEpisode; number <= body.toEpisode; number += 1) {
      const duplicate = await repos.findEpisodeDuplicate(
        anime.id, body.seasonNumber, number, body.episodeType,
      );
      if (duplicate) {
        skipped += 1;
        continue;
      }
      await repos.insertEpisode({
        animeId: anime.id,
        episodeNumber: number,
        seasonNumber: body.seasonNumber,
        episodeType: body.episodeType,
        title: '',
      });
      created += 1;
    }
    return c.json({ created, skipped, total: body.toEpisode - body.fromEpisode + 1 });
  });

  authed.post('/anime/:id/megavid-sources/bulk', async (c) => {
    const anime = await repos.findAnimeById(idParam(c));
    if (!anime) throw notFound('Anime not found');
    const body = await parseBody(c, megaVidBulkSourceSchema);
    const episodes = await repos.episodesForAnimeAdmin(anime.id);
    let episodesCreated = 0;
    let sourcesCreated = 0;
    let skipped = 0;

    for (let number = body.fromEpisode; number <= body.toEpisode; number += 1) {
      const existingEpisode = episodes.find((item) =>
        item.seasonNumber === body.seasonNumber &&
        item.episodeNumber === number &&
        item.episodeType === 'EPISODE',
      );
      let episodeId: number;
      if (existingEpisode) {
        episodeId = existingEpisode.id;
      } else {
        const createdEpisode = await repos.insertEpisode({
          animeId: anime.id,
          episodeNumber: number,
          seasonNumber: body.seasonNumber,
          episodeType: 'EPISODE',
          title: '',
        });
        episodeId = createdEpisode.id;
        episodesCreated += 1;
      }

      const duplicate = await repos.findSourceDuplicate(episodeId, 'MegaVid');
      if (duplicate) {
        skipped += 1;
        continue;
      }
      const embedUrl = `https://megavid.buzz/ani/${body.anilistId}/${number}/sub`;
      const validation = validateEmbedUrl(embedUrl, config.embedAllowedHosts);
      if (!validation.valid) {
        throw new AppError(400, 'INVALID_EMBED_URL', validation.reason ?? 'MegaVid embed URL rejected');
      }
      await repos.insertEpisodeSource(episodeId, 'MegaVid', validation.normalizedUrl ?? embedUrl);
      sourcesCreated += 1;
    }

    return c.json({ episodesCreated, sourcesCreated, skipped, total: body.toEpisode - body.fromEpisode + 1 });
  });

  authed.post('/anime/:id/episodes/import-catalogue', async (c) => {
    const anime = await repos.findAnimeById(idParam(c));
    if (!anime) throw notFound('Anime not found');
    const catalogue = await loadEpisodeCatalogue(anime);
    const maxImport = 250;
    const selected = catalogue.items.slice(0, maxImport);
    let imported = 0;
    let updated = 0;
    let skipped = 0;

    for (const item of selected) {
      if (!Number.isFinite(item.episodeNumber) || item.episodeNumber < 0) {
        skipped += 1;
        continue;
      }
      const seasonNumber = Number.isFinite(item.seasonNumber) && item.seasonNumber >= 0
        ? Math.trunc(item.seasonNumber)
        : 1;
      const title = (item.title ?? '').trim().slice(0, 300);
      const duplicate = await repos.findEpisodeDuplicate(
        anime.id, seasonNumber, item.episodeNumber, 'EPISODE',
      );
      if (duplicate) {
        if (title && await repos.updateEpisodeTitleIfEmpty(duplicate.id, title)) updated += 1;
        else skipped += 1;
        continue;
      }
      await repos.insertEpisode({
        animeId: anime.id,
        episodeNumber: item.episodeNumber,
        seasonNumber,
        episodeType: 'EPISODE',
        title,
      });
      imported += 1;
    }

    return c.json({
      total: catalogue.items.length,
      imported,
      updated,
      skipped,
      provider: catalogue.provider,
      truncated: catalogue.items.length > maxImport,
    });
  });

  authed.post('/anime/:id/episodes', async (c) => {
    const anime = await repos.findAnimeById(idParam(c));
    if (!anime) throw notFound('Anime not found');
    const body = await parseBody(c, episodeCreateSchema);
    const duplicate = await repos.findEpisodeDuplicate(
      anime.id,
      body.seasonNumber,
      body.episodeNumber,
      body.episodeType,
    );
    if (duplicate) {
      throw conflict(
        'This episode already exists — add another player source to it instead of creating a duplicate',
      );
    }
    const episode = await repos.insertEpisode({
      animeId: anime.id,
      episodeNumber: body.episodeNumber,
      seasonNumber: body.seasonNumber,
      episodeType: body.episodeType,
      title: body.title,
    });
    return c.json({ episode }, 201);
  });

  authed.delete('/episodes/:id', async (c) => {
    const ok = await repos.deleteEpisode(idParam(c));
    if (!ok) throw notFound('Episode not found');
    return c.json({ ok: true });
  });

  authed.post('/episodes/:id/sources', async (c) => {
    const episode = await repos.findEpisodeById(idParam(c));
    if (!episode) throw notFound('Episode not found');
    const body = await parseBody(c, sourceCreateSchema);
    const validation = validateEmbedUrl(body.embedUrl, config.embedAllowedHosts);
    if (!validation.valid) {
      throw new AppError(400, 'INVALID_EMBED_URL', validation.reason ?? 'Embed URL rejected');
    }
    const duplicate = await repos.findSourceDuplicate(episode.id, body.providerName);
    if (duplicate) {
      throw conflict('A source with this provider name already exists on this episode');
    }
    const source = await repos.insertEpisodeSource(
      episode.id,
      body.providerName,
      validation.normalizedUrl ?? body.embedUrl,
    );
    return c.json({ source }, 201);
  });

  authed.patch('/sources/:id', async (c) => {
    const id = idParam(c);
    const body = await parseBody(c, sourcePatchSchema);
    const ok = await repos.setSourceActive(id, body.isActive);
    if (!ok) throw notFound('Source not found');
    return c.json({ source: await repos.findSourceById(id) });
  });

  authed.delete('/sources/:id', async (c) => {
    const ok = await repos.deleteSource(idParam(c));
    if (!ok) throw notFound('Source not found');
    return c.json({ ok: true });
  });

  admin.route('/', authed);
  return admin;
}
