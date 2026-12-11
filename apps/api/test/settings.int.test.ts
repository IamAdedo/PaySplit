import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { api, CREDENTIALS, createTestContext, destroyTestContext, onboard } from './test-app';
import type { TestContext } from './test-app';

let context: TestContext;

beforeAll(async () => {
  context = await createTestContext();
}, 60_000);

afterAll(async () => {
  if (context) {
    await destroyTestContext(context);
  }
});

beforeEach(async () => {
  const { resetTestState } = await import('./test-app');
  await resetTestState(context);
});

describe('settings', () => {
  it('returns the profile, settings and salary account state', async () => {
    const tokens = await onboard(context.fastify);
    const response = await api<{
      data: {
        profile: { email: string; kycStatus: string };
        expectedSalaryDay: number | null;
        notifications: Record<string, unknown>;
        salaryAccount: unknown;
      };
    }>(context.fastify, 'GET', '/settings', undefined, tokens.accessToken);

    expect(response.status).toBe(200);
    expect(response.body.data.profile.email).toBe(CREDENTIALS.email);
    expect(response.body.data.expectedSalaryDay).toBeNull();
    expect(response.body.data.notifications).toEqual({});
    expect(response.body.data.salaryAccount).toBeNull();
  });

  it('updates and merges notification preferences', async () => {
    const tokens = await onboard(context.fastify);

    const first = await api<{ data: { notifications: Record<string, boolean> } }>(
      context.fastify,
      'PATCH',
      '/settings',
      { expectedSalaryDay: 25, notifications: { email: true } },
      tokens.accessToken,
    );
    expect(first.body.data.notifications).toEqual({ email: true });

    const second = await api<{ data: { notifications: Record<string, boolean> } }>(
      context.fastify,
      'PATCH',
      '/settings',
      { notifications: { inApp: false } },
      tokens.accessToken,
    );
    expect(second.body.data.notifications).toEqual({ email: true, inApp: false });

    const stored = await context.prisma.user.findUniqueOrThrow({
      where: { email: CREDENTIALS.email },
    });
    expect(stored.expectedSalaryDay).toBe(25);
    expect(stored.notificationPrefs).toEqual({ email: true, inApp: false });
  });

  it('validates values and rejects a duplicate phone', async () => {
    const tokens = await onboard(context.fastify);

    expect(
      (
        await api(
          context.fastify,
          'PATCH',
          '/settings',
          { expectedSalaryDay: 32 },
          tokens.accessToken,
        )
      ).status,
    ).toBe(400);

    await context.prisma.user.create({
      data: {
        email: 'other@example.test',
        phone: '+2348099999999',
        passwordHash: 'hash',
        status: 'active',
        kycStatus: 'verified',
      },
    });
    expect(
      (
        await api(
          context.fastify,
          'PATCH',
          '/settings',
          { phone: '+2348099999999' },
          tokens.accessToken,
        )
      ).status,
    ).toBe(409);

    expect((await api(context.fastify, 'GET', '/settings')).status).toBe(401);
  });
});
