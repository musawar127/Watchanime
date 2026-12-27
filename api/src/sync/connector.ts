/**
 * Cron-triggered synchronization — Phase 1 structure only.
 *
 * The connector registry is INTENTIONALLY EMPTY. Automatic episode
 * synchronization does NOT run until a real, authorized connector is
 * implemented, reviewed and enabled. Do not scrape providers, do not invent
 * APIs, do not bypass DRM/paywalls, do not rehost video files.
 *
 * How to add a connector later:
 *   1. Obtain authorization or a documented API from a provider.
 *   2. Implement `EpisodeSourceConnector` in `src/sync/connectors/<id>.ts`.
 *   3. Export it from `connectors/index.ts` and register it in
 *      `connectorRegistry` with `enabled: true` ONLY after it has been tested.
 *   4. Every candidate it returns goes through the SAME embed allowlist and
 *      the SAME unique constraints as manual admin entry — a bad connector
 *      can never inject arbitrary iframes or duplicate episodes.
 */

import { createD1Db } from '../db/d1';
import { createRepositories, type Repositories } from '../db/repositories';
import { parseAllowedHosts, validateEmbedUrl } from '../lib/embed-url';
import type { EpisodeType } from '../types';

/** A candidate episode+source discovered by a connector. */
export interface EpisodeSourceCandidate {
  anilistId: number;
  seasonNumber: number;
  episodeNumber: number;
  episodeType: EpisodeType;
  title?: string;
  providerName: string;
  /** Must be an authorized embed URL — it still passes the strict allowlist. */
  embedUrl: string;
}

export interface SyncContext {
  log: (...args: unknown[]) => void;
  repos: Repositories;
  allowedHosts: string[];
}

export interface EpisodeSourceConnector {
  /** Unique connector id, e.g. "authorized-provider-x". */
  readonly id: string;
  readonly displayName: string;
  /** Must remain false until the connector is authorized AND tested. */
  readonly enabled: boolean;
  /**
   * Return candidate episode sources for one anime. Only return embed URLs the
   * provider has explicitly authorized for embedding.
   */
  fetchEpisodeSources(ctx: SyncContext, anilistId: number): Promise<EpisodeSourceCandidate[]>;
}

// Phase 1: empty by design — no automatic synchronization is claimed or performed.
export const connectorRegistry: EpisodeSourceConnector[] = [];

export interface SyncEnv {
  DB: Parameters<typeof createD1Db>[0];
  EMBED_ALLOWED_HOSTS?: string;
}

async function applyCandidate(
  ctx: SyncContext,
  candidate: EpisodeSourceCandidate,
): Promise<'imported' | 'skipped' | 'rejected'> {
  const validation = validateEmbedUrl(candidate.embedUrl, ctx.allowedHosts);
  if (!validation.valid) {
    ctx.log(`[sync] rejected candidate from ${candidate.providerName}: ${validation.reason}`);
    return 'rejected';
  }
  const anime = await ctx.repos.findAnimeByAnilistId(candidate.anilistId);
  if (!anime) return 'skipped'; // only imported anime are synced in Phase 1
  const existing = await ctx.repos.findEpisodeDuplicate(
    anime.id,
    candidate.seasonNumber,
    candidate.episodeNumber,
    candidate.episodeType,
  );
  const episode = existing ?? (await ctx.repos.insertEpisode({
    animeId: anime.id,
    episodeNumber: candidate.episodeNumber,
    seasonNumber: candidate.seasonNumber,
    episodeType: candidate.episodeType,
    title: candidate.title ?? '',
  }));
  const duplicateSource = await ctx.repos.findSourceDuplicate(episode.id, candidate.providerName);
  if (duplicateSource) return 'skipped';
  await ctx.repos.insertEpisodeSource(
    episode.id,
    candidate.providerName,
    validation.normalizedUrl ?? candidate.embedUrl,
  );
  return 'imported';
}

/** Entry point invoked by the Cloudflare Cron Trigger. */
export async function runScheduledSync(env: SyncEnv): Promise<void> {
  const startedAt = new Date().toISOString();
  const enabled = connectorRegistry.filter((connector) => connector.enabled);
  console.log(`[sync] ${startedAt}: ${connectorRegistry.length} connector(s) registered, ${enabled.length} enabled`);

  if (enabled.length === 0) {
    console.log(
      '[sync] no connectors registered — automatic episode synchronization is NOT active ' +
        'until a real authorized source connector is implemented and enabled (see api/src/sync/connector.ts)',
    );
    return;
  }

  const repos = createRepositories(createD1Db(env.DB));
  const allowedHosts = parseAllowedHosts(env.EMBED_ALLOWED_HOSTS);
  const ctx: SyncContext = { log: console.log, repos, allowedHosts };
  let imported = 0;
  let skipped = 0;
  let rejected = 0;

  for (const connector of enabled) {
    try {
      console.log(`[sync] running connector "${connector.id}" (${connector.displayName})`);
      const library = await repos.listAnime({ q: '', page: 1, perPage: 500 });
      for (const anime of library.items) {
        const candidates = await connector.fetchEpisodeSources(ctx, anime.anilistId);
        for (const candidate of candidates) {
          const outcome = await applyCandidate(ctx, candidate);
          if (outcome === 'imported') imported += 1;
          else if (outcome === 'skipped') skipped += 1;
          else rejected += 1;
        }
      }
    } catch (error) {
      console.error(`[sync] connector "${connector.id}" failed`, error);
    }
  }

  console.log(
    `[sync] end ${new Date().toISOString()}: imported=${imported} skipped=${skipped} rejected=${rejected}`,
  );
}
