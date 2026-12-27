# Architecture

## Overview

```
                     ┌──────────────────────────── Cloudflare ────────────────────────────┐
                     │                                                                      │
  Browser ──────────►  Cloudflare Pages (SPA)                                                 │
   │  React 18 + Vite + TS + Tailwind    │                                                    │
   │  /anime/:slug /watch/:id /search …  │  _redirects proxy (/api/*, /sitemap.xml)         │
   ▼                                     ▼                                                    │
  Client-side SEO (title/canonical/OG/JSON-LD)                Cloudflare Worker (Hono)    │
                                                              │  /api public routes        │
                                                              │  /api/admin routes (JWT)    │
                                                              │  /sitemap.xml, /robots.txt  │
                                                              │  scheduled()  ← Cron        │
                                                              ▼                            │
                                                        Cloudflare D1 (SQLite)            │
                                                        anime / episodes /               │
                                                        episode_sources / admin_users     │
                                                              │                            │
                                                              └──► AniList GraphQL API      │
                                                                   (metadata only — cached)
```

## Components

### 1. Frontend (`frontend/`) — Cloudflare Pages

- React 18 + Vite + TypeScript SPA with Tailwind CSS.
- Routing with React Router: `/`, `/anime/:slug`, `/watch/:episodeId`, `/search`, `/genre/:genreSlug`, `/admin/*`.
- All API access goes through a single typed client (`src/api/client.ts`) with a shared error type; the admin token is kept in `sessionStorage` and sent as an `Authorization: Bearer` header.
- SEO is applied client-side via `useSeo` (document title, meta description, canonical URL, Open Graph) and `useJsonLd` (schema.org `TVSeries` / `TVEpisode`), because Phase 1 is a client-rendered SPA. Known limitation (documented honestly): crawlers that don't execute JS only see the shell; prerendering is on the Phase 2 roadmap.
- `public/_redirects`: same-origin proxying of `/api/*` and `/sitemap.xml` to the API worker + SPA fallback to `index.html`.

### 2. API Worker (`api/`) — Cloudflare Workers

Hono application, dependency-injected for testability:

```
createApp({ db, anilist, config })  →  Hono app
index.ts (worker entry) maps env (D1 binding, secrets) → deps
```

- `src/app.ts` — app factory, CORS (allowlisted origins), global error handler, header hardening.
- `src/routes/public.ts` — discovery endpoints, anime/episode detail, genres, sitemap.
- `src/routes/admin.ts` — setup, login, stats, import, episodes, sources.
- `src/services/anilist.ts` — AniList GraphQL client with TTL cache + upstream rate limiting + 429 backoff.
- `src/db/` — `Db` port (first/all/run), D1 adapter, and repositories containing all SQL.
- `src/lib/` — slugify, embed allowlist, JWT, PBKDF2 passwords, zod schemas, rate limiter, errors.
- `src/sync/connector.ts` — cron entry point + source connector interface (see below).

### 3. Database (Cloudflare D1)

Four tables; see `api/migrations/0001_init.sql` for the authoritative schema.

| Table | Identity | Notes |
| --- | --- | --- |
| `anime` | `anilist_id UNIQUE`, `slug UNIQUE` | AniList ID is the external identity; slug is the URL identity. |
| `episodes` | `UNIQUE(anime_id, season_number, episode_number, episode_type)` | Episode identity; prevents duplicate pages. |
| `episode_sources` | `UNIQUE(episode_id, provider_name)` | Many sources per episode; `is_active` flag powers deactivation. |
| `admin_users` | `email UNIQUE` | `password_hash` (PBKDF2) + `role`; created only via the setup flow. |

Necessary additions to the requested minimum columns: `password_hash` (authentication), `created_at`/`updated_at` (auditing), and `is_active` on sources (soft deactivation). All writes use prepared statements with bound parameters — no string interpolation of user input into SQL, ever.

### 4. AniList integration

- GraphQL endpoint: `https://graphql.anilist.co` (official, documented API).
- Queries: trending, popular, search, by-genre, by-id, best-title-match (used by the slug fallback for not-yet-imported anime).
- Caching: TTL cache (search/trending/popular 5–10 min, details 60 min). The runtime uses the Workers Cache API (`caches.default`) when available, with an in-memory fallback for tests/local dev.
- Upstream protection: an internal fixed-window limiter (~25 req/min) plus one retry with backoff on HTTP 429/5xx.
- **AniList is never a video source** — only metadata (titles, descriptions, posters, banners, genres, status, scores).

### 5. Admin authentication

- First-run: `POST /api/admin/setup` with `ADMIN_SETUP_KEY` — succeeds only while zero admins exist. This key is a Worker **secret**, never in frontend code.
- Login: `POST /api/admin/login` (rate-limited 5 attempts/min/IP) → JWT (HS256, Web Crypto) with 24 h expiry, sent as `Authorization: Bearer …` and verified by middleware on every `/api/admin/*` route (except setup/login).
- Passwords: PBKDF2-SHA256 (100k iterations default, tunable via env) with random 16-byte salt and constant-time verification.
- Sessions live in the browser's `sessionStorage`; XSS surface is minimized by React's default escaping (no `dangerouslySetInnerHTML` anywhere).

### 6. External player architecture (compliance model)

- Episodes have **sources**; a source is `{ provider_name, embed_url, is_active }`.
- `embed_url` is accepted **only** if:
  - it parses as an absolute URL,
  - scheme is `https://` (plain `http://` is allowed only for `localhost` during development),
  - it carries no credentials and no custom port,
  - its host matches the strict allowlist (exact match or subdomain), sourced from the `EMBED_ALLOWED_HOSTS` env var. Defaults are official, documented embed hosts only: `youtube.com`, `youtube-nocookie.com`, `player.vimeo.com`, `www.dailymotion.com`, `geo.dailymotion.com`.
- The frontend independently re-validates the host before rendering an iframe and only ever renders `<iframe src="{validated url}">` — arbitrary HTML fragments are never accepted or rendered.
- Players are rendered responsive 16:9 (`aspect-video`), with `allowfullscreen`, `allow="fullscreen; autoplay; encrypted-media; picture-in-picture"` and `referrerpolicy="strict-origin-when-cross-origin"`.
- Source switching is pure client state (React `key` change) — no full page reload.

### 7. Scheduled sync (Phase 1 = structure only)

`api/src/sync/connector.ts` defines the contract:

```ts
export interface EpisodeSourceCandidate {
  anilistId: number;
  seasonNumber: number;
  episodeNumber: number;
  episodeType: EpisodeType;
  title?: string;
  providerName: string;
  embedUrl: string;          // must pass the same allowlist as manual entry
}

export interface EpisodeSourceConnector {
  readonly id: string;             // unique connector id, e.g. "authorized-provider-x"
  readonly displayName: string;
  readonly enabled: boolean;       // must remain false until authorized + tested
  fetchEpisodeSources(ctx: SyncContext, anilistId: number): Promise<EpisodeSourceCandidate[]>;
}
```

The cron trigger (`0 */6 * * *`) calls `runScheduledSync`, which:

1. logs start/end (visible in `wrangler tail` / observability),
2. iterates the connector registry — **empty in Phase 1** — and performs no work otherwise,
3. for future connectors: every candidate passes the **same embed allowlist and unique constraints** as manual entry, so a bad connector cannot inject arbitrary iframes or duplicate episodes.

Rules for adding a connector (enforced socially, in review): you must have authorization or a documented API from the provider; never scrape hidden stream URLs; never bypass DRM or paywalls; never rehost files. **Do not claim automatic synchronization until a real connector is implemented and tested.**

### 8. Rate limiting

- General public API: 120 requests/min/IP.
- Admin login: 5 attempts/min/IP.
- AniList upstream: ~25 requests/min (per worker instance) + cache TTLs.

In-memory fixed-window counters are per worker isolate. This is a pragmatic Phase 1 trade-off (documented here, not hidden); the durable upgrade path is Cloudflare KV/Durable Objects per-key counters.

### 9. Security checklist

- Prepared SQL statements only (`db.ts` port → D1 `.prepare().bind()`).
- zod validation on every request body/query; body size capped.
- Admin routes behind JWT middleware; setup route behind a secret key and a "no admin exists" precondition.
- Secrets (`ADMIN_JWT_SECRET`, `ADMIN_SETUP_KEY`) are Worker secrets — never Vite `VITE_` vars, never in the bundle.
- Iframe hosts validated server-side at write time and again client-side at render time.
- React escapes all rendered strings; JSON-LD is injected via `textContent`, not `innerHTML`.
- `X-Content-Type-Options: nosniff` on API responses; login/setup responses never echo the stored hash.
- Rate limiting on public and login routes.
- Admin pages marked `noindex` to keep them out of the sitemap/SEO surface.
