import { describe, expect, it, vi } from 'vitest';
import { mapKitsuAnime, KitsuAnimeService } from '../src/services/kitsu';
import { ResilientAnimeService } from '../src/services/resilient-anime';
import { MemoryTtlCache } from '../src/services/cache';

const kitsuItem = {
  id: '123',
  attributes: {
    canonicalTitle: 'Example Anime',
    titles: { en: 'Example Anime', en_jp: 'Example', ja_jp: '例' },
    synopsis: 'A sample story.',
    posterImage: { large: 'https://example.com/poster.jpg' },
    coverImage: { large: 'https://example.com/banner.jpg' },
    startDate: '2024-04-01',
    status: 'current',
    episodeCount: 12,
    averageRating: '84.5',
    userCount: 1000,
    subtype: 'TV',
  },
};

describe('Kitsu fallback mapping', () => {
  it('maps Kitsu JSON:API records to the app anime shape with a negative provider ID', () => {
    const mapped = mapKitsuAnime(kitsuItem);
    expect(mapped.anilistId).toBe(-123);
    expect(mapped.title).toBe('Example Anime');
    expect(mapped.slug).toBe('example-anime');
    expect(mapped.poster).toBe('https://example.com/poster.jpg');
    expect(mapped.releaseYear).toBe(2024);
    expect(mapped.status).toBe('RELEASING');
    expect(mapped.averageScore).toBe(84.5);
    expect(mapped.episodesPlanned).toBe(12);
  });

  it('uses Kitsu when AniList trending fails', async () => {
    const primary = {
      trending: vi.fn().mockRejectedValue(new Error('AniList 403')),
      popular: vi.fn(), search: vi.fn(), byGenre: vi.fn(), byId: vi.fn(), bestTitleMatch: vi.fn(),
    };
    const fetchImpl = vi.fn().mockResolvedValue(new Response(JSON.stringify({ data: [kitsuItem] }), {
      status: 200, headers: { 'content-type': 'application/vnd.api+json' },
    })) as unknown as typeof fetch;
    const fallback = new KitsuAnimeService(new MemoryTtlCache(), fetchImpl);
    const service = new ResilientAnimeService(primary as never, fallback);
    const results = await service.trending(5);
    expect(results).toHaveLength(1);
    expect(results[0].title).toBe('Example Anime');
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });
});
