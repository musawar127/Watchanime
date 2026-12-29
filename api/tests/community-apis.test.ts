import { describe, expect, it, vi } from 'vitest';
import { MemoryTtlCache } from '../src/services/cache';
import { randomAnimeQuote, randomCommunityImage, searchShikimori } from '../src/services/community-apis';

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
});
