import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import {
  api as apiRequest,
  CREDENTIALS,
  createTestContext,
  destroyTestContext,
  OTP,
  refreshCookie,
  resetTestState,
  setPassword,
  setRefreshCookie,
  signup as signupUser,
  verifyEmail,
  verifyOtp,
} from './test-app';
import type { TestContext } from './test-app';

let context: TestContext;
let prisma: TestContext['prisma'];

function api<T = Record<string, unknown>>(
  method: 'GET' | 'POST',
  url: string,
  payload?: unknown,
  accessToken?: string,
): Promise<{ status: number; body: T }> {
  return apiRequest<T>(context.fastify, method, url, payload, accessToken);
}

function signup(
  overrides: Partial<typeof CREDENTIALS> = {},
): Promise<{ status: number; userId?: string; payload: typeof CREDENTIALS }> {
  return signupUser(context.fastify, overrides);
}

function verify(email = CREDENTIALS.email): Promise<Tokens> {
  return verifyOtp(context.fastify, email);
}

async function onboard(): Promise<Tokens> {
  await signup();
  return verify();
}

beforeAll(async () => {
  context = await createTestContext();
  prisma = context.prisma;
}, 60_000);

afterAll(async () => {
  if (context) {
    await destroyTestContext(context);
  }
});

beforeEach(async () => {
  await resetTestState(context);
});

describe('signup (A1)', () => {
  it('creates a pending user with their name and a 10-minute OTP', async () => {
    const { status, userId } = await signup();
    expect(status).toBe(201);

    const user = await prisma.user.findUniqueOrThrow({ where: { id: userId! } });
    expect(user.status).toBe('pending_verification');
    expect(user.firstName).toBe(CREDENTIALS.firstName);
    expect(user.lastName).toBe(CREDENTIALS.lastName);
    expect(user.phone).toBeNull();
    expect(user.passwordHash).toBeNull();

    const otp = await prisma.otpCode.findFirstOrThrow({ where: { userId: user.id } });
    const ttlMs = otp.expiresAt.getTime() - otp.createdAt.getTime();
    expect(ttlMs).toBeGreaterThan(9 * 60 * 1000);
    expect(ttlMs).toBeLessThanOrEqual(10 * 60 * 1000);
  });

  it('rejects a duplicate email', async () => {
    await signup();
    expect((await signup()).status).toBe(409);
  });

  it('rejects invalid payloads', async () => {
    expect((await signup({ email: 'not-an-email' })).status).toBe(400);
    expect((await signup({ firstName: ' ' })).status).toBe(400);
  });

  it('rejects breached passwords when the password is set (S1)', async () => {
    await signup();
    const setupToken = await verifyEmail(context.fastify);
    const response = await api(
      'POST',
      '/auth/set-password',
      { password: 'password123' },
      setupToken,
    );
    expect(response.status).toBe(400);
  });

  it('sets security headers (S12)', async () => {
    const response = await context.fastify.inject({ method: 'GET', url: '/v1/health' });
    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['content-security-policy']).toContain("default-src 'none'");
  });

  it('propagates correlation ids and reports readiness (N7, N4)', async () => {
    const generated = await context.fastify.inject({ method: 'GET', url: '/v1/health' });
    expect(generated.headers['x-request-id']).toBeTruthy();

    const echoed = await context.fastify.inject({
      method: 'GET',
      url: '/v1/health/ready',
      headers: { 'x-request-id': 'corr-123' },
    });
    expect(echoed.statusCode).toBe(200);
    expect(echoed.headers['x-request-id']).toBe('corr-123');
    expect(echoed.json()).toEqual({ status: 'ready' });
  });

  it('delivers the signup OTP to email through the notification adapter', async () => {
    await signup();

    const response = await context.fakeProvider.inject({
      method: 'GET',
      url: '/__admin/messages',
    });
    const messages = (response.json() as { data: Array<{ channel: string; body: string }> }).data;
    expect(messages.map((message) => message.channel)).toEqual(['email']);
    for (const message of messages) {
      expect(message.body).toContain(OTP);
    }

    const rows = await prisma.notification.findMany();
    expect(rows.map((row) => row.status)).toEqual(['sent']);
  });

  it('never blocks signup when notification delivery fails (G1)', async () => {
    await context.fakeProvider.inject({
      method: 'POST',
      url: '/__admin/scenario',
      payload: { email: 'failed' },
    });
    const response = await signup();
    expect(response.status).toBe(201);

    const rows = await prisma.notification.findMany();
    expect(rows.map((row) => row.status)).toEqual(['failed']);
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

  it('returns a setup token without activating the user', async () => {
    await signup();
    const setupToken = await verifyEmail(context.fastify);
    expect(setupToken).toBeTruthy();

    const user = await prisma.user.findUniqueOrThrow({
      where: { email: CREDENTIALS.email },
    });
    expect(user.status).toBe('pending_verification');
  });

  it('rate limits resends', async () => {
    await signup();
    expect((await api('POST', '/auth/resend-otp', { email: CREDENTIALS.email })).status).toBe(200);
    expect((await api('POST', '/auth/resend-otp', { email: CREDENTIALS.email })).status).toBe(200);
    // The third resend is over the OTP send limit: the response stays generic
    // (no account-existence signal) but no new code is created.
    expect((await api('POST', '/auth/resend-otp', { email: CREDENTIALS.email })).status).toBe(200);
    expect(await prisma.otpCode.count({ where: { purpose: 'signup' } })).toBe(3);
  });

  it('does not reveal whether an account exists on resend', async () => {
    expect((await api('POST', '/auth/resend-otp', { email: 'nobody@example.test' })).status).toBe(
      200,
    );
  });
});

describe('email verification link (A1)', () => {
  async function emailedToken(): Promise<string> {
    const response = await context.fakeProvider.inject({ method: 'GET', url: '/__admin/messages' });
    const messages = (response.json() as { data: Array<{ channel: string; body: string }> }).data;
    const body = messages.find((message) => message.body.includes('/verify-email/'))?.body ?? '';
    const token = /\/verify-email\/([^\s]+)/.exec(body)?.[1];
    if (!token) throw new Error('no verification link in the email');
    return token;
  }

  it('verifies through the emailed link and completes setup', async () => {
    await signup();
    const token = await emailedToken();

    const response = await api<{ data: { setupToken: string } }>(
      'POST',
      '/auth/verify-email-link',
      { token },
    );
    expect(response.status).toBe(200);
    expect(response.body.data.setupToken).toBeTruthy();

    const tokens = await setPassword(context.fastify, response.body.data.setupToken);
    expect(tokens.accessToken).toBeTruthy();
  });

  it('rejects invalid or misused tokens', async () => {
    expect((await api('POST', '/auth/verify-email-link', { token: 'garbage' })).status).toBe(401);

    const tokens = await onboard();
    expect(
      (await api('POST', '/auth/verify-email-link', { token: tokens.accessToken })).status,
    ).toBe(401);
  });
});

describe('set password (A1)', () => {
  it('rejects a missing or invalid setup token', async () => {
    expect(
      (await api('POST', '/auth/set-password', { password: CREDENTIALS.password })).status,
    ).toBe(401);
    expect(
      (await api('POST', '/auth/set-password', { password: CREDENTIALS.password }, 'garbage'))
        .status,
    ).toBe(401);
  });

  it('does not accept an access token as a setup token', async () => {
    const tokens = await onboard();
    const response = await api(
      'POST',
      '/auth/set-password',
      { password: 'another-horse-battery' },
      tokens.accessToken,
    );
    expect(response.status).toBe(401);
  });

  it('sets the argon2id hash, activates the user and returns tokens', async () => {
    await signup();
    const setupToken = await verifyEmail(context.fastify);
    const tokens = await setPassword(context.fastify, setupToken);
    expect(tokens.accessToken).toBeTruthy();
    expect(refreshCookie()).toBeTruthy();

    const user = await prisma.user.findUniqueOrThrow({
      where: { email: CREDENTIALS.email },
    });
    expect(user.status).toBe('active');
    expect(user.passwordHash?.startsWith('$argon2id$')).toBe(true);

    const me = await api<{ data: { email: string; firstName: string } }>(
      'GET',
      '/me',
      undefined,
      tokens.accessToken,
    );
    expect(me.status).toBe(200);
    expect(me.body.data.email).toBe(CREDENTIALS.email);
    expect(me.body.data.firstName).toBe(CREDENTIALS.firstName);
  });

  it('cannot be reused once the account is active', async () => {
    await signup();
    const setupToken = await verifyEmail(context.fastify);
    await setPassword(context.fastify, setupToken);
    const reuse = await api(
      'POST',
      '/auth/set-password',
      { password: 'another-horse-battery' },
      setupToken,
    );
    expect(reuse.status).toBe(400);
  });
});

describe('login (A2, S3)', () => {
  it('rejects accounts that have not completed setup', async () => {
    await signup();
    const response = await api('POST', '/auth/login', {
      email: CREDENTIALS.email,
      password: CREDENTIALS.password,
    });
    expect(response.status).toBe(401);
  });

  it('rejects a non-active account that has a password', async () => {
    await onboard();
    await prisma.user.update({
      where: { email: CREDENTIALS.email },
      data: { status: 'suspended' },
    });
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
    // Same generic answer as a wrong password: the lock must not reveal that
    // the account exists.
    expect(locked.status).toBe(401);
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

  it('returns only the access token and sets an HttpOnly refresh cookie', async () => {
    await onboard();
    const response = await apiRequest<{ data: { tokens: Record<string, unknown> } }>(
      context.fastify,
      'POST',
      '/auth/login',
      { email: CREDENTIALS.email, password: CREDENTIALS.password },
    );
    expect(response.status).toBe(200);
    expect(response.body.data.tokens).not.toHaveProperty('refreshToken');

    const setCookie = ([] as unknown[]).concat(response.headers['set-cookie'] ?? []).join(';');
    expect(setCookie).toContain('paysplit_refresh=');
    expect(setCookie).toContain('HttpOnly');
    expect(setCookie).toContain('SameSite=Lax');
  });

  it('rejects a cookie refresh from a foreign origin (CSRF)', async () => {
    await onboard();
    const response = await apiRequest(
      context.fastify,
      'POST',
      '/auth/refresh',
      undefined,
      undefined,
      { origin: 'https://evil.example' },
    );
    expect(response.status).toBe(403);
  });

  it('honours remember-me for the refresh-token lifetime', async () => {
    await onboard();

    await api('POST', '/auth/login', {
      email: CREDENTIALS.email,
      password: CREDENTIALS.password,
      remember: false,
    });
    const session = await prisma.refreshToken.findFirstOrThrow({
      orderBy: { createdAt: 'desc' },
    });
    const sessionDays = (session.expiresAt.getTime() - Date.now()) / (24 * 60 * 60 * 1000);
    expect(sessionDays).toBeLessThan(1.5);

    await api('POST', '/auth/login', {
      email: CREDENTIALS.email,
      password: CREDENTIALS.password,
      remember: true,
    });
    const remembered = await prisma.refreshToken.findFirstOrThrow({
      orderBy: { createdAt: 'desc' },
    });
    const rememberedDays = (remembered.expiresAt.getTime() - Date.now()) / (24 * 60 * 60 * 1000);
    expect(rememberedDays).toBeGreaterThan(29);
  });

  it('resets the password with an OTP and revokes existing sessions', async () => {
    await onboard();

    expect((await api('POST', '/auth/forgot-password', { email: CREDENTIALS.email })).status).toBe(
      200,
    );
    expect(
      (await api('POST', '/auth/forgot-password', { email: 'nobody@example.test' })).status,
    ).toBe(200);

    expect(
      (
        await api('POST', '/auth/reset-password', {
          email: CREDENTIALS.email,
          code: '000000',
          password: 'new-horse-battery',
        })
      ).status,
    ).toBe(400);

    expect(
      (
        await api('POST', '/auth/reset-password', {
          email: CREDENTIALS.email,
          code: OTP,
          password: 'new-horse-battery',
        })
      ).status,
    ).toBe(200);

    // The session issued before the reset is revoked (the browser still holds
    // the old HttpOnly cookie).
    expect((await api('POST', '/auth/refresh')).status).toBe(401);

    expect(
      (
        await api('POST', '/auth/login', {
          email: CREDENTIALS.email,
          password: CREDENTIALS.password,
        })
      ).status,
    ).toBe(401);
    expect(
      (
        await api('POST', '/auth/login', {
          email: CREDENTIALS.email,
          password: 'new-horse-battery',
        })
      ).status,
    ).toBe(200);
  });
});

describe('step-up verification (S8)', () => {
  it('exchanges an OTP for a short-lived step-up token', async () => {
    const tokens = await onboard();
    const requested = await api('POST', '/auth/step-up/request', undefined, tokens.accessToken);
    expect(requested.status).toBe(200);

    const invalid = await api(
      'POST',
      '/auth/step-up/verify',
      { code: '000000' },
      tokens.accessToken,
    );
    expect(invalid.status).toBe(400);

    const verified = await api<{ data: { stepUpToken: string; expiresInSeconds: number } }>(
      'POST',
      '/auth/step-up/verify',
      { code: OTP },
      tokens.accessToken,
    );
    expect(verified.status).toBe(200);
    expect(verified.body.data.stepUpToken).toBeTruthy();
    expect(verified.body.data.expiresInSeconds).toBe(300);
  });

  it('cannot be used as an access token', async () => {
    const tokens = await onboard();
    await api('POST', '/auth/step-up/request', undefined, tokens.accessToken);
    const verified = await api<{ data: { stepUpToken: string } }>(
      'POST',
      '/auth/step-up/verify',
      { code: OTP },
      tokens.accessToken,
    );
    expect((await api('GET', '/me', undefined, verified.body.data.stepUpToken)).status).toBe(401);
  });

  it('guards sensitive endpoints', async () => {
    const tokens = await onboard();
    const payload = {
      kind: 'person',
      label: 'Mother',
      bankCode: '058',
      accountNumber: '0123456789',
    };

    const missing = await context.fastify.inject({
      method: 'POST',
      url: '/v1/destinations',
      headers: { authorization: `Bearer ${tokens.accessToken}` },
      payload,
    });
    expect(missing.statusCode).toBe(403);

    const bogus = await context.fastify.inject({
      method: 'POST',
      url: '/v1/destinations',
      headers: {
        authorization: `Bearer ${tokens.accessToken}`,
        'x-step-up-token': 'bogus',
      },
      payload,
    });
    expect(bogus.statusCode).toBe(403);

    expect((await api('POST', '/destinations', payload, tokens.accessToken)).status).toBe(201);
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
    await onboard();
    const original = refreshCookie();
    expect(original).toBeTruthy();

    const first = await api<{ data: { accessToken: string } }>('POST', '/auth/refresh');
    expect(first.status).toBe(200);
    expect(first.body.data.accessToken).toBeTruthy();
    const rotated = refreshCookie();
    expect(rotated).toBeTruthy();
    expect(rotated).not.toBe(original);

    // Replaying the pre-rotation cookie revokes the whole family.
    setRefreshCookie(original);
    expect((await api('POST', '/auth/refresh')).status).toBe(401);

    setRefreshCookie(rotated);
    expect((await api('POST', '/auth/refresh')).status).toBe(401);
  });

  it('rejects unknown refresh tokens', async () => {
    expect((await api('POST', '/auth/refresh', { refreshToken: 'unknown' })).status).toBe(401);
  });

  it('revokes the family on logout', async () => {
    await onboard();
    const cookie = refreshCookie();
    expect((await api('POST', '/auth/logout')).status).toBe(204);
    // The cookie is cleared, but replaying it must still fail server-side.
    setRefreshCookie(cookie);
    expect((await api('POST', '/auth/refresh')).status).toBe(401);
  });

  it('rate limits per IP address (S3)', async () => {
    for (let request = 0; request < 30; request += 1) {
      const response = await api('POST', '/auth/refresh', { refreshToken: 'unknown' });
      expect(response.status).toBe(401);
    }
    expect((await api('POST', '/auth/refresh', { refreshToken: 'unknown' })).status).toBe(429);
  });
});
