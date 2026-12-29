# External API Integration Plan

This document records the API inventory supplied for Watchanime and the safe integration boundary for each service.

## Canonical identity and duplicate prevention

- AniList remains the canonical anime record ID where an exact provider mapping exists.
- Kitsu remains the current fallback; its negative IDs are legacy internal identifiers and must not be treated as universal provider IDs.
- Before importing any additional provider record, resolve its external ID to an existing AniList ID using an authoritative mapping endpoint. If no authoritative mapping exists, compare normalized title aliases AND release year; ambiguous matches are review-only and must never auto-merge.
- Store provider identifiers in a dedicated mapping table with a unique constraint on (provider, external_id), and a unique canonical mapping per provider/anime. Do not encode multiple providers into the current `anime.anilist_id` column.
- Episode identity remains (anime_id, season_number, episode_number, episode_type). Upserts may fill empty metadata but must not create a second episode for the same identity.
- Metadata, images, quotes, news, manga, and video embeds are separate data classes. No metadata API response may be converted into a video URL.

## API inventory

| API | Intended role | Integration rule |
|---|---|---|
| AniAPI | Anime metadata, tracker integrations | Optional adapter; requires OAuth and endpoint/terms review. “Streaming” in a directory listing is not proof of a usable or authorized embed source. |
| AniDB | Detailed anime metadata | Optional adapter; implement only with documented client/auth requirements and rate limits. |
| AniList | Canonical anime metadata, airing schedule | Existing primary provider. |
| AnimeChan | Quotes | Optional supplementary quote endpoint; never creates anime/episode rows. |
| AnimeFacts | Facts | Optional supplementary fact endpoint; never creates anime/episode rows. |
| Anime News Network | Industry news | Separate news feed, not catalogue identity. |
| Catboy | Neko images/GIFs | Optional image widget only. |
| Danbooru | Anime artwork search | Optional image search; API key, content-rating and safe-image filtering required. |
| Jikan | MyAnimeList metadata/episodes | Candidate metadata fallback; map MAL IDs to AniList authoritatively before importing. |
| Kitsu | Anime and episode metadata | Existing fallback and episode metadata provider. |
| MangaDex | Manga catalogue | Separate manga domain; do not mix manga chapters with anime episodes. |
| Mangapi | Manga page translation | Separate opt-in manga utility; validate API availability and terms first. |
| MyAnimeList | Anime/manga metadata | OAuth integration requires user-owned credentials; no secret may be committed. |
| NekosBest | Neko images/GIFs | Optional image widget only. |
| Shikimori | Anime metadata and tracking | Candidate metadata fallback; resolve IDs before importing and respect API limits. |
| Studio Ghibli | Ghibli film metadata | Optional curated film catalogue; dedupe by external ID and title/year. |
| Trace Moe | Screenshot-to-anime identification | User-initiated identification tool; never run automatically on user images. |
| Waifu.im | Anime images | Optional image widget; apply safe-content filtering. |
| Waifu.pics | Anime images | Optional image widget; apply safe-content filtering. |

## Credentials and rollout

The following integrations require credentials or additional account setup before they can be enabled: AniAPI OAuth, AniDB client/auth details, Danbooru API key, and MyAnimeList OAuth. Keep all credentials in Cloudflare Worker secrets, never in source files or frontend bundles.

Public/no-auth services still require endpoint verification, response validation, caching, rate limiting, attribution/terms review, and automated tests before production activation. A provider being listed in a public API directory does not guarantee uptime, unrestricted use, or rights to redistribute its content.

## Current implementation snapshot

At the time this document was added, runtime catalogue discovery uses AniList with Kitsu fallback. Other APIs listed above are inventoried here but are not represented as active integrations until their adapters, deduplication tests, and runtime health checks are implemented. MegaVid is a separately configured embed-pattern connector and is not an anime metadata API.
