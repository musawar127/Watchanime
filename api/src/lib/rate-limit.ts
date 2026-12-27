/**
 * Fixed-window rate limiter (in-memory, per worker isolate).
 *
 * Phase 1 trade-off (documented in docs/ARCHITECTURE.md §8): counters live per
 * isolate which is pragmatic protection; the durable upgrade path is
 * Cloudflare KV or Durable Object counters.
 */

export interface RateLimitResult {
  allowed: boolean;
  retryAfterSeconds: number;
}

export class FixedWindowRateLimiter {
  private hits = new Map<string, { count: number; resetAt: number }>();

  constructor(
    private readonly windowMs: number,
    private readonly max: number,
    private readonly now: () => number = Date.now,
  ) {}

  check(key: string): RateLimitResult {
    const now = this.now();
    const entry = this.hits.get(key);

    if (!entry || entry.resetAt <= now) {
      if (this.hits.size > 5_000) this.prune(now);
      this.hits.set(key, { count: 1, resetAt: now + this.windowMs });
      return { allowed: true, retryAfterSeconds: 0 };
    }

    entry.count += 1;
    if (entry.count > this.max) {
      return {
        allowed: false,
        retryAfterSeconds: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)),
      };
    }
    return { allowed: true, retryAfterSeconds: 0 };
  }

  private prune(now: number): void {
    for (const [key, entry] of this.hits) {
      if (entry.resetAt <= now) this.hits.delete(key);
    }
  }
}
