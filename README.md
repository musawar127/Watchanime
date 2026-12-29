# Watchanime

Watchanime is an anime **discovery and streaming index** built entirely on Cloudflare's edge platform.

| Layer | Technology |
| --- | --- |
| Frontend | React 18 + Vite + TypeScript + Tailwind CSS (deployed to Cloudflare Pages) |
| Backend | Cloudflare Worker (Hono) with Cloudflare D1 (SQLite) and Cron Triggers |
| Anime metadata | Official [AniList GraphQL API](https://docs.anilist.co/) |
| Video playback | Authorized external iframe embeds only |

> **Content policy — please read.** Watchanime is an *index*. Anime metadata comes from AniList's public API. Player sources are admin-curated embed URLs that must pass a strict host allowlist before they are accepted or served. This project **never hosts, stores, proxies, or re-encodes video files**, never scrapes hidden stream URLs, and never bypasses DRM or access controls. Only providers with documented, authorized embed functionality may be integrated — see `api/src/lib/embed-url.ts` and `docs/ARCHITECTURE.md`.

## Features (Phase 1)

**Public experience**

- Dark, mobile-first responsive interface with loading skeletons, empty states and error states everywhere.
- **Homepage** — trending anime, popular anime, latest library episodes, and genre browsing.
- **Anime details** `/anime/:slug` — banner + poster, main and alternative titles, description, genres, release year, status, full episode list and available episode count.
- **Watch page** `/watch/:episodeId` — responsive 16:9 player area, multiple sources per episode with **in-page source switching**, previous/next episode navigation, anime information panel, and the related episode list.
- **Search page** and **genre pages**, all served through a cached, rate-limited server-side AniList proxy.
- **SEO** — clean slugged URLs, unique per-page titles and descriptions, canonical URLs, Open Graph metadata, JSON-LD structured data, dynamic `sitemap.xml`, `robots.txt` (admin routes excluded).

**Admin dashboard** (`/admin`, protected)

- First-run setup flow, email + password login (PBKDF2 hashing, JWT sessions, login rate limiting).
- Search AniList and import anime metadata into D1 (duplicate-safe by AniList ID).
- Add / remove episodes; add / deactivate / remove authorized embed sources.
- Database overview: library stats, anime list with episode and source counts.
- Refresh anime metadata from AniList (manual metadata synchronization).
- One-click **Run bulk catalogue sync** from the dashboard, using the same idempotent pipeline as the three-hour Cron Trigger.
- Scheduled discovery imports up to 30 trending/popular anime per run; Kitsu records are linked to AniList only through explicit Kitsu mapping records.
- Episode metadata import/backfill from AniList-linked Kitsu catalogue data, with rotating library batches and duplicate protection.
- MegaVid embed URL-pattern generator for episodes (`https://megavid.buzz/ani/{AniList ID}/{episode}/sub`) and admin bulk attachment. This generates embed candidates from the known pattern; it does **not** establish that a provider hosts each episode or guarantee playback.

**Platform**

- D1 schema with unique constraints preventing duplicate anime, episodes and provider sources per episode.
- Prepared SQL statements for every query; zod validation for every input.
- Cron Trigger handler with a documented **source connector interface** — intentionally ships with zero connectors registered, so no automated sync is claimed or performed until a real, authorized connector is implemented.

## Repository layout

```
watchanime/
├── api/                     # Cloudflare Worker (Hono) — backend
│   ├── migrations/          # D1 SQL migrations
│   ├── src/
│   │   ├── db/              # Db port, D1 adapter, repositories
│   │   ├── lib/             # slugify, embed allowlist, auth, validation, rate limit
│   │   ├── routes/          # public + admin API routes
│   │   ├── services/        # AniList GraphQL client + TTL cache
│   │   └── sync/            # Cron + source connector interface
│   └── tests/               # vitest unit + integration tests
├── frontend/                # React SPA (Vite + Tailwind) — Cloudflare Pages
│   ├── public/              # robots.txt, _redirects, favicon
│   └── src/                 # pages, components, hooks, api client
└── docs/                    # ARCHITECTURE / DEPLOYMENT / ENVIRONMENT
```

## Quick start (local development)

Prerequisites: Node.js 20+ (tested with v24), a Cloudflare account (only needed for deployment).

```bash
# 1. Install dependencies for both workspaces
npm install

# 2. Create local worker secrets
cp api/.dev.vars.example api/.dev.vars

# 3. Apply D1 migrations to the local (miniflare) database
npm run db:migrate:local

# 4. Start the API worker → http://127.0.0.1:8787
npm run dev:api

# 5. In a second terminal, start the frontend dev server → http://localhost:5173
npm run dev:web
```

The Vite dev server proxies `/api/*` to `http://127.0.0.1:8787`, so no CORS configuration is needed locally.

### Create the first admin account

1. Set `ADMIN_SETUP_KEY` (and a strong `ADMIN_JWT_SECRET`) in `api/.dev.vars`.
2. Open `http://localhost:5173/admin/setup`, enter the setup key, an email and a password.
3. Log in at `http://localhost:5173/admin/login`.

The setup endpoint works **only while no admin account exists** and only with the correct key.

### Add your first anime + episode + source

1. In the admin dashboard, use **Import** to search AniList and import an anime.
2. Open the anime from **Library** and add an episode (season / number / type / title).
3. Add an embed source to that episode — the URL must be `https://` and its host must be in the allowlist (`EMBED_ALLOWED_HOSTS`, default: YouTube, Vimeo, Dailymotion official embed hosts). Extend the list only with providers that have authorized you to embed their player.
4. Visit the anime page and the watch page from the public site.

## Testing

```bash
npm test         # vitest — unit + integration (in-memory SQLite, real migration SQL)
npm run typecheck
npm run build    # production build of the frontend
```

The integration suite boots the complete Hono app against an in-memory SQLite database, applies the real D1 migration file, and exercises the admin + public API end-to-end (auth, import, dedupe, episodes, sources, allowlist rejection, sitemap).

## Deployment

See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for the full step-by-step guide (D1 creation, migrations, secrets, worker deploy, Pages deploy, verification).

## Environment variables

See [docs/ENVIRONMENT.md](docs/ENVIRONMENT.md) for every secret and variable, where it lives, and how to set it.

## Design documents

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — system design, data model, security model, SEO approach, and the sync connector contract.

## Roadmap (Phase 2+)

- Additional authorized video-source connectors and provider-side episode availability checks (the current MegaVid connector only generates the user-supplied embed URL pattern; it cannot verify the provider's catalogue or playback).
- Server-side rendering / prerendering for stronger SEO beyond the current client-rendered metadata.
- User accounts, watchlists, continue-watching.
- Season grouping and sub/dub filters.
- Cloudflare-native integration tests (`@cloudflare/vitest-pool-workers`).

## Disclaimer

Watchanime hosts no video content. Anime metadata is © AniList and the respective rights holders. Embed providers must only be used through their documented, authorized embed functionality.
