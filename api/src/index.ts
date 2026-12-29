/**
 * Cloudflare Worker entry point.
 *
 * - fetch: serves the Watchanime API (public + admin routes, sitemap, robots).
 * - scheduled: imports catalogue metadata and episode lists every three hours,
 *   then runs any separately authorized video-embed source connectors.
 */
import type { Hono } from 'hono';
import { createApp, type AppDeps } from './app';
import { createD1Db } from './db/d1';
import { createRepositories } from './db/repositories';
import { parseAllowedHosts } from './lib/embed-url';
import { FixedWindowRateLimiter } from './lib/rate-limit';
import { GraphqlAniListService } from './services/anilist';
import { KitsuAnimeService } from './services/kitsu';
import { ResilientAnimeService } from './services/resilient-anime';
import { createCache } from './services/cache';
import { AnimeChanService } from './services/animechan';
import { runScheduledSync } from './sync/connector';

export interface Env {
  DB: Parameters<typeof createD1Db>[0];
  ADMIN_JWT_SECRET: string;
  ADMIN_SETUP_KEY?: string;
  EMBED_ALLOWED_HOSTS?: string;
  SITE_BASE_URL?: string;
  CORS_ORIGINS?: string;
  ADMIN_PBKDF2_ITERATIONS?: string;
}

const DEFAULT_EMBED_HOSTS =
  'youtube.com,youtube-nocookie.com,player.vimeo.com,www.dailymotion.com,geo.dailymotion.com,megavid.buzz';
const DEFAULT_CORS_ORIGINS = 'http://localhost:5173,http://127.0.0.1:5173';

function parseCsv(value: string | undefined, fallback: string): string[] {
  return (value && value.length > 0 ? value : fallback)
    .split(',')
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);
}

function createAnimeService(): ResilientAnimeService {
  return new ResilientAnimeService(
    new GraphqlAniListService(createCache('anilist')),
    new KitsuAnimeService(createCache('kitsu')),
  );
}

let cachedApp: Hono | null = null;

function getApp(env: Env): Hono {
  if (cachedApp) return cachedApp;
  const db = createD1Db(env.DB);
  const deps: AppDeps = {
    db,
    repos: createRepositories(db),
    anilist: createAnimeService(),
    animeChan: new AnimeChanService(createCache('animechan')),
    triggerCatalogueSync: () => runScheduledSync(env, createAnimeService()),
    config: {
      jwtSecret: env.ADMIN_JWT_SECRET,
      setupKey: env.ADMIN_SETUP_KEY ?? null,
      embedAllowedHosts: [...new Set([
        ...parseAllowedHosts(
          env.EMBED_ALLOWED_HOSTS && env.EMBED_ALLOWED_HOSTS.length > 0
            ? env.EMBED_ALLOWED_HOSTS
            : DEFAULT_EMBED_HOSTS,
        ),
        'megavid.buzz',
      ])],
      siteBaseUrl: env.SITE_BASE_URL ?? '',
      corsOrigins: parseCsv(env.CORS_ORIGINS, DEFAULT_CORS_ORIGINS),
      pbkdf2Iterations: Math.max(
        1000,
        Number.parseInt(env.ADMIN_PBKDF2_ITERATIONS ?? '100000', 10) || 100000,
      ),
    },
    limiters: {
      api: new FixedWindowRateLimiter(60_000, 120),
      login: new FixedWindowRateLimiter(60_000, 5),
    },
  };
  cachedApp = createApp(deps);
  return cachedApp;
}

export default {
  fetch(request: Request, env: Env, ctx: ExecutionContext): Response | Promise<Response> {
    return getApp(env).fetch(request, env, ctx);
  },
  scheduled(_event: unknown, env: Env, ctx: ExecutionContext): void {
    ctx.waitUntil(runScheduledSync(env, createAnimeService()));
  },
};
