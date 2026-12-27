import { describe, expect, it } from 'vitest';
import { FixedWindowRateLimiter } from '../src/lib/rate-limit';

describe('FixedWindowRateLimiter', () => {
  it('allows requests up to the limit and blocks the rest', () => {
    let now = 1_000_000;
    const limiter = new FixedWindowRateLimiter(60_000, 3, () => now);
    expect(limiter.check('ip-1').allowed).toBe(true);
    expect(limiter.check('ip-1').allowed).toBe(true);
    expect(limiter.check('ip-1').allowed).toBe(true);
    const blocked = limiter.check('ip-1');
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);
  });

  it('resets when the window passes', () => {
    let now = 1_000_000;
    const limiter = new FixedWindowRateLimiter(60_000, 1, () => now);
    expect(limiter.check('ip-1').allowed).toBe(true);
    expect(limiter.check('ip-1').allowed).toBe(false);
    now += 61_000;
    expect(limiter.check('ip-1').allowed).toBe(true);
  });

  it('tracks keys independently', () => {
    const limiter = new FixedWindowRateLimiter(60_000, 1, () => 1_000_000);
    expect(limiter.check('ip-1').allowed).toBe(true);
    expect(limiter.check('ip-2').allowed).toBe(true);
    expect(limiter.check('ip-1').allowed).toBe(false);
    expect(limiter.check('ip-2').allowed).toBe(false);
  });
});
