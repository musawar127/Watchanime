import { describe, expect, it, vi } from 'vitest';
import { AnimeChanService } from '../src/services/animechan';
import { MemoryTtlCache } from '../src/services/cache';

describe('AnimeChan quote provider', () => {
  it('maps a quote and caches it to respect the free upstream request limit', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      status: 'success',
      data: {
        content: 'A sample quote.',
        anime: { id: 10, name: 'Example Anime', altName: 'Example' },
        character: { id: 20, name: 'Sample Character' },
      },
    }), { status: 200, headers: { 'content-type': 'application/json' } }));
    const service = new AnimeChanService(new MemoryTtlCache(), fetchMock as unknown as typeof fetch);

    const first = await service.random('Example Anime');
    const second = await service.random('Example Anime');

    expect(first).toEqual(second);
    expect(first?.anime.name).toBe('Example Anime');
    expect(first?.character.name).toBe('Sample Character');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain('anime=Example+Anime');
  });

  it('returns null for malformed provider payloads', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      status: 'success', data: { content: 'incomplete' },
    }), { status: 200 }));
    const service = new AnimeChanService(new MemoryTtlCache(), fetchMock as unknown as typeof fetch);
    await expect(service.random()).resolves.toBeNull();
  });

  it('does not cache failed upstream responses', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('unavailable', { status: 503 }));
    const service = new AnimeChanService(new MemoryTtlCache(), fetchMock as unknown as typeof fetch);
    await expect(service.random()).rejects.toThrow('HTTP 503');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
