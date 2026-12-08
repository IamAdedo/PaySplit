import { Injectable } from '@nestjs/common';

/** Sliding-window in-memory rate limiter (Redis-backed in production). */
@Injectable()
export class RateLimiter {
  private readonly hits = new Map<string, number[]>();

  check(key: string, limit: number, windowMs: number, now = Date.now()): boolean {
    const cutoff = now - windowMs;
    const entries = (this.hits.get(key) ?? []).filter((timestamp) => timestamp > cutoff);
    if (entries.length >= limit) {
      this.hits.set(key, entries);
      return false;
    }
    entries.push(now);
    this.hits.set(key, entries);
    return true;
  }

  reset(): void {
    this.hits.clear();
  }
}
