import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import {
  api,
  createTestContext,
  destroyTestContext,
  onboard,
  resetTestState,
  signup,
  verifyOtp,
} from './test-app';
import type { TestContext } from './test-app';

let context: TestContext;
let sequence = 0;

async function seedIncomeEvent(
  status = 'pending_confirmation',
  narration = 'TRANSFER from ACME Corp',
): Promise<{ tokens: { accessToken: string }; eventId: string; userId: string }> {
  const tokens = await onboard(context.fastify);
  const user = await context.prisma.user.findUniqueOrThrow({
    where: { email: 'sola@example.test' },
  });
  sequence += 1;
  const event = await context.prisma.incomeEvent.create({
    data: {
      userId: user.id,
      sourceTxId: `tx-${Date.now()}-${sequence}`,
      amountKobo: 60_000_000n,
      narration,
      postedAt: new Date(),
      score: 0.7,
      tier: 'medium',
      status,
    },
  });
  return { tokens, eventId: event.id, userId: user.id };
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

describe('income events (F3)', () => {
  it('lists detected events, optionally filtered by status', async () => {
    const { tokens, userId } = await seedIncomeEvent();
    await context.prisma.incomeEvent.create({
      data: {
        userId,
        sourceTxId: `tx-ignored-${Date.now()}`,
        amountKobo: 1_000n,
        postedAt: new Date(),
        status: 'ignored',
      },
    });

    const all = await api<{ data: unknown[] }>(
      context.fastify,
      'GET',
      '/income-events',
      undefined,
      tokens.accessToken,
    );
    expect(all.body.data).toHaveLength(2);

    const pending = await api<{ data: Array<{ status: string }> }>(
      context.fastify,
      'GET',
      '/income-events?status=pending_confirmation',
      undefined,
      tokens.accessToken,
    );
    expect(pending.body.data).toHaveLength(1);
    expect(pending.body.data[0]?.status).toBe('pending_confirmation');
  });

  it('confirms an event and remembers the normalized payer fingerprint', async () => {
    const { tokens, eventId, userId } = await seedIncomeEvent();

    const response = await api<{ data: { status: string; amountKobo: number } }>(
      context.fastify,
      'POST',
      `/income-events/${eventId}/confirm`,
      {},
      tokens.accessToken,
    );
    expect(response.status).toBe(200);
    expect(response.body.data.status).toBe('confirmed');
    expect(response.body.data.amountKobo).toBe(60_000_000);

    const source = await context.prisma.incomeSource.findFirstOrThrow({ where: { userId } });
    expect(source.payerFingerprint).toBe('acme corp');
    expect(source.expectedKobo).toBe(60_000_000n);
    expect(source.confirmedAt).not.toBeNull();
  });

  it('accepts an explicit payer fingerprint', async () => {
    const { tokens, eventId, userId } = await seedIncomeEvent();

    await api(
      context.fastify,
      'POST',
      `/income-events/${eventId}/confirm`,
      { payerFingerprint: 'acme nigeria' },
      tokens.accessToken,
    );
    const source = await context.prisma.incomeSource.findFirstOrThrow({ where: { userId } });
    expect(source.payerFingerprint).toBe('acme nigeria');
  });

  it('rejects an event without creating a payer source', async () => {
    const { tokens, eventId, userId } = await seedIncomeEvent();

    const response = await api<{ data: { status: string } }>(
      context.fastify,
      'POST',
      `/income-events/${eventId}/reject`,
      undefined,
      tokens.accessToken,
    );
    expect(response.body.data.status).toBe('rejected');
    expect(await context.prisma.incomeSource.count({ where: { userId } })).toBe(0);
  });

  it('rejects confirming or rejecting an event that is not pending', async () => {
    const { tokens, eventId } = await seedIncomeEvent('confirmed');
    expect(
      (
        await api(
          context.fastify,
          'POST',
          `/income-events/${eventId}/confirm`,
          {},
          tokens.accessToken,
        )
      ).status,
    ).toBe(400);
    expect(
      (
        await api(
          context.fastify,
          'POST',
          `/income-events/${eventId}/reject`,
          undefined,
          tokens.accessToken,
        )
      ).status,
    ).toBe(400);
  });

  it('enforces ownership and authentication', async () => {
    const { eventId } = await seedIncomeEvent();

    await signup(context.fastify, { email: 'other@example.test', phone: '+2348099999999' });
    const otherTokens = await verifyOtp(context.fastify, 'other@example.test');
    expect(
      (
        await api(
          context.fastify,
          'POST',
          `/income-events/${eventId}/confirm`,
          {},
          otherTokens.accessToken,
        )
      ).status,
    ).toBe(404);

    expect((await api(context.fastify, 'GET', '/income-events')).status).toBe(401);
  });
});
