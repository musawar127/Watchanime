import { Hono } from 'hono';
import type { Context } from 'hono';
import type { AppDeps } from '../app';
import { AppError, conflict, forbidden, isUniqueViolation, notFound, unauthorized } from '../lib/errors';
import { validateEmbedUrl } from '../lib/embed-url';
import { hashPassword, verifyPassword } from '../lib/password';
import { signAdminJwt, verifyAdminJwt } from '../lib/jwt';
import {
  episodeCreateSchema,
  importSchema,
  loginSchema,
  numberParam,
  parseBody,
  setupSchema,
  sourceCreateSchema,
  sourcePatchSchema,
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

  authed.delete('/anime/:id', async (c) => {
    const ok = await repos.deleteAnime(idParam(c));
    if (!ok) throw notFound('Anime not found');
    return c.json({ ok: true });
  });

  authed.post('/anime/:id/refresh', async (c) => {
    const anime = await repos.findAnimeById(idParam(c));
    if (!anime) throw notFound('Anime not found');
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

  authed.post('/import', async (c) => {
    const { anilistId } = await parseBody(c, importSchema);
    const existing = await repos.findAnimeByAnilistId(anilistId);
    if (existing) return c.json({ anime: existing, alreadyImported: true });

    const metadata = await anilist.byId(anilistId);
    if (!metadata) throw notFound(`No AniList anime with id ${anilistId}`);
    try {
      const created = await repos.insertAnime({
        anilistId: metadata.anilistId,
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
