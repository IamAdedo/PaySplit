import type { PrismaClient } from '@prisma/client';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { executeCycle } from '../src/executor';
import { processFailedPayouts } from '../src/retry';
import { executeDueCycles, scheduleDueCycles } from '../src/scheduler';
import {
  buildTestDeps,
  createTestPrisma,
  ledgerBalances,
  resetDatabase,
  seedPlan,
  setKillSwitch,
  setScenario,
  startFakeProvider,
} from './worker-context';
import type { WorkerDeps } from '../src/deps';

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

describe('payday scheduler (D1)', () => {
  it('creates one cycle per user per period and plans it', async () => {
    await seedPlan(deps);
    expect(await scheduleDueCycles(deps)).toEqual({ created: 1, planned: 1 });

    const cycle = await prisma.cycle.findFirstOrThrow();
    expect(cycle.status).toBe('cancel_window');
    expect(cycle.totalDebitKobo).toBe(10_000_000n);

    const lines = await prisma.cycleLine.findMany({ where: { cycleId: cycle.id } });
    expect(lines).toHaveLength(1);
    expect(lines[0]?.payoutKobo).toBe(10_000_000n);

    expect(await scheduleDueCycles(deps)).toEqual({ created: 0, planned: 0 });
    expect(await prisma.cycle.count()).toBe(1);
  });

  it('skips users without an active mandate', async () => {
    await seedPlan(deps);
    await prisma.mandate.updateMany({ data: { status: 'pending_authorization' } });
    expect(await scheduleDueCycles(deps)).toEqual({ created: 0, planned: 0 });
    expect(await prisma.cycle.count()).toBe(0);
  });

  it('skips users before the first-debit delay has elapsed', async () => {
    await seedPlan(deps);
    await prisma.mandate.updateMany({
      data: { firstDebitAfter: new Date('2026-12-30T00:00:00Z') },
    });
    expect(await scheduleDueCycles(deps)).toEqual({ created: 0, planned: 0 });
  });

  it('only runs inside the payday window', async () => {
    await seedPlan(deps);
    now = new Date('2026-12-30T09:00:00Z'); // payday 25 + window 3
    expect(await scheduleDueCycles(deps)).toEqual({ created: 0, planned: 0 });

    now = new Date('2026-12-27T09:00:00Z');
    expect(await scheduleDueCycles(deps)).toEqual({ created: 1, planned: 1 });
  });

  it('records a Layer-1 income event when planning', async () => {
    await seedPlan(deps);
    await scheduleDueCycles(deps);

    const cycle = await prisma.cycle.findFirstOrThrow();
    expect(cycle.incomeEventId).not.toBeNull();
    const incomeEvent = await prisma.incomeEvent.findUniqueOrThrow({
      where: { id: cycle.incomeEventId! },
    });
    expect(incomeEvent.tier).toBe('payday');
    expect(incomeEvent.status).toBe('confirmed');
    expect(incomeEvent.amountKobo).toBe(60_000_000n);
  });
});

describe('cycle executor (D3, D4)', () => {
  it('runs a full cycle: debit, payout, ledger settlement', async () => {
    const { userId } = await seedPlan(deps);
    await scheduleDueCycles(deps);
    await executeDueCycles(deps);

    const cycle = await prisma.cycle.findFirstOrThrow({ where: { userId } });
    expect(cycle.status).toBe('completed');
    expect(cycle.completedAt).not.toBeNull();

    const debit = await prisma.debit.findFirstOrThrow({ where: { cycleId: cycle.id } });
    expect(debit.status).toBe('success');
    expect(debit.amountKobo).toBe(10_000_000n);

    const payouts = await prisma.payout.findMany({ where: { cycleId: cycle.id } });
    expect(payouts).toHaveLength(1);
    expect(payouts[0]?.status).toBe('success');

    const providerAccount = await prisma.ledgerAccount.findUniqueOrThrow({
      where: { code: 'provider:balance' },
    });
    const balances = await ledgerBalances(deps);
    expect(balances.get(providerAccount.id) ?? 0n).toBe(0n);
  });

  it('is idempotent when re-run (crash resume)', async () => {
    const { userId } = await seedPlan(deps);
    await scheduleDueCycles(deps);
    await executeDueCycles(deps);

    const cycle = await prisma.cycle.findFirstOrThrow({ where: { userId } });
    await executeCycle(deps, cycle.id);
    await executeDueCycles(deps);

    expect(await prisma.debit.count()).toBe(1);
    expect(await prisma.payout.count()).toBe(1);
    expect(await prisma.ledgerTransaction.count()).toBe(2);
  });

  it('returns to awaiting income when the balance is insufficient', async () => {
    balance = 0;
    const { userId } = await seedPlan(deps);
    await scheduleDueCycles(deps);
    await executeDueCycles(deps);

    const cycle = await prisma.cycle.findFirstOrThrow({ where: { userId } });
    expect(cycle.status).toBe('awaiting_income');
    expect(await prisma.debit.count()).toBe(0);
  });

  it('waits for the cancel window before debiting', async () => {
    const { userId } = await seedPlan(deps, { cancelWindowMinutes: 30 });
    await scheduleDueCycles(deps);

    let cycle = await prisma.cycle.findFirstOrThrow({ where: { userId } });
    expect(cycle.status).toBe('cancel_window');
    await executeDueCycles(deps);
    expect(await prisma.debit.count()).toBe(0);

    now = new Date(now.getTime() + 31 * 60_000);
    await executeDueCycles(deps);
    cycle = await prisma.cycle.findFirstOrThrow({ where: { userId } });
    expect(cycle.status).toBe('completed');
    expect(await prisma.debit.count()).toBe(1);
  });

  it('completes a cycle with nothing to pay out', async () => {
    const { userId } = await seedPlan(deps, {
      rules: [{ kind: 'fixed', value: 9_999n, priority: 1 }],
    });
    await scheduleDueCycles(deps);
    await executeDueCycles(deps);

    const cycle = await prisma.cycle.findFirstOrThrow({ where: { userId } });
    expect(cycle.status).toBe('completed');
    expect(cycle.totalDebitKobo).toBe(0n);
    expect(await prisma.debit.count()).toBe(0);
  });

  it('fails the cycle after exhausting charge retries with one persisted reference', async () => {
    await setScenario(fakeProvider, { charge: 'declined' });
    const { userId } = await seedPlan(deps);
    await scheduleDueCycles(deps);
    await executeDueCycles(deps);

    const cycle = await prisma.cycle.findFirstOrThrow({ where: { userId } });
    expect(cycle.status).toBe('failed');

    const debit = await prisma.debit.findFirstOrThrow({ where: { cycleId: cycle.id } });
    expect(debit.status).toBe('failed');
    expect(debit.attempts).toBe(3);
    expect(debit.reference).toMatch(/^dbt_/);
  });
});

describe('payout recovery (D5)', () => {
  it('retries a failed payout with the same reference', async () => {
    await setScenario(fakeProvider, { transfer: 'failed' });
    await seedPlan(deps);
    await scheduleDueCycles(deps);
    await executeDueCycles(deps);

    let payout = await prisma.payout.findFirstOrThrow();
    expect(payout.status).toBe('failed_retryable');
    const reference = payout.reference;

    await setScenario(fakeProvider, { transfer: 'success' });
    await processFailedPayouts(deps);

    payout = await prisma.payout.findFirstOrThrow();
    expect(payout.status).toBe('success');
    expect(payout.reference).toBe(reference);
  });

  it('refunds a payout after the 24h retry window and settles the cycle', async () => {
    await setScenario(fakeProvider, { transfer: 'failed' });
    await seedPlan(deps);
    await scheduleDueCycles(deps);
    await executeDueCycles(deps);

    const payout = await prisma.payout.findFirstOrThrow();
    expect(payout.status).toBe('failed_retryable');
    await prisma.payout.update({
      where: { id: payout.id },
      data: { firstAttemptAt: new Date(now.getTime() - 25 * 60 * 60 * 1000) },
    });

    await setScenario(fakeProvider, { transfer: 'success' });
    await processFailedPayouts(deps);

    const refunded = await prisma.payout.findFirstOrThrow();
    expect(refunded.status).toBe('refunded');

    const cycle = await prisma.cycle.findFirstOrThrow();
    expect(cycle.status).toBe('completed_with_issues');

    const refundPosting = await prisma.ledgerTransaction.findFirst({
      where: { kind: 'payout_refund' },
    });
    expect(refundPosting).not.toBeNull();
  });

  it('reconciles a pending payout through transfer verification', async () => {
    await setScenario(fakeProvider, { transfer: 'pending' });
    await seedPlan(deps);
    await scheduleDueCycles(deps);
    await executeDueCycles(deps);

    let payout = await prisma.payout.findFirstOrThrow();
    expect(payout.status).toBe('pending');

    await setScenario(fakeProvider, { transfer: 'success' });
    await fakeProvider.inject({
      method: 'POST',
      url: '/__admin/transfer/status',
      payload: { reference: payout.reference, status: 'success' },
    });
    await processFailedPayouts(deps);

    payout = await prisma.payout.findFirstOrThrow();
    expect(payout.status).toBe('success');
  });
});

describe('money-movement caps (S7)', () => {
  it('cancels a cycle that exceeds the per-cycle debit cap', async () => {
    await seedPlan(deps, {
      expectedKobo: 10_000_000_000n,
      rules: [{ kind: 'fixed', value: 5_000_000_000n, priority: 1 }],
    });
    await scheduleDueCycles(deps);
    await executeDueCycles(deps);

    const cycle = await prisma.cycle.findFirstOrThrow();
    expect(cycle.status).toBe('canceled');
    expect(await prisma.debit.count()).toBe(0);
    expect(await prisma.auditLog.count({ where: { action: 'cycle.limit_exceeded' } })).toBe(1);
  });

  it('cancels a cycle when one recipient exceeds the per-recipient cap', async () => {
    await seedPlan(deps, {
      expectedKobo: 1_000_000_000n,
      rules: [{ kind: 'fixed', value: 300_000_000n, priority: 1 }],
    });
    await scheduleDueCycles(deps);
    await executeDueCycles(deps);

    const cycle = await prisma.cycle.findFirstOrThrow();
    expect(cycle.status).toBe('canceled');
    expect(await prisma.debit.count()).toBe(0);
  });
});

describe('kill switch (G3)', () => {
  it('stops scheduling and execution while enabled', async () => {
    await setKillSwitch(prisma, true);
    await seedPlan(deps);

    expect(await scheduleDueCycles(deps)).toEqual({ created: 0, planned: 0 });
    expect(await prisma.cycle.count()).toBe(0);

    await setKillSwitch(prisma, false);
    await scheduleDueCycles(deps);
    const cycle = await prisma.cycle.findFirstOrThrow();

    await setKillSwitch(prisma, true);
    expect(await executeDueCycles(deps)).toEqual({ executed: 0 });
    expect((await prisma.cycle.findUniqueOrThrow({ where: { id: cycle.id } })).status).toBe(
      'cancel_window',
    );
  });
});
