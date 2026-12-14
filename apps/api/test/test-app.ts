import type { AddressInfo } from 'node:net';

import { FastifyAdapter } from '@nestjs/platform-fastify';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import type { FastifyInstance } from 'fastify';

import { buildApp as buildFakeProvider } from '../../fake-provider/src/app';
import { AppModule } from '../src/app.module';
import { RateLimiter } from '../src/common/rate-limiter';
import { OTP_CODE_GENERATOR } from '../src/modules/auth/auth.constants';
import { configureRequestIds } from '../src/observability';
import { PrismaService } from '../src/prisma.service';
import { configureSecurityHeaders } from '../src/security';

export const OTP = '123456';
export const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ?? 'postgresql://paysplit:paysplit@localhost:5432/paysplit_test';

export const CREDENTIALS = {
  firstName: 'Sola',
  lastName: 'Adeyemi',
  email: 'sola@example.test',
  password: 'correct-horse-battery',
};

export type Tokens = { accessToken: string };

const cookieJar = new Map<string, string>();

/** The current refresh cookie, as a browser would hold it (HttpOnly from JS). */
export function refreshCookie(): string | undefined {
  return cookieJar.get('paysplit_refresh');
}

/** Replaces the refresh cookie, used to replay an older token in tests. */
export function setRefreshCookie(value: string | undefined): void {
  if (value) {
    cookieJar.set('paysplit_refresh', value);
  } else {
    cookieJar.delete('paysplit_refresh');
  }
}

function cookieHeader(): string | undefined {
  if (cookieJar.size === 0) {
    return undefined;
  }
  return [...cookieJar].map(([name, value]) => `${name}=${value}`).join('; ');
}

function absorbSetCookie(headers: Record<string, unknown>): void {
  const raw = headers['set-cookie'];
  const values = Array.isArray(raw) ? raw : typeof raw === 'string' ? [raw] : [];
  for (const value of values) {
    const [pair, ...attributes] = value.split(';');
    if (!pair) continue;
    const separator = pair.indexOf('=');
    if (separator === -1) continue;
    const name = pair.slice(0, separator).trim();
    const cookieValue = pair.slice(separator + 1).trim();
    const expired = attributes.some((attribute) => /^\s*max-age=0\s*$/i.test(attribute));
    if (expired || !cookieValue) {
      cookieJar.delete(name);
    } else {
      cookieJar.set(name, decodeURIComponent(cookieValue));
    }
  }
}

export type TestContext = {
  app: NestFastifyApplication;
  fastify: FastifyInstance;
  prisma: PrismaService;
  limiter: RateLimiter;
  fakeProvider: FastifyInstance;
};

/**
 * Boots the API against the migrated test database with the fake provider
 * running on an ephemeral port, and a deterministic OTP generator.
 */
export async function createTestContext(): Promise<TestContext> {
  process.env.DATABASE_URL = TEST_DATABASE_URL;
  process.env.JWT_ACCESS_SECRET = 'test-access-secret';
  process.env.FIELD_ENCRYPTION_KEY = 'test-field-encryption-key';
  process.env.PAYSTACK_WEBHOOK_SIGNING_SECRET = 'test-paystack-webhook-secret';
  process.env.DOJAH_WEBHOOK_SECRET = 'test-dojah-webhook-secret';

  const fakeProvider = buildFakeProvider();
  await fakeProvider.listen({ port: 0, host: '127.0.0.1' });
  const address = fakeProvider.server.address() as AddressInfo;
  process.env.FAKE_PROVIDER_URL = `http://127.0.0.1:${address.port}`;

  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(OTP_CODE_GENERATOR)
    .useValue(() => OTP)
    .compile();

  const app = moduleRef.createNestApplication<NestFastifyApplication>(new FastifyAdapter(), {
    rawBody: true,
  });
  configureRequestIds(app.getHttpAdapter().getInstance());
  await configureSecurityHeaders(app.getHttpAdapter().getInstance());
  app.setGlobalPrefix('v1');
  await app.init();
  await app.getHttpAdapter().getInstance().ready();

  return {
    app,
    fastify: app.getHttpAdapter().getInstance(),
    prisma: app.get(PrismaService),
    limiter: app.get(RateLimiter),
    fakeProvider,
  };
}

export async function destroyTestContext(context: TestContext): Promise<void> {
  await context.app.close();
  await context.fakeProvider.close();
}

/** Truncates user data and provider events, and resets the fake provider and rate limiter. */
export async function resetTestState(context: TestContext): Promise<void> {
  context.limiter.reset();
  stepUpCache.clear();
  cookieJar.clear();
  await context.prisma.$executeRawUnsafe(
    'TRUNCATE TABLE "users", "provider_events", "idempotency_keys", "admin_users", "audit_log", "system_settings" CASCADE',
  );
  await context.fakeProvider.inject({ method: 'POST', url: '/__admin/reset' });
}

export const api = async <T = Record<string, unknown>>(
  fastify: FastifyInstance,
  method: 'GET' | 'POST' | 'PUT' | 'DELETE',
  url: string,
  payload?: unknown,
  accessToken?: string,
  extraHeaders: Record<string, string> = {},
): Promise<{ status: number; body: T; headers: Record<string, unknown> }> => {
  const headers: Record<string, string> = { ...extraHeaders };
  const jar = cookieHeader();
  if (jar) {
    headers.cookie = jar;
  }
  if (accessToken !== undefined) {
    headers.authorization = `Bearer ${accessToken}`;
    if (requiresStepUp(method, url)) {
      headers['x-step-up-token'] = await stepUpTokenFor(fastify, accessToken);
    }
  }
  const response = await fastify.inject({
    method,
    url: `/v1${url}`,
    ...(payload === undefined ? {} : { payload: payload as object }),
    ...(Object.keys(headers).length === 0 ? {} : { headers }),
  });
  absorbSetCookie(response.headers as Record<string, unknown>);
  return {
    status: response.statusCode,
    body: (response.body ? JSON.parse(response.body) : undefined) as T,
    headers: response.headers as Record<string, unknown>,
  };
};

const stepUpCache = new Map<string, string>();

function requiresStepUp(method: string, url: string): boolean {
  return (
    (method === 'POST' && url === '/destinations') ||
    (method === 'DELETE' && url.startsWith('/destinations/')) ||
    (method === 'PUT' && url === '/plan') ||
    (method === 'POST' && url === '/beneficiaries') ||
    (method === 'PATCH' && url.startsWith('/beneficiaries/')) ||
    (method === 'DELETE' && url.startsWith('/beneficiaries/')) ||
    (method === 'POST' && url === '/split-rules') ||
    (method === 'PATCH' && url.startsWith('/split-rules/')) ||
    (method === 'POST' && /^\/split-rules\/[^/]+\/(activate|pause)$/.test(url)) ||
    (method === 'DELETE' && url.startsWith('/split-rules/'))
  );
}

/** Obtains (and caches) a step-up token using the deterministic test OTP. */
async function stepUpTokenFor(fastify: FastifyInstance, accessToken: string): Promise<string> {
  const cached = stepUpCache.get(accessToken);
  if (cached) {
    return cached;
  }
  const headers = { authorization: `Bearer ${accessToken}` };
  await fastify.inject({ method: 'POST', url: '/v1/auth/step-up/request', headers });
  const verified = await fastify.inject({
    method: 'POST',
    url: '/v1/auth/step-up/verify',
    headers,
    payload: { code: OTP },
  });
  const token = (JSON.parse(verified.body) as { data: { stepUpToken: string } }).data.stepUpToken;
  stepUpCache.set(accessToken, token);
  return token;
}

export async function signup(
  fastify: FastifyInstance,
  overrides: Partial<Pick<typeof CREDENTIALS, 'email' | 'firstName' | 'lastName'>> = {},
): Promise<{ status: number; userId?: string; payload: typeof CREDENTIALS }> {
  const payload = { ...CREDENTIALS, ...overrides };
  const response = await api<{ data: { userId: string } }>(
    fastify,
    'POST',
    '/auth/signup',
    payload,
  );
  return { status: response.status, userId: response.body?.data?.userId, payload };
}

/** Verifies the signup OTP and returns the short-lived setup token. */
export async function verifyEmail(
  fastify: FastifyInstance,
  email = CREDENTIALS.email,
): Promise<string> {
  const response = await api<{ data: { setupToken: string } }>(
    fastify,
    'POST',
    '/auth/verify-otp',
    { email, code: OTP },
  );
  return response.body.data.setupToken;
}

/** Exchanges a setup token for a real session, completing account creation. */
export async function setPassword(
  fastify: FastifyInstance,
  setupToken: string,
  password = CREDENTIALS.password,
): Promise<Tokens> {
  const response = await api<{ data: { tokens: Tokens } }>(
    fastify,
    'POST',
    '/auth/set-password',
    { password },
    setupToken,
  );
  return response.body.data.tokens;
}

/** Verifies the email and sets the password in one step, returning the session. */
export async function verifyOtp(
  fastify: FastifyInstance,
  email = CREDENTIALS.email,
): Promise<Tokens> {
  return setPassword(fastify, await verifyEmail(fastify, email));
}

export async function onboard(fastify: FastifyInstance): Promise<Tokens> {
  await signup(fastify);
  return verifyOtp(fastify);
}
