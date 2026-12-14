import { ForbiddenException, Injectable } from '@nestjs/common';
import type { CanActivate, ExecutionContext } from '@nestjs/common';

import { REFRESH_COOKIE } from './refresh-cookie';

/** Origins allowed to drive cookie-authenticated auth endpoints. */
function allowedOrigins(): string[] {
  const origins = new Set<string>();
  const add = (value: string | undefined): void => {
    if (!value) return;
    const normalized = value.replace(/\/$/, '');
    origins.add(normalized.startsWith('http') ? normalized : `https://${normalized}`);
  };
  add(process.env.APP_ORIGIN);
  add(process.env.VERCEL_URL);
  add(process.env.VERCEL_BRANCH_URL);
  add(process.env.VERCEL_PROJECT_PRODUCTION_URL);
  return [...origins];
}

/**
 * CSRF defence for the refresh/logout endpoints, which authenticate with a
 * cookie the browser sends automatically. A request carrying the refresh
 * cookie must come from a known origin; non-browser clients without an Origin
 * header are unaffected. SameSite on the cookie is the first line of defence.
 */
@Injectable()
export class AuthCookieGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context
      .switchToHttp()
      .getRequest<{ headers: Record<string, string | undefined> }>();
    const cookie = request.headers.cookie ?? '';
    const carriesRefreshCookie = cookie
      .split(';')
      .some((part) => part.trim().startsWith(`${REFRESH_COOKIE}=`));
    if (!carriesRefreshCookie) {
      return true;
    }
    const origin = request.headers.origin;
    if (!origin) {
      // Browsers always send Origin on cross-site POSTs; curl has no cookie jar.
      return true;
    }
    const normalized = origin.replace(/\/$/, '');
    if (!allowedOrigins().includes(normalized)) {
      throw new ForbiddenException('invalid origin');
    }
    return true;
  }
}
