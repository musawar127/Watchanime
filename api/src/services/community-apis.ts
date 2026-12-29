import type { TtlCache } from './cache';

const SHIKIMORI_ENDPOINT = 'https://shikimori.io/api/v3/titles/graphql';
const APP_AGENT = 'Watchanime/1.0 (https://watchanime-2jk.pages.dev)';

async function cached<T>(cache: TtlCache, key: string, ttl: number, load: () => Promise<T>): Promise<T> {
  const hit = await cache.get<T>(key);
  if (hit !== undefined) return hit;
  const value = await load();
  await cache.set(key, value, ttl);
  return value;
}

async function getJson(url: string, fetchImpl: typeof fetch): Promise<unknown> {
  const response = await fetchImpl(url, { headers: { accept: 'application/json', 'user-agent': APP_AGENT } });
  if (!response.ok) throw new Error('Community API returned HTTP ' + response.status);
  return response.json();
}

export interface ShikimoriTitle {
  id: string;
  name: string;
  russian: string | null;
  url: string;
  score: number | null;
  poster: string | null;
  provider: 'Shikimori';
}

export async function searchShikimori(
  query: string,
  cache: TtlCache,
  fetchImpl: typeof fetch = fetch,
): Promise<ShikimoriTitle[]> {
  const term = query.trim().slice(0, 80);
  if (term.length < 2) return [];
  return cached(cache, 'shikimori:search:' + term.toLowerCase(), 900, async () => {
    const gql = '{ animes(search: ' + JSON.stringify(term) +
      ', limit: 10) { id name russian url score poster { originalUrl } } }';
    const response = await fetchImpl(SHIKIMORI_ENDPOINT, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json', 'user-agent': APP_AGENT },
      body: JSON.stringify({ query: gql }),
    });
    if (!response.ok) throw new Error('Shikimori returned HTTP ' + response.status);
    const payload = await response.json() as {
      errors?: unknown[];
      data?: { animes?: Array<{ id?: string | number; name?: string; russian?: string | null; url?: string; score?: number | null; poster?: { originalUrl?: string | null } | null }> };
    };
    if (payload.errors?.length) throw new Error('Shikimori GraphQL query failed');
    return (payload.data?.animes ?? []).flatMap((item) => {
      if (!item.id || !item.name || !item.url) return [];
      return [{
        id: String(item.id),
        name: item.name,
        russian: item.russian ?? null,
        url: item.url.startsWith('https://') ? item.url : 'https://shikimori.io' + item.url,
        score: typeof item.score === 'number' ? item.score : null,
        poster: item.poster?.originalUrl?.startsWith('https://') ? item.poster.originalUrl : null,
        provider: 'Shikimori' as const,
      }];
    });
  });
}

export interface AnimeQuote {
  quote: string;
  character: string;
  anime: string;
  provider: 'Animechan';
}

export async function randomAnimeQuote(
  cache: TtlCache,
  fetchImpl: typeof fetch = fetch,
): Promise<AnimeQuote> {
  // Free Animechan tier allows only 10 calls/hour/IP; cache for 60 minutes.
  return cached(cache, 'animechan:random', 3600, async () => {
    const payload = await getJson('https://api.animechan.io/v1/quotes/random', fetchImpl) as {
      data?: { content?: string; character?: { name?: string }; anime?: { name?: string } };
    };
    const data = payload.data;
    if (!data?.content || !data.character?.name || !data.anime?.name) throw new Error('Animechan returned an invalid quote');
    return { quote: data.content.slice(0, 1200), character: data.character.name, anime: data.anime.name, provider: 'Animechan' };
  });
}

export interface CommunityImage {
  url: string;
  provider: string;
  attribution?: string;
}

export async function randomCommunityImage(
  provider: string,
  cache: TtlCache,
  fetchImpl: typeof fetch = fetch,
): Promise<CommunityImage> {
  const selected = provider.toLowerCase();
  if (!['nekosbest', 'waifuim', 'waifupics', 'catboy'].includes(selected)) {
    throw new Error('Unsupported image provider');
  }
  return cached(cache, 'anime-image:' + selected, 300, async () => {
    let payload: unknown;
    if (selected === 'nekosbest') {
      payload = await getJson('https://nekos.best/api/v2/waifu', fetchImpl);
    } else if (selected === 'waifuim') {
      payload = await getJson('https://api.waifu.im/images?is_nsfw=false', fetchImpl);
    } else if (selected === 'waifupics') {
      payload = await getJson('https://api.waifu.pics/sfw/waifu', fetchImpl);
    } else {
      payload = await getJson('https://api.catboys.com/img', fetchImpl);
    }

    const body = payload as {
      results?: Array<{ url?: string }>;
      items?: Array<{ url?: string }>;
      images?: Array<{ url?: string }>;
      url?: string;
    };
    const candidate = body.results?.[0]?.url ?? body.items?.[0]?.url ?? body.images?.[0]?.url ?? body.url;
    if (!candidate || !candidate.startsWith('https://')) throw new Error(selected + ' returned no safe HTTPS image URL');
    return { url: candidate, provider: selected };
  });
}
