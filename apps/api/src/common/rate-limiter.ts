import { Injectable } from '@nestjs/common';
import type { OnModuleDestroy } from '@nestjs/common';
import Redis from 'ioredis';

/**
 * Sliding-window rate limiter. Uses Redis when `REDIS_URL` is configured so
 * every instance shares one counter; falls back to an in-memory window when
 * Redis is absent (tests, local development) or unavailable.
 */
@Injectable()
export class RateLimiter implements OnModuleDestroy {
  private readonly hits = new Map<string, number[]>();
  private readonly redis: Redis | null;
  private connectPromise: Promise<void> | undefined;

  constructor() {
    const url = process.env.REDIS_URL;
    this.redis = url
      ? new Redis(url, {
          lazyConnect: true,
          maxRetriesPerRequest: 1,
          enableOfflineQueue: false,
        })
      : null;
    // Connection errors are handled by the memory fallback; never crash the app.
    this.redis?.on('error', () => undefined);
  }

  async check(key: string, limit: number, windowMs: number, now = Date.now()): Promise<boolean> {
    if (this.redis && (await this.ensureRedis())) {
      try {
        const redisKey = `ratelimit:${key}`;
        const member = `${now}:${Math.random().toString(36).slice(2)}`;
        const results = await this.redis
          .multi()
          .zremrangebyscore(redisKey, 0, now - windowMs)
          .zadd(redisKey, now, member)
          .zcard(redisKey)
          .pexpire(redisKey, windowMs)
          .exec();
        const count = Number(results?.[2]?.[1] ?? 1);
        if (count > limit) {
          await this.redis.zrem(redisKey, member);
          return false;
        }
        return true;
      } catch {
        // Redis hiccup: fall back to the local window instead of failing open.
      }
    }
    return this.checkMemory(key, limit, windowMs, now);
  }

  reset(): void {
    this.hits.clear();
  }

  async onModuleDestroy(): Promise<void> {
    await this.redis?.quit().catch(() => undefined);
  }

  private async ensureRedis(): Promise<boolean> {
    if (!this.redis) {
      return false;
    }
    if (this.redis.status === 'ready') {
      return true;
    }
    if (this.redis.status === 'wait') {
      this.connectPromise ??= this.redis
        .connect()
        .then(() => undefined)
        .catch(() => undefined)
        .finally(() => {
          this.connectPromise = undefined;
        });
      await this.connectPromise;
    }
    const status: string = this.redis.status;
    return status === 'ready';
  }

  private checkMemory(key: string, limit: number, windowMs: number, now: number): boolean {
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
}
