# Architecture

## Automatic catalogue sync

The Worker Cron Trigger runs every six hours. It requests trending and popular
anime from the resilient AniList/Kitsu metadata service, de-duplicates by
external ID, and imports up to 30 catalogue records per run. Existing anime
records are preserved. It imports episode numbers and titles where the metadata
provider exposes an episode catalogue, without replacing existing episode
records or sources. Per-anime failures are logged and do not stop the batch.

AniList is the primary metadata source; Kitsu is the fallback and episode
catalogue lookup source. AniList may return HTTP 403 from a particular network
location; discovery then falls back to Kitsu. Neither provider supplies video
streams.

## Video embed providers

Episodes can have multiple external embed sources. The same HTTPS host
allowlist and uniqueness checks apply to manual and automated sources.
The EpisodeSourceConnector registry is empty until a provider's documented API
or explicit embedding authorization is available and its integration is
tested. The MegaVid URL helper is an admin-assisted bulk helper, not proof that
every anime or episode exists on that provider. The system must not guess
hidden stream URLs, bypass DRM/paywalls, remove third-party ads, or proxy/rehost
protected media.

## Operational notes

- Cron schedule: every six hours.
- Sync results and per-item errors are written to Worker logs/Observability.
- Existing anime metadata is not overwritten.
- Duplicate anime and episode records are avoided through external IDs and D1
  unique constraints.
