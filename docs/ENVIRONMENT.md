# Environment variables

Every variable, where it lives, and how to set it. **Secrets are never exposed to the frontend bundle.**

## API worker (Cloudflare Workers) — secrets

Set with `npx wrangler secret put <NAME>` (from `api/`), or the dashboard → Workers → watchanime-api → Settings → Variables. Locally, put them in `api/.dev.vars` (git-ignored).

| Name | Required | Description |
| --- | --- | --- |
| `ADMIN_JWT_SECRET` | Yes | Long random string (e.g. `openssl rand -hex 32`). Signs the admin session JWTs (HS256, 24 h expiry). |
| `ADMIN_SETUP_KEY` | Yes (first run) | Random string required by `POST /api/admin/setup`. Only usable while zero admins exist. |

## API worker (Cloudflare Workers) — plain vars

Set in `api/wrangler.toml` under `[vars]`.

| Name | Default | Description |
| --- | --- | --- |
| `EMBED_ALLOWED_HOSTS` | `youtube.com,youtube-nocookie.com,player.vimeo.com,www.dailymotion.com,geo.dailymotion.com` | Comma-separated allowlist of iframe embed hosts. A source URL is accepted (server-side) and rendered (client-side) only if its host matches an entry exactly or as a subdomain. **Extend only with providers that authorize you to embed their player.** |
| `SITE_BASE_URL` | *(empty)* | Public site origin (e.g. `https://watchanime.example.com`). Used for absolute URLs in `sitemap.xml`. Leave empty during local development. |
| `CORS_ORIGINS` | `http://localhost:5173,http://127.0.0.1:5173` | Comma-separated browser origins allowed to call the API cross-origin. In the recommended same-origin Pages `_redirects` proxy setup, this can stay as the local default. |
| `ADMIN_PBKDF2_ITERATIONS` | `100000` | PBKDF2 iteration count for password hashing. Lower (e.g. `50000`) if you hit CPU limits on the Workers free plan; higher on paid plans. |

## Frontend (Cloudflare Pages / Vite)

Vite exposes only `VITE_*` variables at build time. Create `frontend/.env` locally (git-ignored) or set them in the Pages project settings.

| Name | Required | Description |
| --- | --- | --- |
| `VITE_API_BASE_URL` | No | Absolute API base for cross-origin setups (e.g. `https://watchanime-api.<sub>.workers.dev`). **Leave unset for the recommended same-origin `/api` proxy setup** (works locally through the Vite dev proxy, in production through Pages `_redirects`). |

## Local development files (never committed)

| File | Contents |
| --- | --- |
| `api/.dev.vars` | `ADMIN_JWT_SECRET`, `ADMIN_SETUP_KEY`, optional `EMBED_ALLOWED_HOSTS`, `SITE_BASE_URL`, `CORS_ORIGINS`, `ADMIN_PBKDF2_ITERATIONS` — read by `wrangler dev`. Copy from `api/.dev.vars.example`. |
| `frontend/.env` | Optional `VITE_API_BASE_URL`. |

## What is deliberately NOT an environment variable

- AniList credentials — the AniList GraphQL API is public and documented; no key is required for read queries.
- Embed provider endpoints — the allowlist is the only configuration surface; no provider endpoints are invented by this project.
