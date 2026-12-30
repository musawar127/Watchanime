import { describe, expect, it, vi } from 'vitest';
import { MemoryTtlCache } from '../src/services/cache';
import { identifyAnimeFromImageUrl, latestAnimeNews, listAnimeFactTitles, listAnimeFacts, listGhibliFilms, searchDanbooruSafe, randomAnimeQuote, randomCommunityImage, searchMangaDex, searchShikimori } from '../src/services/community-apis';

describe('community API adapters', () => {
  it('maps Shikimori titles without importing or guessing canonical IDs', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      data: { animes: [{
        id: 5114, name: 'Fullmetal Alchemist: Brotherhood', russian: 'Стальной алхимик',
        url: '/animes/5114-fullmetal-alchemist-brotherhood', score: 9.1,
        poster: { originalUrl: 'https://shikimori.io/system/animes/original/1.jpg' },
      }] },
    }), { status: 200, headers: { 'content-type': 'application/json' } })) as unknown as typeof fetch;
    const results = await searchShikimori('Fullmetal Alchemist', new MemoryTtlCache(), fetchImpl);
    expect(results).toHaveLength(1);
    expect(results[0]).toMatchObject({
      id: '5114',
      name: 'Fullmetal Alchemist: Brotherhood',
      score: 9.1,
      provider: 'Shikimori',
      url: 'https://shikimori.io/animes/5114-fullmetal-alchemist-brotherhood',
    });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('caches Animechan quotes to respect the free-tier hourly limit', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      data: { content: 'A quote', character: { name: 'Character' }, anime: { name: 'Series' } },
    }), { status: 200, headers: { 'content-type': 'application/json' } })) as unknown as typeof fetch;
    const cache = new MemoryTtlCache();
    const first = await randomAnimeQuote(cache, fetchImpl);
    const second = await randomAnimeQuote(cache, fetchImpl);
    expect(first).toEqual(second);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('rejects unknown image providers and non-HTTPS image URLs', async () => {
    await expect(randomCommunityImage('unknown', new MemoryTtlCache(), vi.fn() as unknown as typeof fetch))
      .rejects.toThrow('Unsupported image provider');
    const fetchImpl = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      results: [{ url: 'http://not-secure.example/image.jpg' }],
    }), { status: 200 })) as unknown as typeof fetch;
    await expect(randomCommunityImage('nekosbest', new MemoryTtlCache(), fetchImpl))
      .rejects.toThrow('no safe HTTPS image URL');
  });
  it('searches MangaDex without mixing manga into anime records', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      data: [{
        id: 'manga-id',
        attributes: { title: { en: 'Example Manga' }, description: { en: 'A manga entry' } },
        relationships: [{ type: 'cover_art', attributes: { fileName: 'cover.jpg' } }],
      }],
    }), { status: 200 })) as unknown as typeof fetch;
    const results = await searchMangaDex('Example Manga', new MemoryTtlCache(), fetchImpl);
    expect(results).toEqual([{
      id: 'manga-id',
      title: 'Example Manga',
      description: 'A manga entry',
      cover: 'https://uploads.mangadex.org/covers/manga-id/cover.jpg.256.jpg',
      url: 'https://mangadex.org/title/manga-id',
      provider: 'MangaDex',
    }]);
  });

  it('normalizes Trace Moe AniList object results and rejects private image URLs', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      result: [{
        anilist: { id: 123, title: { english: 'Example Anime' }, synonyms: ['Example'] },
        filename: 'episode.mp4', episode: 2, similarity: 0.98,
        video: 'https://api.trace.moe/video/temporary', image: 'https://api.trace.moe/image/temporary',
      }],
    }), { status: 200 })) as unknown as typeof fetch;
    const results = await identifyAnimeFromImageUrl('https://images.example/screenshot.jpg', fetchImpl) as Array<Record<string, unknown>>;
    expect(results[0]).toMatchObject({
      anilistId: 123,
      title: 'Example Anime',
      episode: 2,
      similarity: 0.98,
      provider: 'Trace Moe',
    });
    await expect(identifyAnimeFromImageUrl('https://127.0.0.1/private.jpg', fetchImpl))
      .rejects.toThrow('Only public HTTPS image URLs on standard ports are accepted');
    await expect(identifyAnimeFromImageUrl('https://[::1]/private.jpg', fetchImpl))
      .rejects.toThrow('Only public HTTPS image URLs on standard ports are accepted');
    await expect(identifyAnimeFromImageUrl('https://192.168.1.20/private.jpg', fetchImpl))
      .rejects.toThrow('Only public HTTPS image URLs on standard ports are accepted');
    await expect(identifyAnimeFromImageUrl('https://images.example:8443/private.jpg', fetchImpl))
      .rejects.toThrow('Only public HTTPS image URLs on standard ports are accepted');
    await expect(identifyAnimeFromImageUrl('https://localhost/private.jpg', fetchImpl))
      .rejects.toThrow('Only public HTTPS image URLs on standard ports are accepted');
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });


  it('validates, deduplicates and caches AnimeFacts titles and facts', async () => {
    const fetchImpl = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({
        success: true,
        data: [
          { anime_name: 'bleach', anime_img: 'https://images.example/bleach.jpg' },
          { anime_name: 'bleach', anime_img: 'https://images.example/duplicate.jpg' },
          { anime_name: '../invalid', anime_img: 'https://images.example/bad.jpg' },
        ],
      }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        success: true,
        data: [
          { fact_id: 1, fact: 'Fact one' },
          { fact_id: 1, fact: 'Duplicate fact' },
          { fact_id: 2, fact: 'Fact two' },
        ],
      }), { status: 200 })) as unknown as typeof fetch;
    const cache = new MemoryTtlCache();
    const titles = await listAnimeFactTitles(cache, fetchImpl);
    const facts = await listAnimeFacts('bleach', cache, fetchImpl);
    expect(titles).toEqual([{
      name: 'bleach',
      image: 'https://images.example/bleach.jpg',
      provider: 'AnimeFacts',
    }]);
    expect(facts).toEqual([{ id: 1, fact: 'Fact one' }, { id: 2, fact: 'Fact two' }]);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    await expect(listAnimeFacts('../bleach', cache, fetchImpl)).rejects.toThrow('Invalid AnimeFacts anime name');
  });



  it('only returns unique General-rated Danbooru posts with HTTPS images', async () => {
    const mockedFetch = vi.fn().mockResolvedValue(new Response(JSON.stringify([
      { id: 11, rating: 'g', large_file_url: 'https://cdn.example/11.jpg', tag_string: 'anime girl blue_hair', score: 7 },
      { id: 11, rating: 'g', file_url: 'https://cdn.example/duplicate.jpg' },
      { id: 12, rating: 's', file_url: 'https://cdn.example/sensitive.jpg' },
      { id: 13, rating: 'g', file_url: 'http://cdn.example/insecure.jpg' },
    ]), { status: 200 }));
    const fetchImpl = mockedFetch as unknown as typeof fetch;
    const results = await searchDanbooruSafe('blue hair', new MemoryTtlCache(), fetchImpl);
    expect(results).toEqual([{
      id: 11,
      imageUrl: 'https://cdn.example/11.jpg',
      postUrl: 'https://danbooru.donmai.us/posts/11',
      tags: ['anime', 'girl', 'blue_hair'],
      score: 7,
      provider: 'Danbooru',
    }]);
    const requestedUrl = new URL(String(mockedFetch.mock.calls[0][0]));
    expect(requestedUrl.searchParams.get('tags')).toBe('rating:g blue hair');
  });


  it('maps Studio Ghibli films and caches the catalogue', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response(JSON.stringify([
      {
        id: 'film-1', title: 'Spirited Away', original_title: '千と千尋の神隠し',
        description: 'A young girl enters a world of spirits.', release_date: '2001',
        image: 'https://images.example/spirited-away.jpg',
      },
      { id: 'film-1', title: 'Duplicate title' },
      { id: 'film-2', title: 'Unsafe image', image: 'http://images.example/nope.jpg' },
    ]), { status: 200 }));
    const cache = new MemoryTtlCache();
    const first = await listGhibliFilms(cache, fetchImpl);
    const second = await listGhibliFilms(cache, fetchImpl);
    expect(first).toHaveLength(2);
    expect(first[0]).toMatchObject({
      id: 'film-1',
      title: 'Spirited Away',
      originalTitle: '千と千尋の神隠し',
      image: 'https://images.example/spirited-away.jpg',
      provider: 'Studio Ghibli API',
    });
    expect(first[1]?.image).toBeNull();
    expect(second).toEqual(first);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(fetchImpl.mock.calls[0]?.[1]?.signal).toBeDefined();
  });

  it('parses Anime News Network RSS titles and only allows ANN article links', async () => {
    const rss = `<?xml version="1.0"?><rss><channel>
      <item><title><![CDATA[New anime announcement &amp; update]]></title>
      <link>https://www.animenewsnetwork.com/news/2026-12-30/example</link>
      <pubDate>Wed, 30 Dec 2026 10:00:00 GMT</pubDate></item>
      <item><title>Bad external item</title><link>https://evil.example/story</link></item>
    </channel></rss>`;
    const fetchImpl = vi.fn().mockResolvedValue(new Response(rss, { status: 200 }));
    const results = await latestAnimeNews(new MemoryTtlCache(), fetchImpl as unknown as typeof fetch);
    expect(results).toHaveLength(1);
    expect(results[0]).toMatchObject({
      title: 'New anime announcement & update',
      url: 'https://www.animenewsnetwork.com/news/2026-12-30/example',
      provider: 'Anime News Network',
    });
  });

  it('normalizes all supported SFW image providers and caches responses', async () => {
    const fixtures: Record<string, unknown> = {
      nekosbest: { results: [{ url: 'https://cdn.example/nekos.jpg' }] },
      waifuim: { images: [{ url: 'https://cdn.example/waifuim.jpg' }] },
      waifupics: { url: 'https://cdn.example/waifupics.jpg' },
      catboy: { url: 'https://cdn.example/catboy.jpg' },
    };
    for (const [provider, payload] of Object.entries(fixtures)) {
      const fetchImpl = vi.fn().mockResolvedValue(new Response(JSON.stringify(payload), { status: 200 }));
      const cache = new MemoryTtlCache();
      const first = await randomCommunityImage(provider, cache, fetchImpl as unknown as typeof fetch);
      const second = await randomCommunityImage(provider, cache, fetchImpl as unknown as typeof fetch);
      expect(first.url).toBe((payload as { results?: Array<{url:string}>; images?: Array<{url:string}>; url?: string }).results?.[0]?.url ??
        (payload as { images?: Array<{url:string}> }).images?.[0]?.url ??
        (payload as { url?: string }).url);
      expect(second).toEqual(first);
      expect(fetchImpl).toHaveBeenCalledTimes(1);
    }
  });

});
