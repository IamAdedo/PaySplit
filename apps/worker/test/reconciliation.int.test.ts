import type { PrismaClient } from '@prisma/client';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import type { WorkerDeps } from '../src/deps';
import { reconcileDaily } from '../src/reconciliation';
import { executeDueCycles, scheduleDueCycles } from '../src/scheduler';
import {
  buildTestDeps,
  createTestPrisma,
  resetDatabase,
  seedPlan,
  setScenario,
  startFakeProvider,
} from './worker-context';

let prisma: PrismaClient;
let fakeProvider: FastifyInstance;
let deps: WorkerDeps;
let balance = 100_000_000;
let now = new Date('2026-12-25T09:00:00Z');

beforeAll(async () => {
  prisma = createTestPrisma();
  const started = await startFakeProvider();
  fakeProvider = started.fakeProvider;
  deps = buildTestDeps({
    prisma,
    baseUrl: started.baseUrl,
    getBalance: () => balance,
    now: () => now,
  });
}, 60_000);

afterAll(async () => {
  await prisma?.$disconnect();
  await fakeProvider?.close();
});

beforeEach(async () => {
  balance = 100_000_000;
  now = new Date('2026-12-25T09:00:00Z');
  await resetDatabase(prisma, fakeProvider);
});

async function runCycleToCompletion(
  options: { transfer?: 'success' | 'pending' | 'failed' } = {},
): Promise<void> {
  if (options.transfer) {
    await setScenario(fakeProvider, { transfer: options.transfer });
  }
  await seedPlan(deps);
  await scheduleDueCycles(deps);
  await executeDueCycles(deps);
}

async function setTransferStatus(reference: string, status: string): Promise<void> {
  await fakeProvider.inject({
    method: 'POST',
    url: '/__admin/transfer/status',
    payload: { reference, status },
  });
}

describe('daily reconciliation (D7)', () => {
  it('reports no discrepancies for a healthy completed cycle', async () => {
    await runCycleToCompletion();
    const report = await reconcileDaily(deps);
    expect(report).toEqual({ payoutsChecked: 1, cyclesChecked: 1, discrepancies: 0 });
  });

  it('heals a payout the provider reports as successful while local is pending', async () => {
    await runCycleToCompletion({ transfer: 'pending' });
    const payout = await prisma.payout.findFirstOrThrow();
    expect(payout.status).toBe('pending');

    await setTransferStatus(payout.reference, 'success');
    const report = await reconcileDaily(deps);

    expect(report.discrepancies).toBe(1);
    expect((await prisma.payout.findFirstOrThrow()).status).toBe('success');
    expect(await prisma.auditLog.count({ where: { action: 'reconciliation.mismatch' } })).toBe(1);
  });

  it('handles a provider-side reversal of a successful payout', async () => {
    await runCycleToCompletion();
    const payout = await prisma.payout.findFirstOrThrow();
    expect(payout.status).toBe('success');

    await setTransferStatus(payout.reference, 'reversed');
    const report = await reconcileDaily(deps);

    expect(report.discrepancies).toBe(1);
    expect((await prisma.payout.findFirstOrThrow()).status).toBe('reversed');
    expect(await prisma.ledgerTransaction.count({ where: { kind: 'payout_reversal' } })).toBe(1);
    expect(await prisma.notification.count({ where: { template: 'payout_reversed' } })).toBe(1);
    expect(await prisma.auditLog.count({ where: { action: 'payout.reversed' } })).toBe(1);

    // A second reconciliation must not double-post the reversal.
    await reconcileDaily(deps);
    expect(await prisma.ledgerTransaction.count({ where: { kind: 'payout_reversal' } })).toBe(1);
  });

  it('flags a completed cycle whose provider balance is not cleared', async () => {
    await runCycleToCompletion();
    const cycle = await prisma.cycle.findFirstOrThrow();

    const provider = await prisma.ledgerAccount.upsert({
      where: { code: 'provider:balance' },
      update: {},
      create: { code: 'provider:balance', kind: 'asset' },
    });
    const userBank = await prisma.ledgerAccount.upsert({
      where: { code: 'ext:user_bank:manual' },
      update: {},
      create: { code: 'ext:user_bank:manual', kind: 'asset' },
    });
    await prisma.ledgerTransaction.create({
      data: {
        cycleId: cycle.id,
        kind: 'manual',
        idempotencyKey: 'manual-unbalanced-cycle',
        entries: {
          create: [
            { accountId: provider.id, amountKobo: 1_000n },
            { accountId: userBank.id, amountKobo: -1_000n },
          ],
        },
      },
    });

    const report = await reconcileDaily(deps);
    expect(report.discrepancies).toBe(1);
    expect(
      await prisma.auditLog.count({
        where: { action: 'reconciliation.mismatch', entity: 'cycle' },
      }),
    ).toBe(1);
  });
});
