import { describe, expect, it } from 'vitest';

import { RateLimiter } from './rate-limiter';

describe('RateLimiter', () => {
  it('allows requests up to the limit and rejects beyond it', async () => {
    const limiter = new RateLimiter();
    for (let index = 0; index < 3; index += 1) {
      expect(await limiter.check('key', 3, 1_000, 100)).toBe(true);
    }
    expect(await limiter.check('key', 3, 1_000, 100)).toBe(false);
    await limiter.onModuleDestroy();
  });

  it('tracks keys independently', async () => {
    const limiter = new RateLimiter();
    expect(await limiter.check('a', 1, 1_000, 100)).toBe(true);
    expect(await limiter.check('b', 1, 1_000, 100)).toBe(true);
    expect(await limiter.check('a', 1, 1_000, 100)).toBe(false);
    await limiter.onModuleDestroy();
  });

  it('expires entries outside the window', async () => {
    const limiter = new RateLimiter();
    expect(await limiter.check('key', 1, 1_000, 100)).toBe(true);
    expect(await limiter.check('key', 1, 1_000, 500)).toBe(false);
    expect(await limiter.check('key', 1, 1_000, 1_201)).toBe(true);
    await limiter.onModuleDestroy();
  });

  it('resets all counters', async () => {
    const limiter = new RateLimiter();
    expect(await limiter.check('key', 1, 1_000, 100)).toBe(true);
    expect(await limiter.check('key', 1, 1_000, 100)).toBe(false);
    limiter.reset();
    expect(await limiter.check('key', 1, 1_000, 100)).toBe(true);
    await limiter.onModuleDestroy();
  });
});
