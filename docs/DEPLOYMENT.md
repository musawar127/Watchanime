# Deployment guide (Cloudflare)

Phase 1 deploys **two Cloudflare products**:

1. **Cloudflare Workers** — the API worker (`api/`) with the D1 binding and the cron trigger.
2. **Cloudflare Pages** — the React frontend (`frontend/`).

You need: a Cloudflare account, Node.js 20+, and `wrangler` CLI (installed automatically with the `api` workspace).

---

## 1. Create the D1 database

```bash
cd api
npx wrangler d1 create watchanime
```

Copy the printed `database_id` into `api/wrangler.toml`:

```toml
[[d1_databases]]
binding = "DB"
database_name = "watchanime"
database_id = "<paste here>"
```

## 2. Apply migrations (remote)

```bash
npm run db:migrate:remote          # from the repo root
# or, from api/:
npx wrangler d1 migrations apply watchanime --remote
```

This creates the `anime`, `episodes`, `episode_sources` and `admin_users` tables.

## 3. Set the worker secrets

Generate strong values (for example `openssl rand -hex 32`):

```bash
cd api
npx wrangler secret put ADMIN_JWT_SECRET      # long random string — signs admin session JWTs
npx wrangler secret put ADMIN_SETUP_KEY      # random string — first-admin setup key
```

Optional plain vars (already defaulted in `wrangler.toml`, editable there):

| Var | Purpose |
| --- | --- |
| `EMBED_ALLOWED_HOSTS` | Comma-separated iframe host allowlist. Defaults: `youtube.com,youtube-nocookie.com,player.vimeo.com,www.dailymotion.com,geo.dailymotion.com`. Extend **only** with providers that authorize you to embed their player. |
| `SITE_BASE_URL` | Your public site origin, e.g. `https://watchanime.example.com` — used to generate absolute URLs in `sitemap.xml`. |
| `CORS_ORIGINS` | Comma-separated allowed origins — only needed if the frontend calls the worker cross-origin (not needed in the same-origin setup below). |

## 4. Deploy the API worker

```bash
cd api
npx wrangler deploy
```

Note the worker URL, e.g. `https://watchanime-api.<your-subdomain>.workers.dev`. Verify:

```bash
curl https://watchanime-api.<your-subdomain>.workers.dev/api/health
# {"ok":true,"db":true}
```

The cron trigger is registered automatically from `wrangler.toml` (`0 */6 * * *`). The current scheduled worker runs the idempotent catalogue sync: it imports up to 30 unique trending/popular records per run, resolves Kitsu-to-AniList IDs only through Kitsu's explicit mapping endpoint, imports episode metadata for new records, and rotates through the saved library in batches of 30 to backfill missing episode numbers/titles. It then runs enabled embed-pattern connectors. The currently registered MegaVid connector generates the supplied URL shape (`https://megavid.buzz/ani/{AniList ID}/{episode}/sub`) for existing episode records and saves it only if it passes the host allowlist. This is URL-pattern generation, **not provider-side episode discovery or a playback guarantee**; availability must be tested on the provider/player page. Existing anime, episodes, and sources are preserved; duplicate imports are skipped.

## 5. Build the frontend

Edit `frontend/public/_redirects` and replace `YOUR-WORKER-URL` (both lines) with your worker URL from step 4. This makes `/api/*` and `/sitemap.xml` same-origin proxies, so no CORS is needed:

```
/api/*       https://watchanime-api.<your-subdomain>.workers.dev/api/:splat 200
/sitemap.xml https://watchanime-api.<your-subdomain>.workers.dev/sitemap.xml 200
/*           /index.html 200
```

Then build:

```bash
cd frontend
npm install
npm run build          # outputs frontend/dist
```

## 6. Deploy the frontend to Cloudflare Pages

### Option A — direct upload (CLI)

```bash
cd frontend
npx wrangler pages deploy dist --project-name watchanime
```

### Option B — Git integration (recommended long-term)

In the Cloudflare dashboard → Workers & Pages → Create → Pages → Connect to Git:

- Repository: this repository, production branch `main`
- Build configuration: framework preset **Vite**, build command `npm run build`, build output directory `frontend/dist`
- Add an environment variable `CI=true` if your repo path differs.

When using Option B, the `frontend/public/_redirects` file is published automatically with the build output.

> Alternative to same-origin proxying: skip editing `_redirects`' `/api` line and instead set `VITE_API_BASE_URL=https://watchanime-api.<your-subdomain>.workers.dev` at build time, plus set `CORS_ORIGINS` on the worker to your Pages origin (`https://<project>.pages.dev` or your custom domain). The same-origin proxy setup above is recommended (fewer moving parts, no CORS).

## 7. Post-deployment verification checklist

1. `https://<your-pages-url>/` — homepage renders trending/popular sections (served through the AniList proxy).
2. `https://<your-pages-url>/anime/<slug-of-a-trending-anime>` — metadata page renders (not yet imported ⇒ "no episodes" empty state).
3. `https://<your-pages-url>/sitemap.xml` — proxy returns the XML from the worker.
4. `https://<your-pages-url>/admin/setup` — create the first admin (needs `ADMIN_SETUP_KEY`).
5. Admin → Dashboard → **Run bulk catalogue sync** to start the scheduled metadata/backfill workflow immediately; review Worker logs for its counts/errors. The same workflow repeats every six hours.
6. Admin → Library → open an anime → **Import available catalogue episodes** to backfill its episode list, or use the MegaVid bulk embed tool to generate embed URLs for an episode range.
7. Open the public anime/watch page and test an embed. Generated MegaVid URLs are not verified until the provider actually plays that episode.
8. `npx wrangler tail` (from `api/`) — watch sync summaries and errors while clicking around.

## 8. Updating

- Code changes to the API: `cd api && npx wrangler deploy`.
- New SQL migrations: add `api/migrations/NNNN_*.sql`, then `npx wrangler d1 migrations apply watchanime --remote`.
- Frontend changes: rebuild + redeploy Pages.

## Troubleshooting

| Symptom | Cause / fix |
| --- | --- |
| `/api/*` returns 522/525 or a Cloudflare error page | `_redirects` still contains the `YOUR-WORKER-URL` placeholder — replace it, redeploy Pages. |
| `database_id` error on deploy | You did not paste the D1 `database_id` from step 1 into `wrangler.toml`. |
| Admin setup says "already exists" | An admin account already exists; the setup route is one-time by design. |
| Sitemap 404 | `SITE_BASE_URL` var not set on the worker, or the `/sitemap.xml` proxy line missing. |
| CORS errors in console | You chose the cross-origin mode without setting `CORS_ORIGINS` on the worker. |
