import { FastifyAdapter } from '@nestjs/platform-fastify';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { AppModule } from '../src/app.module';
import { RateLimiter } from '../src/common/rate-limiter';
import { OTP_CODE_GENERATOR } from '../src/modules/auth/auth.constants';
import { PrismaService } from '../src/prisma.service';

const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ?? 'postgresql://paysplit:paysplit@localhost:5432/paysplit_test';

const OTP = '123456';
const CREDENTIALS = {
  email: 'sola@example.test',
  phone: '+2348012345678',
  password: 'correct-horse-battery',
};

type Tokens = { accessToken: string; refreshToken: string };

let app: NestFastifyApplication;
let fastify: FastifyInstance;
let prisma: PrismaService;
let limiter: RateLimiter;

async function api<T = Record<string, unknown>>(
  method: 'GET' | 'POST',
  url: string,
  payload?: unknown,
  accessToken?: string,
): Promise<{ status: number; body: T }> {
  const response = await fastify.inject({
    method,
    url: `/v1${url}`,
    ...(payload === undefined ? {} : { payload: payload as object }),
    ...(accessToken === undefined ? {} : { headers: { authorization: `Bearer ${accessToken}` } }),
  });
  return {
    status: response.statusCode,
    body: (response.body ? JSON.parse(response.body) : undefined) as T,
  };
}

async function signup(
  overrides: Partial<typeof CREDENTIALS> = {},
): Promise<{ status: number; userId?: string; payload: typeof CREDENTIALS }> {
  const payload = { ...CREDENTIALS, ...overrides };
  const response = await api<{ data: { userId: string } }>('POST', '/auth/signup', payload);
  return { status: response.status, userId: response.body?.data?.userId, payload };
}

async function verify(email = CREDENTIALS.email): Promise<Tokens> {
  const response = await api<{ data: { tokens: Tokens } }>('POST', '/auth/verify-otp', {
    email,
    code: OTP,
  });
  return response.body.data.tokens;
}

async function onboard(): Promise<Tokens> {
  await signup();
  return verify();
}

beforeAll(async () => {
  process.env.DATABASE_URL = TEST_DATABASE_URL;
  process.env.JWT_ACCESS_SECRET = 'test-access-secret';

  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(OTP_CODE_GENERATOR)
    .useValue(() => OTP)
    .compile();

  app = moduleRef.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
  app.setGlobalPrefix('v1');
  await app.init();
  await app.getHttpAdapter().getInstance().ready();

  fastify = app.getHttpAdapter().getInstance();
  prisma = app.get(PrismaService);
  limiter = app.get(RateLimiter);
}, 60_000);

afterAll(async () => {
  await app?.close();
});

beforeEach(async () => {
  limiter.reset();
  await prisma.$executeRawUnsafe('TRUNCATE TABLE "users" CASCADE');
});

describe('signup (A1)', () => {
  it('creates a pending user with an argon2id hash and a 10-minute OTP', async () => {
    const { status, userId } = await signup();
    expect(status).toBe(201);

    const user = await prisma.user.findUniqueOrThrow({ where: { id: userId! } });
    expect(user.status).toBe('pending_verification');
    expect(user.passwordHash.startsWith('$argon2id$')).toBe(true);

    const otp = await prisma.otpCode.findFirstOrThrow({ where: { userId: user.id } });
    const ttlMs = otp.expiresAt.getTime() - otp.createdAt.getTime();
    expect(ttlMs).toBeGreaterThan(9 * 60 * 1000);
    expect(ttlMs).toBeLessThanOrEqual(10 * 60 * 1000);
  });

  it('rejects a duplicate email or phone', async () => {
    await signup();
    expect((await signup()).status).toBe(409);
    expect((await signup({ email: 'other@example.test' })).status).toBe(409);
  });

  it('rejects invalid payloads', async () => {
    expect((await signup({ email: 'not-an-email' })).status).toBe(400);
    expect((await signup({ password: 'short' })).status).toBe(400);
  });

  it('rejects breached passwords (S1)', async () => {
    const response = await signup({ password: 'password123' });
    expect(response.status).toBe(400);
  });
});

describe('OTP verification (A1)', () => {
  it('locks for 15 minutes after 5 failed attempts', async () => {
    await signup();
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const response = await api('POST', '/auth/verify-otp', {
        email: CREDENTIALS.email,
        code: '000000',
      });
      expect(response.status).toBe(400);
    }

    const locked = await api('POST', '/auth/verify-otp', {
      email: CREDENTIALS.email,
      code: OTP,
    });
    expect(locked.status).toBe(423);

    const otp = await prisma.otpCode.findFirstOrThrow({
      where: { user: { email: CREDENTIALS.email } },
    });
    expect(otp.lockedUntil!.getTime()).toBeGreaterThan(Date.now() + 14 * 60 * 1000);
  });

  it('rejects an expired code', async () => {
    await signup();
    await prisma.otpCode.updateMany({
      where: { user: { email: CREDENTIALS.email } },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    const response = await api('POST', '/auth/verify-otp', {
      email: CREDENTIALS.email,
      code: OTP,
    });
    expect(response.status).toBe(400);
  });

  it('activates the user and returns tokens', async () => {
    await signup();
    const tokens = await verify();
    expect(tokens.accessToken).toBeTruthy();
    expect(tokens.refreshToken).toBeTruthy();

    const user = await prisma.user.findUniqueOrThrow({
      where: { email: CREDENTIALS.email },
    });
    expect(user.status).toBe('active');

    const me = await api<{ data: { email: string } }>('GET', '/me', undefined, tokens.accessToken);
    expect(me.status).toBe(200);
    expect(me.body.data.email).toBe(CREDENTIALS.email);
  });

  it('rate limits resends', async () => {
    await signup();
    expect((await api('POST', '/auth/resend-otp', { email: CREDENTIALS.email })).status).toBe(200);
    expect((await api('POST', '/auth/resend-otp', { email: CREDENTIALS.email })).status).toBe(200);
    expect((await api('POST', '/auth/resend-otp', { email: CREDENTIALS.email })).status).toBe(429);
  });

  it('rejects resends for unknown accounts', async () => {
    expect((await api('POST', '/auth/resend-otp', { email: 'nobody@example.test' })).status).toBe(
      400,
    );
  });
});

describe('login (A2, S3)', () => {
  it('rejects unverified accounts', async () => {
    await signup();
    const response = await api('POST', '/auth/login', {
      email: CREDENTIALS.email,
      password: CREDENTIALS.password,
    });
    expect(response.status).toBe(403);
  });

  it('rejects unknown emails', async () => {
    const response = await api('POST', '/auth/login', {
      email: 'nobody@example.test',
      password: CREDENTIALS.password,
    });
    expect(response.status).toBe(401);
  });

  it('locks the account after 5 wrong passwords', async () => {
    await onboard();
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const response = await api('POST', '/auth/login', {
        email: CREDENTIALS.email,
        password: 'wrong-password',
      });
      expect(response.status).toBe(401);
    }
    const locked = await api('POST', '/auth/login', {
      email: CREDENTIALS.email,
      password: CREDENTIALS.password,
    });
    expect(locked.status).toBe(423);
  });

  it('resets failed attempts on success', async () => {
    await onboard();
    await api('POST', '/auth/login', {
      email: CREDENTIALS.email,
      password: 'wrong-password',
    });
    const response = await api('POST', '/auth/login', {
      email: CREDENTIALS.email,
      password: CREDENTIALS.password,
    });
    expect(response.status).toBe(200);

    const user = await prisma.user.findUniqueOrThrow({
      where: { email: CREDENTIALS.email },
    });
    expect(user.failedLoginAttempts).toBe(0);
    expect(user.lockedUntil).toBeNull();
  });
});

describe('tokens (A2, S2)', () => {
  it('protects /me with a bearer token', async () => {
    expect((await api('GET', '/me')).status).toBe(401);
    expect((await api('GET', '/me', undefined, 'garbage')).status).toBe(401);
    const tokens = await onboard();
    expect((await api('GET', '/me', undefined, tokens.accessToken)).status).toBe(200);
  });

  it('rotates refresh tokens and revokes the family on reuse', async () => {
    const tokens = await onboard();

    const first = await api<{ data: Tokens }>('POST', '/auth/refresh', {
      refreshToken: tokens.refreshToken,
    });
    expect(first.status).toBe(200);
    expect(first.body.data.refreshToken).not.toBe(tokens.refreshToken);

    const reuse = await api('POST', '/auth/refresh', { refreshToken: tokens.refreshToken });
    expect(reuse.status).toBe(401);

    const invalidated = await api('POST', '/auth/refresh', {
      refreshToken: first.body.data.refreshToken,
    });
    expect(invalidated.status).toBe(401);
  });

  it('rejects unknown refresh tokens', async () => {
    expect((await api('POST', '/auth/refresh', { refreshToken: 'unknown' })).status).toBe(401);
  });

  it('revokes the family on logout', async () => {
    const tokens = await onboard();
    expect((await api('POST', '/auth/logout', { refreshToken: tokens.refreshToken })).status).toBe(
      204,
    );
    expect((await api('POST', '/auth/refresh', { refreshToken: tokens.refreshToken })).status).toBe(
      401,
    );
  });

  it('rate limits per IP address (S3)', async () => {
    for (let request = 0; request < 30; request += 1) {
      const response = await api('POST', '/auth/refresh', { refreshToken: 'unknown' });
      expect(response.status).toBe(401);
    }
    expect((await api('POST', '/auth/refresh', { refreshToken: 'unknown' })).status).toBe(429);
  });
});
