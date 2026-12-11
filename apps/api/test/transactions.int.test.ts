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

type Seeded = {
  accessToken: string;
  payinId: string;
  walletLineId: string;
  movementId: string;
};

async function seedTransactions(): Promise<Seeded> {
  const tokens = await onboard(context.fastify);
  const user = await context.prisma.user.findUniqueOrThrow({
    where: { email: CREDENTIALS.email },
  });
  sequence += 1;
  const admin = await context.prisma.adminUser.create({
    data: { email: `admin-${Date.now()}-${sequence}@example.test`, role: 'admin' },
  });
  const wallet = await context.prisma.wallet.create({
    data: { userId: user.id, name: 'Savings', category: 'savings' },
  });

  const payin = await context.prisma.adminSalaryPayin.create({
    data: {
      adminId: admin.id,
      userId: user.id,
      amountKobo: 60_000_000n,
      reference: `pyin_${sequence}`,
      status: 'confirmed',
      createdAt: new Date('2026-12-01T09:00:00Z'),
    },
  });
  const execution = await context.prisma.splitExecution.create({
    data: {
      userId: user.id,
      trigger: 'automatic',
      salaryKobo: 60_000_000n,
      availableKobo: 60_000_000n,
      totalAllocatedKobo: 20_000_000n,
      remainderKobo: 40_000_000n,
      status: 'successful',
    },
  });
  const line = await context.prisma.splitExecutionLine.create({
    data: {
      executionId: execution.id,
      walletId: wallet.id,
      requestedKobo: 20_000_000n,
      allocatedKobo: 20_000_000n,
      availableKobo: 60_000_000n,
      status: 'success',
      createdAt: new Date('2026-12-02T09:00:00Z'),
    },
  });
  const movement = await context.prisma.walletMovement.create({
    data: {
      walletId: wallet.id,
      userId: user.id,
      amountKobo: 5_000_000n,
      direction: 'to_salary',
      reference: `mov_${sequence}`,
      status: 'success',
      createdAt: new Date('2026-12-03T09:00:00Z'),
    },
  });

  return {
    accessToken: tokens.accessToken,
    payinId: payin.id,
    walletLineId: line.id,
    movementId: movement.id,
  };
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

describe('transactions (PRD v2 FR-22, FR-23)', () => {
  it('lists the unified feed newest first with type filters', async () => {
    const seeded = await seedTransactions();

    const all = await api<{
      data: { items: Array<{ id: string; type: string }>; nextCursor: null };
    }>(context.fastify, 'GET', '/transactions', undefined, seeded.accessToken);
    expect(all.body.data.items.map((item) => item.id)).toEqual([
      seeded.movementId,
      seeded.walletLineId,
      seeded.payinId,
    ]);

    const filtered = await api<{ data: { items: Array<{ type: string }> } }>(
      context.fastify,
      'GET',
      '/transactions?type=salary_received',
      undefined,
      seeded.accessToken,
    );
    expect(filtered.body.data.items).toHaveLength(1);
    expect(filtered.body.data.items[0]?.type).toBe('salary_received');
  });

  it('paginates with a cursor and filters by date', async () => {
    const seeded = await seedTransactions();

    const first = await api<{ data: { items: unknown[]; nextCursor: string | null } }>(
      context.fastify,
      'GET',
      '/transactions?limit=2',
      undefined,
      seeded.accessToken,
    );
    expect(first.body.data.items).toHaveLength(2);
    expect(first.body.data.nextCursor).toBeTruthy();

    const second = await api<{ data: { items: unknown[]; nextCursor: string | null } }>(
      context.fastify,
      'GET',
      `/transactions?limit=2&cursor=${encodeURIComponent(first.body.data.nextCursor!)}`,
      undefined,
      seeded.accessToken,
    );
    expect(second.body.data.items).toHaveLength(1);
    expect(second.body.data.nextCursor).toBeNull();

    const from = encodeURIComponent('2026-12-04T00:00:00.000Z');
    const empty = await api<{ data: { items: unknown[] } }>(
      context.fastify,
      'GET',
      `/transactions?from=${from}`,
      undefined,
      seeded.accessToken,
    );
    expect(empty.body.data.items).toHaveLength(0);
  });

  it('serves detail, receipt and a CSV statement', async () => {
    const seeded = await seedTransactions();

    const detail = await api<{ data: { id: string; amountKobo: number; status: string } }>(
      context.fastify,
      'GET',
      `/transactions/${seeded.payinId}`,
      undefined,
      seeded.accessToken,
    );
    expect(detail.body.data).toMatchObject({ id: seeded.payinId, amountKobo: 60_000_000 });

    const receipt = await context.fastify.inject({
      method: 'GET',
      url: `/v1/transactions/${seeded.payinId}/receipt`,
      headers: { authorization: `Bearer ${seeded.accessToken}` },
    });
    expect(receipt.statusCode).toBe(200);
    expect(receipt.body).toContain('PaySplit - Transaction Receipt');
    expect(receipt.body).toContain('NGN 600,000.00');

    const csv = await context.fastify.inject({
      method: 'GET',
      url: '/v1/transactions/export.csv',
      headers: { authorization: `Bearer ${seeded.accessToken}` },
    });
    expect(csv.statusCode).toBe(200);
    const lines = csv.body.trim().split('\n');
    expect(lines[0]).toBe('id,type,description,reference,amount_kobo,status,created_at');
    expect(lines).toHaveLength(4);
  });

  it('enforces ownership, validation and authentication', async () => {
    const seeded = await seedTransactions();

    const otherTokens = await (async () => {
      const { signup, verifyOtp } = await import('./test-app');
      await signup(context.fastify, { email: 'other@example.test', phone: '+2348099999999' });
      return verifyOtp(context.fastify, 'other@example.test');
    })();
    expect(
      (
        await api(
          context.fastify,
          'GET',
          `/transactions/${seeded.payinId}`,
          undefined,
          otherTokens.accessToken,
        )
      ).status,
    ).toBe(404);

    expect(
      (
        await api(
          context.fastify,
          'GET',
          '/transactions?from=not-a-date',
          undefined,
          seeded.accessToken,
        )
      ).status,
    ).toBe(400);

    expect((await api(context.fastify, 'GET', '/transactions')).status).toBe(401);
  });
});
