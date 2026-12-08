import { describe, expect, it } from 'vitest';

import { RateLimiter } from './rate-limiter';

describe('RateLimiter', () => {
  it('allows requests up to the limit and rejects beyond it', () => {
    const limiter = new RateLimiter();
    for (let index = 0; index < 3; index += 1) {
      expect(limiter.check('key', 3, 1_000, 100)).toBe(true);
    }
    expect(limiter.check('key', 3, 1_000, 100)).toBe(false);
  });

  it('tracks keys independently', () => {
    const limiter = new RateLimiter();
    expect(limiter.check('a', 1, 1_000, 100)).toBe(true);
    expect(limiter.check('b', 1, 1_000, 100)).toBe(true);
    expect(limiter.check('a', 1, 1_000, 100)).toBe(false);
  });

  it('expires entries outside the window', () => {
    const limiter = new RateLimiter();
    expect(limiter.check('key', 1, 1_000, 100)).toBe(true);
    expect(limiter.check('key', 1, 1_000, 500)).toBe(false);
    expect(limiter.check('key', 1, 1_000, 1_201)).toBe(true);
  });

  it('resets all counters', () => {
    const limiter = new RateLimiter();
    expect(limiter.check('key', 1, 1_000, 100)).toBe(true);
    expect(limiter.check('key', 1, 1_000, 100)).toBe(false);
    limiter.reset();
    expect(limiter.check('key', 1, 1_000, 100)).toBe(true);
  });
});
