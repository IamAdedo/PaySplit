import { HttpException, HttpStatus, Inject, Injectable } from '@nestjs/common';
import type { CanActivate, ExecutionContext } from '@nestjs/common';

import { RateLimiter } from './rate-limiter';

export const AUTH_RATE_LIMIT = { limit: 30, windowMs: 60_000 };

type LimitedRequest = {
  ip?: string;
  method: string;
  url: string;
  routeOptions?: { url?: string };
};

/**
 * Per-IP rate limit for auth endpoints (PRD S3). The key is the route path
 * only: query strings and other request variants must not open a fresh window.
 */
@Injectable()
export class AuthRateLimitGuard implements CanActivate {
  constructor(@Inject(RateLimiter) private readonly limiter: RateLimiter) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<LimitedRequest>();
    const path = (request.routeOptions?.url ?? request.url).split('?')[0];
    const key = `${request.ip ?? 'unknown'}:${request.method}:${path}`;
    if (!(await this.limiter.check(key, AUTH_RATE_LIMIT.limit, AUTH_RATE_LIMIT.windowMs))) {
      throw new HttpException('Too many requests', HttpStatus.TOO_MANY_REQUESTS);
    }
    return true;
  }
}
