/**
 * TTL cache port. Production uses the Workers Cache API (caches.default) when
 * available, tests and local Node use an in-memory implementation.
 */

export interface TtlCache {
  get<T>(key: string): Promise<T | undefined>;
  set<T>(key: string, value: T, ttlSeconds: number): Promise<void>;
}

export class MemoryTtlCache implements TtlCache {
  private entries = new Map<string, { value: unknown; expiresAt: number }>();

  constructor(private readonly maxEntries = 500) {}

  async get<T>(key: string): Promise<T | undefined> {
    const entry = this.entries.get(key);
    if (!entry) return undefined;
    if (entry.expiresAt < Date.now()) {
      this.entries.delete(key);
      return undefined;
    }
    return entry.value as T;
  }

  async set<T>(key: string, value: T, ttlSeconds: number): Promise<void> {
    if (this.entries.size >= this.maxEntries) {
      const now = Date.now();
      for (const [k, v] of this.entries) {
        if (v.expiresAt < now) this.entries.delete(k);
      }
      if (this.entries.size >= this.maxEntries) {
        const oldest = this.entries.keys().next().value;
        if (oldest !== undefined) this.entries.delete(oldest);
      }
    }
    this.entries.set(key, { value, expiresAt: Date.now() + ttlSeconds * 1000 });
  }
}

class WorkersCache implements TtlCache {
  constructor(
    private readonly cache: Cache,
    private readonly namespace: string,
  ) {}

  private url(key: string): string {
    return `https://watchanime-cache.internal/${this.namespace}/${encodeURIComponent(key)}`;
  }

  async get<T>(key: string): Promise<T | undefined> {
    try {
      const hit = await this.cache.match(new Request(this.url(key)));
      if (!hit) return undefined;
      return (await hit.json()) as T;
    } catch {
      return undefined;
    }
  }

  async set<T>(key: string, value: T, ttlSeconds: number): Promise<void> {
    try {
      const response = new Response(JSON.stringify(value), {
        headers: {
          'content-type': 'application/json',
          'cache-control': `max-age=${Math.floor(ttlSeconds)}`,
        },
      });
      await this.cache.put(new Request(this.url(key)), response);
    } catch {
      // Cache write failures are non-fatal — fall back to serving live data.
    }
  }
}

/** Returns the best cache available in the current runtime. */
export function createCache(namespace: string): TtlCache {
  const cachesApi = (globalThis as { caches?: { default: Cache } }).caches;
  if (cachesApi?.default) {
    return new WorkersCache(cachesApi.default, namespace);
  }
  return new MemoryTtlCache();
}
