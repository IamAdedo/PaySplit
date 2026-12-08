import { describe, expect, it } from 'vitest';

import { TtlCache } from './ttl-cache';

describe('TtlCache', () => {
  it('stores and returns values within the TTL', () => {
    const cache = new TtlCache<number>(1_000);
    expect(cache.get('missing', 0)).toBeUndefined();
    cache.set('key', 42, 0);
    expect(cache.get('key', 500)).toBe(42);
  });

  it('expires entries after the TTL', () => {
    const cache = new TtlCache<number>(1_000);
    cache.set('key', 42, 0);
    expect(cache.get('key', 1_001)).toBeUndefined();
    expect(cache.get('key', 1_002)).toBeUndefined();
  });

  it('clears all entries', () => {
    const cache = new TtlCache<number>(1_000);
    cache.set('key', 42, 0);
    cache.clear();
    expect(cache.get('key', 1)).toBeUndefined();
  });
});
