import type { FastifyReply, FastifyRequest } from 'fastify';

export const REFRESH_COOKIE = 'paysplit_refresh';

function isProduction(): boolean {
  return process.env.NODE_ENV === 'production' || process.env.VERCEL_ENV === 'production';
}

function sameSite(): 'Lax' | 'Strict' | 'None' {
  const configured = process.env.REFRESH_COOKIE_SAMESITE?.trim().toLowerCase();
  if (configured === 'none') return 'None';
  if (configured === 'strict') return 'Strict';
  return 'Lax';
}

/** Reads one cookie from the raw Cookie header (no cookie plugin needed). */
export function readCookie(request: FastifyRequest, name = REFRESH_COOKIE): string | undefined {
  const header = request.headers.cookie;
  if (!header) {
    return undefined;
  }
  for (const part of header.split(';')) {
    const separator = part.indexOf('=');
    if (separator === -1) {
      continue;
    }
    if (part.slice(0, separator).trim() === name) {
      const value = part.slice(separator + 1).trim();
      try {
        return decodeURIComponent(value);
      } catch {
        return value;
      }
    }
  }
  return undefined;
}

function serialize(value: string, maxAgeSeconds: number): string {
  const parts = [
    `${REFRESH_COOKIE}=${encodeURIComponent(value)}`,
    'HttpOnly',
    `Path=${process.env.REFRESH_COOKIE_PATH ?? '/'}`,
    `SameSite=${sameSite()}`,
    `Max-Age=${maxAgeSeconds}`,
  ];
  // SameSite=None requires Secure, and production always runs on HTTPS.
  if (isProduction() || sameSite() === 'None') {
    parts.push('Secure');
  }
  if (process.env.REFRESH_COOKIE_DOMAIN) {
    parts.push(`Domain=${process.env.REFRESH_COOKIE_DOMAIN}`);
  }
  return parts.join('; ');
}

/** Stores the refresh token where JavaScript can never read it. */
export function setRefreshCookie(reply: FastifyReply, token: string, expiresAt: Date): void {
  const maxAgeSeconds = Math.max(0, Math.floor((expiresAt.getTime() - Date.now()) / 1000));
  reply.header('set-cookie', serialize(token, maxAgeSeconds));
}

export function clearRefreshCookie(reply: FastifyReply): void {
  reply.header('set-cookie', serialize('', 0));
}
