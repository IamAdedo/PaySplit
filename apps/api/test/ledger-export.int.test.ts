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

async function seedLedger(userId: string): Promise<void> {
  const plan = await context.prisma.plan.create({
    data: {
      userId,
      version: 1,
      status: 'active',
      paydayDay: 25,
      windowDays: 3,
      expectedKobo: 60_000_000n,
      keepMinimumKobo: 0n,
      cancelWindowMinutes: 30,
    },
  });
  const cycle = await context.prisma.cycle.create({
    data: {
      userId,
      planId: plan.id,
      period: new Date('2026-11-01'),
      status: 'completed',
      incomeKobo: 60_000_000n,
    },
  });
  const provider = await context.prisma.ledgerAccount.upsert({
    where: { code: 'provider:balance' },
    update: {},
    create: { code: 'provider:balance', kind: 'asset' },
  });
  const userBank = await context.prisma.ledgerAccount.create({
    data: { code: `ext:user_bank:export-${Date.now()}`, kind: 'asset' },
  });
  await context.prisma.ledgerTransaction.create({
    data: {
      cycleId: cycle.id,
      kind: 'direct_debit',
      idempotencyKey: `export-test-${Date.now()}`,
      entries: {
        create: [
          { accountId: provider.id, amountKobo: 60_000_000n },
          { accountId: userBank.id, amountKobo: -60_000_000n },
        ],
      },
    },
  });
}

async function onboardedUser(): Promise<{ accessToken: string; userId: string }> {
  const tokens = await onboard(context.fastify);
  const user = await context.prisma.user.findUniqueOrThrow({
    where: { email: CREDENTIALS.email },
  });
  return { accessToken: tokens.accessToken, userId: user.id };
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

describe('ledger CSV export (E3)', () => {
  it('exports ledger entries whose totals match the ledger', async () => {
    const { accessToken, userId } = await onboardedUser();
    await seedLedger(userId);

    const response = await context.fastify.inject({
      method: 'GET',
      url: '/v1/ledger/export.csv',
      headers: { authorization: `Bearer ${accessToken}` },
    });
    expect(response.statusCode).toBe(200);
    expect(response.headers['content-type']).toContain('text/csv');

    const lines = response.body.trim().split('\n');
    expect(lines[0]).toBe('transaction_id,posted_at,cycle_id,kind,account_code,amount_kobo');
    expect(lines).toHaveLength(3);
    const amounts = lines.slice(1).map((line) => BigInt(line.split(',')[5]!));
    expect(amounts.reduce((sum, amount) => sum + amount, 0n)).toBe(0n);
  });

  it('filters by date range', async () => {
    const { accessToken, userId } = await onboardedUser();
    await seedLedger(userId);

    const from = new Date(Date.now() + 60_000).toISOString();
    const response = await context.fastify.inject({
      method: 'GET',
      url: `/v1/ledger/export.csv?from=${encodeURIComponent(from)}`,
      headers: { authorization: `Bearer ${accessToken}` },
    });
    expect(response.statusCode).toBe(200);
    expect(response.body.trim().split('\n')).toHaveLength(1);
  });

  it('rejects invalid dates and requires authentication', async () => {
    const { accessToken } = await onboardedUser();

    const invalid = await context.fastify.inject({
      method: 'GET',
      url: '/v1/ledger/export.csv?from=not-a-date',
      headers: { authorization: `Bearer ${accessToken}` },
    });
    expect(invalid.statusCode).toBe(400);

    expect((await api(context.fastify, 'GET', '/ledger/export.csv')).status).toBe(401);
  });
});
