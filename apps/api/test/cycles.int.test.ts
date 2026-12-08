import { cyclePeriod } from '@paysplit/shared';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import {
  api,
  CREDENTIALS,
  createTestContext,
  destroyTestContext,
  onboard,
  resetTestState,
} from './test-app';
import type { TestContext, Tokens } from './test-app';

let context: TestContext;

async function seedCycleContext(options: { firstDebitAfter?: Date } = {}): Promise<{
  tokens: Tokens;
  userId: string;
  planId: string;
  bankLinkId: string;
}> {
  const tokens = await onboard(context.fastify);
  const user = await context.prisma.user.findUniqueOrThrow({
    where: { email: CREDENTIALS.email },
  });
  const link = await context.prisma.bankLink.create({
    data: {
      userId: user.id,
      bankCode: '058',
      accountNumberEnc: 'enc-account',
      accountName: 'SALARIED SOLA',
      status: 'active',
    },
  });
  await context.prisma.mandate.create({
    data: {
      bankLinkId: link.id,
      provider: 'paystack',
      authorizationCodeEnc: 'enc-reference',
      authEmail: user.email,
      status: 'active',
      authorizedAt: new Date('2026-01-01T00:00:00Z'),
      firstDebitAfter: options.firstDebitAfter ?? new Date('2026-01-01T06:00:00Z'),
    },
  });
  const plan = await context.prisma.plan.create({
    data: {
      userId: user.id,
      version: 1,
      status: 'active',
      paydayDay: 25,
      windowDays: 3,
      expectedKobo: 60_000_000n,
      keepMinimumKobo: 0n,
      cancelWindowMinutes: 30,
    },
  });
  return { tokens, userId: user.id, planId: plan.id, bankLinkId: link.id };
}

async function createCycle(
  userId: string,
  planId: string,
  status: string,
  period = cyclePeriod(new Date()),
): Promise<string> {
  const cycle = await context.prisma.cycle.create({
    data: {
      userId,
      planId,
      period,
      status,
      incomeKobo: 60_000_000n,
    },
  });
  return cycle.id;
}

beforeAll(async () => {
  context = await createTestContext();
}, 60_000);

afterAll(async () => {
  if (context) {
    await destroyTestContext(context);
  }
});

beforeEach(async () => {
  await resetTestState(context);
});

describe('run now (D6)', () => {
  it('creates the period cycle once', async () => {
    const { tokens } = await seedCycleContext();
    const first = await api<{ data: { cycleId: string; created: boolean } }>(
      context.fastify,
      'POST',
      '/cycles/run-now',
      { incomeKobo: 60_000_000 },
      tokens.accessToken,
    );
    expect(first.status).toBe(200);
    expect(first.body.data.created).toBe(true);

    const cycle = await context.prisma.cycle.findUniqueOrThrow({
      where: { id: first.body.data.cycleId },
    });
    expect(cycle.status).toBe('awaiting_income');
    expect(cycle.incomeKobo).toBe(60_000_000n);

    const second = await api<{ data: { cycleId: string; created: boolean } }>(
      context.fastify,
      'POST',
      '/cycles/run-now',
      {},
      tokens.accessToken,
    );
    expect(second.body.data).toEqual({ cycleId: first.body.data.cycleId, created: false });
  });

  it('applies the same guards as automatic runs', async () => {
    const { tokens, bankLinkId } = await seedCycleContext();

    await context.prisma.plan.updateMany({ data: { status: 'draft' } });
    expect(
      (await api(context.fastify, 'POST', '/cycles/run-now', {}, tokens.accessToken)).status,
    ).toBe(400);

    await context.prisma.plan.updateMany({ data: { status: 'active' } });
    await context.prisma.mandate.deleteMany();
    expect(
      (await api(context.fastify, 'POST', '/cycles/run-now', {}, tokens.accessToken)).status,
    ).toBe(400);

    await context.prisma.mandate.create({
      data: {
        bankLinkId,
        provider: 'paystack',
        authorizationCodeEnc: 'enc-reference',
        authEmail: CREDENTIALS.email,
        status: 'active',
        authorizedAt: new Date(),
        firstDebitAfter: new Date(Date.now() + 60 * 60 * 1000),
      },
    });
    expect(
      (await api(context.fastify, 'POST', '/cycles/run-now', {}, tokens.accessToken)).status,
    ).toBe(400);
  });
});

describe('cycle history (D6)', () => {
  it('lists cycles and returns details with ownership checks', async () => {
    const { tokens, userId, planId } = await seedCycleContext();
    const cycleId = await createCycle(userId, planId, 'completed');

    const list = await api<{ data: Array<{ id: string }> }>(
      context.fastify,
      'GET',
      '/cycles',
      undefined,
      tokens.accessToken,
    );
    expect(list.body.data.map((cycle) => cycle.id)).toEqual([cycleId]);

    const detail = await api<{ data: { id: string; lines: unknown[] } }>(
      context.fastify,
      'GET',
      `/cycles/${cycleId}`,
      undefined,
      tokens.accessToken,
    );
    expect(detail.status).toBe(200);
    expect(detail.body.data.lines).toEqual([]);

    const otherTokens = await (async () => {
      const { signup, verifyOtp } = await import('./test-app');
      await signup(context.fastify, { email: 'other@example.test', phone: '+2348099999999' });
      return verifyOtp(context.fastify, 'other@example.test');
    })();
    expect(
      (await api(context.fastify, 'GET', `/cycles/${cycleId}`, undefined, otherTokens.accessToken))
        .status,
    ).toBe(404);
  });
});

describe('cancel and skip (D6)', () => {
  it('cancels only during the cancel window', async () => {
    const { tokens, userId, planId } = await seedCycleContext();
    const cancelable = await createCycle(userId, planId, 'cancel_window');
    const canceled = await api<{ data: { status: string } }>(
      context.fastify,
      'POST',
      `/cycles/${cancelable}/cancel`,
      undefined,
      tokens.accessToken,
    );
    expect(canceled.status).toBe(200);
    expect(canceled.body.data.status).toBe('canceled');

    const awaiting = await createCycle(userId, planId, 'awaiting_income', new Date('2026-11-01'));
    expect(
      (
        await api(
          context.fastify,
          'POST',
          `/cycles/${awaiting}/cancel`,
          undefined,
          tokens.accessToken,
        )
      ).status,
    ).toBe(400);
  });

  it('skips the current cycle depending on its state', async () => {
    const { tokens, userId, planId } = await seedCycleContext();
    await createCycle(userId, planId, 'awaiting_income');
    const skipped = await api<{ data: { status: string } }>(
      context.fastify,
      'POST',
      '/cycles/skip',
      undefined,
      tokens.accessToken,
    );
    expect(skipped.body.data.status).toBe('skipped_no_income');

    await resetTestState(context);
    const second = await seedCycleContext();
    await createCycle(second.userId, second.planId, 'cancel_window');
    const canceled = await api<{ data: { status: string } }>(
      context.fastify,
      'POST',
      '/cycles/skip',
      undefined,
      second.tokens.accessToken,
    );
    expect(canceled.body.data.status).toBe('canceled');
  });

  it('rejects skipping a finished cycle or when no cycle exists', async () => {
    const { tokens, userId, planId } = await seedCycleContext();
    expect(
      (await api(context.fastify, 'POST', '/cycles/skip', undefined, tokens.accessToken)).status,
    ).toBe(400);

    await createCycle(userId, planId, 'completed');
    expect(
      (await api(context.fastify, 'POST', '/cycles/skip', undefined, tokens.accessToken)).status,
    ).toBe(400);
  });

  it('requires authentication', async () => {
    expect((await api(context.fastify, 'GET', '/cycles')).status).toBe(401);
  });
});
