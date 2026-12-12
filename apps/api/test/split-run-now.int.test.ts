import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import {
  api,
  CREDENTIALS,
  createTestContext,
  destroyTestContext,
  onboard,
  resetTestState,
} from './test-app';
import type { TestContext } from './test-app';

let context: TestContext;
let sequence = 0;

async function seedUser(options: { fundKobo?: number; withRule?: boolean } = {}) {
  const tokens = await onboard(context.fastify);
  const user = await context.prisma.user.findUniqueOrThrow({
    where: { email: CREDENTIALS.email },
  });
  const admin = await context.prisma.adminUser.create({
    data: { email: `admin-${Date.now()}-${sequence++}@example.test`, role: 'admin' },
  });
  const wallet = await context.prisma.wallet.create({
    data: { userId: user.id, name: 'Savings', category: 'savings' },
  });
  if (options.withRule !== false) {
    await context.prisma.splitRule.create({
      data: {
        userId: user.id,
        name: 'Savings rule',
        walletId: wallet.id,
        kind: 'fixed',
        value: 20_000_000n,
        priority: 1,
        status: 'active',
      },
    });
  }
  if (options.fundKobo !== undefined) {
    await context.prisma.adminSalaryPayin.create({
      data: {
        adminId: admin.id,
        userId: user.id,
        amountKobo: BigInt(options.fundKobo),
        reference: `pyin_${Date.now()}_${sequence++}`,
        status: 'confirmed',
      },
    });
  }
  return { tokens, user, wallet };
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

describe('Run Now v2 (PRD v2 §6.6)', () => {
  it('previews the allocation against unallocated funds and queues the request', async () => {
    const { tokens } = await seedUser({ fundKobo: 60_000_000 });

    const preview = await api<{
      data: {
        availableKobo: number;
        allocation: {
          totalAllocatedKobo: number;
          remainderKobo: number;
          lines: Array<{ requestedKobo: number; status: string }>;
        };
      };
    }>(context.fastify, 'POST', '/split/run-now/preview', undefined, tokens.accessToken);
    expect(preview.status).toBe(200);
    expect(preview.body.data.availableKobo).toBe(60_000_000);
    expect(preview.body.data.allocation.totalAllocatedKobo).toBe(20_000_000);
    expect(preview.body.data.allocation.remainderKobo).toBe(40_000_000);
    expect(preview.body.data.allocation.lines[0]?.status).toBe('success');

    const request = await api<{ data: { executionId: string; status: string } }>(
      context.fastify,
      'POST',
      '/split/run-now',
      undefined,
      tokens.accessToken,
      { 'idempotency-key': 'run-now-key-1' },
    );
    expect(request.status).toBe(200);
    expect(request.body.data.status).toBe('pending');

    const stored = await context.prisma.splitExecution.findUniqueOrThrow({
      where: { id: request.body.data.executionId },
    });
    expect(stored.trigger).toBe('manual');
    expect(stored.availableKobo).toBe(60_000_000n);
  });

  it('rejects when there are no active rules', async () => {
    const { tokens } = await seedUser({ fundKobo: 60_000_000, withRule: false });
    expect(
      (await api(context.fastify, 'POST', '/split/run-now/preview', undefined, tokens.accessToken))
        .status,
    ).toBe(400);
  });

  it('rejects when there is no unallocated salary', async () => {
    const { tokens } = await seedUser();
    expect(
      (
        await api(context.fastify, 'POST', '/split/run-now', undefined, tokens.accessToken, {
          'idempotency-key': 'run-now-key-empty',
        })
      ).status,
    ).toBe(400);
  });

  it('requires a valid Idempotency-Key', async () => {
    const { tokens } = await seedUser({ fundKobo: 60_000_000 });

    expect(
      (await api(context.fastify, 'POST', '/split/run-now', undefined, tokens.accessToken)).status,
    ).toBe(400);

    expect(
      (
        await api(context.fastify, 'POST', '/split/run-now', undefined, tokens.accessToken, {
          'idempotency-key': 'short',
        })
      ).status,
    ).toBe(400);
  });

  it('replays the original response for a repeated Idempotency-Key', async () => {
    const { tokens, user } = await seedUser({ fundKobo: 60_000_000 });
    const headers = { 'idempotency-key': 'run-now-key-replay' };

    const first = await api<{ data: { executionId: string } }>(
      context.fastify,
      'POST',
      '/split/run-now',
      undefined,
      tokens.accessToken,
      headers,
    );
    const second = await api<{ data: { executionId: string } }>(
      context.fastify,
      'POST',
      '/split/run-now',
      undefined,
      tokens.accessToken,
      headers,
    );

    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(second.body.data.executionId).toBe(first.body.data.executionId);
    expect(await context.prisma.splitExecution.count({ where: { userId: user.id } })).toBe(1);
  });

  it('requires authentication', async () => {
    expect((await api(context.fastify, 'POST', '/split/run-now/preview')).status).toBe(401);
  });
});
