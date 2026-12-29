# Watchanime API integrations

This document is the implementation and readiness ledger for the API inventory supplied for Watchanime.

## Active runtime integrations

| API | Current use | Runtime route / behavior |
|---|---|---|
| AniList | Primary canonical anime metadata, search, trending/popular, airing and episode catalogue | Existing catalogue service |
| Kitsu | Metadata fallback and episode metadata | Existing fallback service; negative internal IDs remain separate from AniList IDs |
| Shikimori | Additional discovery search and metadata cross-check | `GET /api/extras/shikimori/search?q=...`; results are suggestions only, never auto-imported |
| Animechan | Random anime quote | `GET /api/quotes/random` and optional `?anime=`; cached for 15 minutes |
| NekosBest | SFW anime-style image | `GET /api/extras/image?provider=nekosbest` |
| Waifu.im | SFW anime illustration | `GET /api/extras/image?provider=waifuim` |
| Waifu.pics | SFW anime image | `GET /api/extras/image?provider=waifupics` |
| Danbooru | General-rated anime artwork search only | `GET /api/extras/artwork?q=...`; forces `rating:g`, rejects all other ratings and non-HTTPS media; cached 15 minutes |
| Catboy | Image endpoint | `GET /api/extras/image?provider=catboy`; response must contain an HTTPS image URL |
| MangaDex | Separate manga search (not anime episodes) | `GET /api/extras/manga/search?q=...` |
| Studio Ghibli API | Ghibli film catalogue | `GET /api/extras/ghibli/films`; kept separate from general anime catalogue |
| Trace Moe | User-initiated screenshot scene identification | `POST /api/extras/identify` with JSON `{"imageUrl":"https://..." }`; supplied public URL is sent to Trace Moe, never auto-collected |
| Anime News Network | News RSS feed | `GET /api/extras/news`; returns article titles, links and dates, not copied article bodies |

All supplementary endpoints are separate from anime/episode rows. They do not create playable sources.

## Duplicate prevention and identity policy

- AniList remains the canonical identity where an exact AniList ID is known.
- Kitsu legacy rows use negative IDs and are never treated as AniList IDs.
- Migration `0004_external_provider_ids.sql` adds `anime_external_ids`, unique on (provider, external_id) and (anime_id, provider).
- Repository helpers `findAnimeByExternalId` and `attachAnimeExternalId` reject conflicting ownership. They are intended for verified ID mappings only.
- Do not auto-merge records by fuzzy title similarity. Title + year can produce a review suggestion, not an identity assertion.
- Episode identity remains (anime_id, season_number, episode_number, episode_type); metadata import must update/fill the existing episode rather than create another.
- Manga chapters, quotes, images, news and Trace Moe results are separate content types and must never be inserted as anime episodes.

## APIs that are not enabled yet

| API | Reason / next requirement |
|---|---|
| AniAPI | OAuth app credentials and current documented endpoint/terms verification required. Its directory label “streaming” is not evidence of authorized playable embed URLs. |
| AniDB | HTTP API endpoint is plain HTTP and requires registered client identification; not called from the Worker to avoid sending requests over an unencrypted connection. Revisit only if AniDB offers a supported HTTPS route. |
| MyAnimeList | OAuth app credentials required; never store user passwords. |
| Mangapi | Endpoint contract and terms need verification; MangaDex is the active manga catalogue adapter. |
| Jikan | Public Jikan API is discontinued as of October 2026; do not deploy against the retired public endpoint. |
| Waifu image APIs | Only the image endpoints above are enabled. No adult/NSFW category is exposed. |

## Credentials

Credentials for AniAPI, AniDB, MyAnimeList and Danbooru must be provided by the project owner and stored as Cloudflare Worker secrets. Never commit credentials or expose them to browser bundles. OAuth integrations must use the provider's documented consent flow.

## Limits and operational notes

- Shikimori requires a descriptive User-Agent, attribution links, and no more than 5 requests/second and 90/minute; search results include the provider URL.
- AnimeChan quote route uses 15-minute cache; the older community quote route is retained for compatibility and caches for 1 hour.
- Danbooru read requests are kept low-volume and cached; only General (`g`) rating is returned.
- Public APIs can change, rate-limit or go offline. Endpoint errors should not break the core catalogue.
- All API output is treated as untrusted data, validated before response, and cached where practical.
- SFW image adapters reject non-HTTPS image URLs. Trace Moe is called only on an explicit user request.

## Current video-source boundary

Video embeds are a separate provider integration. Metadata, image, quote, news, manga and scene-identification APIs never create video-source records. A video source may be attached only through a separately authorized and tested embed provider. No DRM, access-control, or protected-stream bypass is implemented.
