/**
 * AnimeChan quote integration.
 * Supplemental entertainment data only: it never creates anime or episode records.
 * Free upstream tier is limited to 10 requests/hour, so responses are cached.
 */
import type { TtlCache } from './cache';

export interface AnimeQuote {
  content: string;
  anime: { id: number; name: string; altName: string | null };
  character: { id: number; name: string };
}

interface AnimeChanResponse {
  status?: string;
  data?: {
    content?: string;
    anime?: { id?: number; name?: string; altName?: string | null };
    character?: { id?: number; name?: string };
  };
}

export class AnimeChanService {
  constructor(
    private readonly cache: TtlCache,
    private readonly fetchImpl: typeof globalThis.fetch = (...args: Parameters<typeof fetch>) => fetch(...args),
  ) {}

  async random(anime?: string): Promise<AnimeQuote | null> {
    const term = (anime ?? '').trim().slice(0, 80);
    const key = 'random:' + term.toLowerCase();
    const cached = await this.cache.get<AnimeQuote>(key);
    if (cached) return cached;

    const url = new URL('https://api.animechan.io/v1/quotes/random');
    if (term) url.searchParams.set('anime', term);

    const response = await this.fetchImpl(url.toString(), {
      signal: AbortSignal.timeout(8_000),
      headers: { accept: 'application/json', 'user-agent': 'Watchanime/1.0 (anime quote widget)' },
    });
    if (!response.ok) throw new Error('AnimeChan returned HTTP ' + response.status);

    const payload = await response.json() as AnimeChanResponse;
    const item = payload.data;
    if (payload.status !== 'success' || !item?.content || !item.anime?.name || !item.character?.name) {
      return null;
    }

    const quote: AnimeQuote = {
      content: item.content.slice(0, 1200),
      anime: {
        id: Number(item.anime.id) || 0,
        name: item.anime.name.slice(0, 160),
        altName: item.anime.altName?.slice(0, 160) ?? null,
      },
      character: {
        id: Number(item.character.id) || 0,
        name: item.character.name.slice(0, 120),
      },
    };
    // Upstream free plan allows only 10 requests/hour; cache for 15 minutes.
    await this.cache.set(key, quote, 900);
    return quote;
  }
}
