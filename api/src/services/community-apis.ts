import type { TtlCache } from './cache';

const SHIKIMORI_ENDPOINT = 'https://shikimori.io/api/v3/titles/graphql';
const APP_AGENT = 'Watchanime/1.0 (https://watchanime-2jk.pages.dev)';
const UPSTREAM_TIMEOUT_MS = 8_000;

async function cached<T>(cache: TtlCache, key: string, ttl: number, load: () => Promise<T>): Promise<T> {
  const hit = await cache.get<T>(key);
  if (hit !== undefined) return hit;
  const value = await load();
  await cache.set(key, value, ttl);
  return value;
}

async function getJson(url: string, fetchImpl: typeof fetch): Promise<unknown> {
  const response = await fetchImpl(url, {
    headers: { accept: 'application/json', 'user-agent': APP_AGENT },
    signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
  });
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
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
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

export interface MangaDexResult {
  id: string;
  title: string;
  description: string;
  cover: string | null;
  url: string;
  provider: 'MangaDex';
}

export async function searchMangaDex(
  query: string,
  cache: TtlCache,
  fetchImpl: typeof fetch = fetch,
): Promise<MangaDexResult[]> {
  const term = query.trim().slice(0, 80);
  if (term.length < 2) return [];
  return cached(cache, 'mangadex:search:' + term.toLowerCase(), 900, async () => {
    const url = 'https://api.mangadex.org/manga?title=' + encodeURIComponent(term) +
      '&limit=10&includes[]=cover_art&order[relevance]=desc';
    const payload = await getJson(url, fetchImpl) as {
      data?: Array<{
        id?: string;
        attributes?: { title?: Record<string, string>; description?: Record<string, string> };
        relationships?: Array<{ type?: string; attributes?: { fileName?: string } }>;
      }>;
    };
    const seen = new Set<string>();
    return (payload.data ?? []).flatMap((item) => {
      if (!item.id || seen.has(item.id)) return [];
      seen.add(item.id);
      const titleMap = item.attributes?.title ?? {};
      const title = titleMap.en || titleMap['ja-ro'] || Object.values(titleMap)[0] || 'Untitled manga';
      const coverFile = item.relationships?.find((rel) => rel.type === 'cover_art')?.attributes?.fileName;
      return [{
        id: item.id,
        title,
        description: (item.attributes?.description?.en ?? '').slice(0, 1200),
        cover: coverFile ? 'https://uploads.mangadex.org/covers/' + item.id + '/' + encodeURIComponent(coverFile) + '.256.jpg' : null,
        url: 'https://mangadex.org/title/' + item.id,
        provider: 'MangaDex' as const,
      }];
    });
  });
}

export interface GhibliFilm {
  id: string;
  title: string;
  originalTitle: string;
  description: string;
  releaseDate: string | null;
  image: string | null;
  provider: 'Studio Ghibli API';
}

export async function listGhibliFilms(
  cache: TtlCache,
  fetchImpl: typeof fetch = fetch,
): Promise<GhibliFilm[]> {
  return cached(cache, 'ghibli:films', 21600, async () => {
    const payload = await getJson('https://ghibliapi.vercel.app/films', fetchImpl) as Array<{
      id?: string; title?: string; original_title?: string; description?: string;
      release_date?: string; image?: string;
    }>;
    const seen = new Set<string>();
    return (Array.isArray(payload) ? payload : []).flatMap((film) => {
      if (!film.id || !film.title || seen.has(film.id)) return [];
      seen.add(film.id);
      return [{
        id: film.id,
        title: film.title,
        originalTitle: film.original_title ?? '',
        description: (film.description ?? '').slice(0, 1800),
        releaseDate: film.release_date ?? null,
        image: film.image?.startsWith('https://') ? film.image : null,
        provider: 'Studio Ghibli API' as const,
      }];
    });
  });
}

export async function identifyAnimeFromImageUrl(
  imageUrl: string,
  fetchImpl: typeof fetch = fetch,
): Promise<unknown> {
  let parsed: URL;
  try { parsed = new URL(imageUrl); } catch { throw new Error('A valid public image URL is required'); }
  const hostname = parsed.hostname.toLowerCase();
  // Trace Moe fetches this URL on our behalf. Accept DNS hostnames only: rejecting
  // IP literals avoids IPv4/IPv6 private, loopback, link-local and mapped-address tricks.
  const isIpLiteral = hostname.includes(':') || /^\d+(?:\.\d+){0,3}$/.test(hostname);
  const isLocalName = hostname === 'localhost' || hostname.endsWith('.localhost') ||
    hostname.endsWith('.local') || hostname.endsWith('.internal');
  if (imageUrl.length > 2048 || parsed.protocol !== 'https:' || parsed.username || parsed.password ||
      parsed.port !== '' || !hostname.includes('.') || isIpLiteral || isLocalName) {
    throw new Error('Only public HTTPS image URLs on standard ports are accepted');
  }
  const endpoint = 'https://api.trace.moe/search?anilistInfo&url=' + encodeURIComponent(parsed.toString());
  const payload = await getJson(endpoint, fetchImpl) as { result?: Array<{
    anilist?: number | { id?: number; idMal?: number; title?: { native?: string | null; romaji?: string | null; english?: string | null }; synonyms?: string[]; isAdult?: boolean }; filename?: string; episode?: number | string; similarity?: number;
    from?: number; to?: number; video?: string; image?: string;
  }> };
  return (payload.result ?? []).slice(0, 5).map((item) => ({
    anilistId: typeof item.anilist === 'number' ? item.anilist : item.anilist?.id ?? null,
    title: typeof item.anilist === 'object' ? (item.anilist.title?.english || item.anilist.title?.romaji || item.anilist.title?.native || null) : null,
    synonyms: typeof item.anilist === 'object' ? (item.anilist.synonyms ?? []).slice(0, 10) : [],
    isAdult: typeof item.anilist === 'object' ? Boolean(item.anilist.isAdult) : false,
    filename: item.filename ?? null,
    episode: item.episode ?? null,
    similarity: item.similarity ?? null,
    from: item.from ?? null,
    to: item.to ?? null,
    previewVideo: item.video?.startsWith('https://') ? item.video : null,
    previewImage: item.image?.startsWith('https://') ? item.image : null,
    provider: 'Trace Moe',
  }));
}

export interface AnimeNewsItem {
  title: string;
  url: string;
  publishedAt: string | null;
  provider: 'Anime News Network';
}

function decodeXml(value: string): string {
  return value.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/<[^>]*>/g, '').trim();
}

export async function latestAnimeNews(
  cache: TtlCache,
  fetchImpl: typeof fetch = fetch,
): Promise<AnimeNewsItem[]> {
  return cached(cache, 'ann:news', 900, async () => {
    const response = await fetchImpl('https://www.animenewsnetwork.com/news/rss.xml?ann-edition=us', {
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
      headers: { accept: 'application/rss+xml, application/xml, text/xml', 'user-agent': APP_AGENT },
    });
    if (!response.ok) throw new Error('Anime News Network RSS returned HTTP ' + response.status);
    const xml = await response.text();
    return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/gi)].slice(0, 20).flatMap((match) => {
      const item = match[1] ?? '';
      const field = (name: string) => item.match(new RegExp('<' + name + '>([\\s\\S]*?)</' + name + '>', 'i'))?.[1] ?? '';
      const title = decodeXml(field('title'));
      const url = decodeXml(field('link'));
      const date = decodeXml(field('pubDate'));
      if (!title || !/^https:\/\/www\.animenewsnetwork\.com\//i.test(url)) return [];
      return [{ title: title.slice(0, 240), url, publishedAt: date || null, provider: 'Anime News Network' as const }];
    });
  });
}


export interface AnimeFactTitle {
  name: string;
  image: string | null;
  provider: 'AnimeFacts';
}

export interface AnimeFact {
  id: number;
  fact: string;
}

const ANIME_FACTS_API = 'https://anime-facts-rest-api.herokuapp.com/api/v1';

export async function listAnimeFactTitles(
  cache: TtlCache,
  fetchImpl: typeof fetch = fetch,
): Promise<AnimeFactTitle[]> {
  return cached(cache, 'animefacts:titles', 21600, async () => {
    const payload = await getJson(ANIME_FACTS_API, fetchImpl) as {
      success?: boolean;
      data?: Array<{ anime_name?: string; anime_img?: string }>;
    };
    if (payload.success !== true || !Array.isArray(payload.data)) {
      throw new Error('AnimeFacts returned an invalid anime list');
    }
    const seen = new Set<string>();
    return payload.data.flatMap((item) => {
      const name = item.anime_name?.trim().toLowerCase();
      if (!name || !/^[a-z0-9_-]{1,100}$/.test(name) || seen.has(name)) return [];
      seen.add(name);
      return [{
        name,
        image: item.anime_img?.startsWith('https://') ? item.anime_img : null,
        provider: 'AnimeFacts' as const,
      }];
    });
  });
}

export async function listAnimeFacts(
  animeName: string,
  cache: TtlCache,
  fetchImpl: typeof fetch = fetch,
): Promise<AnimeFact[]> {
  const name = animeName.trim().toLowerCase();
  if (!/^[a-z0-9_-]{1,100}$/.test(name)) throw new Error('Invalid AnimeFacts anime name');
  return cached(cache, 'animefacts:facts:' + name, 3600, async () => {
    const payload = await getJson(ANIME_FACTS_API + '/' + encodeURIComponent(name), fetchImpl) as {
      success?: boolean;
      data?: Array<{ fact_id?: number; fact?: string }>;
    };
    if (payload.success !== true || !Array.isArray(payload.data)) {
      throw new Error('AnimeFacts returned an invalid facts list');
    }
    const seen = new Set<number>();
    return payload.data.flatMap((item) => {
      const id = Number(item.fact_id);
      const fact = item.fact?.trim();
      if (!Number.isInteger(id) || id < 1 || !fact || seen.has(id)) return [];
      seen.add(id);
      return [{ id, fact: fact.slice(0, 1200) }];
    });
  });
}


export interface DanbooruSafePost {
  id: number;
  imageUrl: string;
  postUrl: string;
  tags: string[];
  score: number;
  provider: 'Danbooru';
}

export async function searchDanbooruSafe(
  query: string,
  cache: TtlCache,
  fetchImpl: typeof fetch = fetch,
): Promise<DanbooruSafePost[]> {
  const term = query.trim().toLowerCase().replace(/[^a-z0-9_ -]/g, '').slice(0, 60);
  if (!term) return [];
  return cached(cache, 'danbooru:safe:' + term, 900, async () => {
    const url = new URL('https://danbooru.donmai.us/posts.json');
    // Force General-only results; caller cannot override the rating filter.
    url.searchParams.set('tags', 'rating:g ' + term);
    url.searchParams.set('limit', '12');
    const payload = await getJson(url.toString(), fetchImpl) as Array<{
      id?: number;
      rating?: string;
      file_url?: string | null;
      large_file_url?: string | null;
      source?: string;
      tag_string?: string;
      score?: number;
    }>;
    if (!Array.isArray(payload)) throw new Error('Danbooru returned an invalid posts list');
    const seen = new Set<number>();
    return payload.flatMap((post) => {
      const id = Number(post.id);
      const imageUrl = post.large_file_url || post.file_url || '';
      // Strict allow-list: only General-rated posts with HTTPS media URLs.
      if (!Number.isInteger(id) || id < 1 || seen.has(id) || post.rating !== 'g' ||
          !imageUrl.startsWith('https://')) return [];
      seen.add(id);
      return [{
        id,
        imageUrl,
        postUrl: 'https://danbooru.donmai.us/posts/' + id,
        tags: (post.tag_string ?? '').split(/\s+/).filter(Boolean).slice(0, 40),
        score: Number.isFinite(post.score) ? Number(post.score) : 0,
        provider: 'Danbooru' as const,
      }];
    });
  });
}
