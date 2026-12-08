import { HttpException, HttpStatus, Inject, Injectable } from '@nestjs/common';
import type { CanActivate, ExecutionContext } from '@nestjs/common';

import { RateLimiter } from './rate-limiter';

export const AUTH_RATE_LIMIT = { limit: 30, windowMs: 60_000 };

/** Per-IP rate limit for auth endpoints (PRD S3). */
@Injectable()
export class AuthRateLimitGuard implements CanActivate {
  constructor(@Inject(RateLimiter) private readonly limiter: RateLimiter) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context
      .switchToHttp()
      .getRequest<{ ip?: string; method: string; url: string }>();
    const key = `${request.ip ?? 'unknown'}:${request.method}:${request.url}`;
    if (!this.limiter.check(key, AUTH_RATE_LIMIT.limit, AUTH_RATE_LIMIT.windowMs)) {
      throw new HttpException('Too many requests', HttpStatus.TOO_MANY_REQUESTS);
    }
    return true;
  }
}
