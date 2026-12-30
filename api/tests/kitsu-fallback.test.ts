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

  it('maps episode metadata from the Kitsu episodes endpoint without any video URL', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      data: [{
        id: 'episode-77',
        attributes: {
          canonicalTitle: 'A New Beginning',
          titles: { en_us: 'A New Beginning' },
          seasonNumber: 1,
          number: 7,
          relativeNumber: 7,
          airdate: '2026-04-01',
          length: 24,
          thumbnail: { original: 'https://media.example/episode-77.jpg' },
        },
      }],
      links: {},
    }), {
      status: 200,
      headers: { 'content-type': 'application/vnd.api+json' },
    }));
    const fetchImpl = fetchMock as unknown as typeof fetch;
    const service = new KitsuAnimeService(new MemoryTtlCache(), fetchImpl);
    const episodes = await service.episodes(123);

    expect(episodes).toEqual([{
      externalId: 'episode-77',
      episodeNumber: 7,
      seasonNumber: 1,
      title: 'A New Beginning',
      airDate: '2026-04-01',
      length: 24,
      thumbnail: 'https://media.example/episode-77.jpg',
    }]);
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain('/anime/123/episodes?page[limit]=20');
    expect(JSON.stringify(episodes)).not.toContain('video');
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
  it('treats a missing Kitsu episode endpoint as an empty catalogue and falls back to episodeCount', async () => {
    const primary = {
      trending: vi.fn(), popular: vi.fn(), search: vi.fn(), byGenre: vi.fn(),
      byId: vi.fn(), bestTitleMatch: vi.fn(),
    };
    const fetchImpl = vi.fn()
      .mockResolvedValueOnce(new Response('', { status: 404 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: [kitsuItem] }), {
        status: 200, headers: { 'content-type': 'application/vnd.api+json' },
      })) as unknown as typeof fetch;
    const fallback = new KitsuAnimeService(new MemoryTtlCache(), fetchImpl);
    const service = new ResilientAnimeService(primary as never, fallback);
    const episodes = await service.episodeCatalog({
      ...mapKitsuAnime({ ...kitsuItem, id: '123' }),
      anilistId: -123,
    });

    expect(episodes).toHaveLength(12);
    expect(episodes[0]).toMatchObject({ episodeNumber: 1, title: 'Episode 1' });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it('creates numbered placeholders from Kitsu episodeCount when episode resources are missing', async () => {
    const primary = {
      trending: vi.fn(), popular: vi.fn(), search: vi.fn(), byGenre: vi.fn(),
      byId: vi.fn(), bestTitleMatch: vi.fn(),
    };
    const fetchImpl = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: [] }), {
        status: 200, headers: { 'content-type': 'application/vnd.api+json' },
      }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: [kitsuItem] }), {
        status: 200, headers: { 'content-type': 'application/vnd.api+json' },
      })) as unknown as typeof fetch;
    const fallback = new KitsuAnimeService(new MemoryTtlCache(), fetchImpl);
    const service = new ResilientAnimeService(primary as never, fallback);
    const episodes = await service.episodeCatalog({
      ...mapKitsuAnime({ ...kitsuItem, id: '123' }),
      anilistId: -123,
    });

    expect(episodes).toHaveLength(12);
    expect(episodes[0]).toMatchObject({
      episodeNumber: 1,
      seasonNumber: 1,
      title: 'Episode 1',
      airDate: null,
    });
    expect(episodes[11]?.episodeNumber).toBe(12);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

});
