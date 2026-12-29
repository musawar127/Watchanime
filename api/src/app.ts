/**
 * Hono app factory. Dependencies are injected so the test suite can run the
 * exact same application against an in-memory SQLite database.
 */

import { Hono } from 'hono';
import { cors } from 'hono/cors';
import type { Db } from './db/db';
import type { Repositories } from './db/repositories';
import type { AniListService } from './services/anilist';
import type { AnimeChanService } from './services/animechan';
import { FixedWindowRateLimiter } from './lib/rate-limit';
import { AppError } from './lib/errors';
import { publicRoutes, robotsHandler, sitemapHandler } from './routes/public';
import { adminRoutes } from './routes/admin';

export interface AppConfig {
  jwtSecret: string;
  setupKey: string | null;
  embedAllowedHosts: string[];
  siteBaseUrl: string;
  corsOrigins: string[];
  pbkdf2Iterations: number;
}

export interface AppDeps {
  db: Db;
  repos: Repositories;
  anilist: AniListService;
  /** Optional cached AnimeChan quotes; never used as catalogue identity data. */
  animeChan?: AnimeChanService;
  /** Starts the same idempotent catalogue/mapping/episode/embed sync as the cron trigger. */
  triggerCatalogueSync?: () => Promise<void>;
  config: AppConfig;
  limiters: {
    api: FixedWindowRateLimiter;
    login: FixedWindowRateLimiter;
  };
}

export function createApp(deps: AppDeps): Hono {
  const app = new Hono();

  // Basic response hardening for every route.
  app.use('*', async (c, next) => {
    await next();
    c.header('X-Content-Type-Options', 'nosniff');
    c.header('X-Frame-Options', 'DENY');
  });

  app.use(
    '/api/*',
    cors({
      origin: (origin: string) => (deps.config.corsOrigins.includes(origin) ? origin : undefined),
      allowMethods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
      allowHeaders: ['Authorization', 'Content-Type'],
      maxAge: 86_400,
    }),
  );

  app.get('/', (c) =>
    c.json({
      name: 'Watchanime API',
      status: 'ok',
      phase: 1,
      docs: 'https://github.com/musawar127/Watchanime',
    }),
  );

  app.get('/sitemap.xml', sitemapHandler(deps));
  app.get('/robots.txt', robotsHandler(deps));

  app.route('/api', publicRoutes(deps));
  app.route('/api/admin', adminRoutes(deps));

  app.notFound((c) => c.json({ error: { code: 'NOT_FOUND', message: 'Route not found' } }, 404));

  app.onError((error, c) => {
    if (error instanceof AppError) {
      return c.json({ error: { code: error.code, message: error.message } }, error.status as 404);
    }
    console.error('Unhandled error:', error instanceof Error ? error.stack : error);
    return c.json({ error: { code: 'INTERNAL', message: 'Internal server error' } }, 500);
  });

  return app;
}
