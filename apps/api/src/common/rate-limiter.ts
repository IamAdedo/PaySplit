import { Injectable } from '@nestjs/common';
import type { OnModuleDestroy } from '@nestjs/common';
import type RedisInstance from 'ioredis';

/**
 * Sliding-window rate limiter. Uses Redis when `REDIS_URL` is configured so
 * every instance shares one counter; falls back to an in-memory window when
 * Redis is absent (tests, local development) or unavailable.
 *
 * The Redis client is loaded lazily: a missing or broken Redis integration
 * must degrade to the local limiter, never crash the API.
 */
@Injectable()
export class RateLimiter implements OnModuleDestroy {
  private readonly hits = new Map<string, number[]>();
  private redis: RedisInstance | null = null;
  private redisInitialized = false;
  private connectPromise: Promise<void> | undefined;

  async check(key: string, limit: number, windowMs: number, now = Date.now()): Promise<boolean> {
    if (await this.ensureRedis()) {
      try {
        const redisKey = `ratelimit:${key}`;
        const member = `${now}:${Math.random().toString(36).slice(2)}`;
        const results = await this.redis!
          .multi()
          .zremrangebyscore(redisKey, 0, now - windowMs)
          .zadd(redisKey, now, member)
          .zcard(redisKey)
          .pexpire(redisKey, windowMs)
          .exec();
        const count = Number(results?.[2]?.[1] ?? 1);
        if (count > limit) {
          await this.redis!.zrem(redisKey, member);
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
    this.redis = null;
  }

  private async ensureRedis(): Promise<boolean> {
    if (!this.redisInitialized) {
      this.redisInitialized = true;
      const url = process.env.REDIS_URL;
      if (url) {
        try {
          const module = await import('ioredis');
          const RedisConstructor = (module.default ?? module) as unknown as new (
            url: string,
            options?: Record<string, unknown>,
          ) => RedisInstance;
          this.redis = new RedisConstructor(url, {
            lazyConnect: true,
            maxRetriesPerRequest: 1,
            enableOfflineQueue: false,
          });
          // Errors are handled by the memory fallback; never let them crash.
          this.redis.on('error', () => undefined);
        } catch {
          this.redis = null;
        }
      }
    }
    const client = this.redis;
    if (!client) {
      return false;
    }
    if (client.status === 'ready') {
      return true;
    }
    if (client.status === 'wait') {
      this.connectPromise ??= client
        .connect()
        .then(() => undefined)
        .catch(() => undefined)
        .finally(() => {
          this.connectPromise = undefined;
        });
      await this.connectPromise;
    }
    const status: string = client.status;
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
