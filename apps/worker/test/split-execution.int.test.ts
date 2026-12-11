import type { PrismaClient } from '@prisma/client';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import type { WorkerDeps } from '../src/deps';
import { executeSplit } from '../src/split-executor';
import {
  buildTestDeps,
  createTestPrisma,
  resetDatabase,
  setScenario,
  startFakeProvider,
} from './worker-context';

let prisma: PrismaClient;
let fakeProvider: FastifyInstance;
let deps: WorkerDeps;

beforeAll(async () => {
  prisma = createTestPrisma();
  const started = await startFakeProvider();
  fakeProvider = started.fakeProvider;
  deps = buildTestDeps({
    prisma,
    baseUrl: started.baseUrl,
    getBalance: () => 100_000_000,
    now: () => new Date('2026-12-25T09:00:00Z'),
  });
}, 60_000);

afterAll(async () => {
  await prisma?.$disconnect();
  await fakeProvider?.close();
});

beforeEach(async () => {
  await resetDatabase(prisma, fakeProvider);
});

async function accountNet(code: string): Promise<bigint> {
  const account = await prisma.ledgerAccount.findUnique({ where: { code } });
  if (!account) {
    return 0n;
  }
  const entries = await prisma.ledgerEntry.findMany({ where: { accountId: account.id } });
  return entries.reduce((sum, entry) => sum + entry.amountKobo, 0n);
}

async function seedSplit(options: { walletFixed?: bigint; beneficiaryPercent?: number } = {}) {
  const user = await prisma.user.create({
    data: {
      email: 'split@example.test',
      phone: '+2348000000010',
      passwordHash: 'hash',
      status: 'active',
      kycStatus: 'verified',
    },
  });
  const wallet = await prisma.wallet.create({
    data: { userId: user.id, name: 'Savings', category: 'savings' },
  });
  const beneficiary = await prisma.beneficiary.create({
    data: {
      userId: user.id,
      name: 'Mother',
      category: 'family',
      bankCode: '058',
      accountNumberEnc: deps.encryption.encrypt('9876543210'),
      accountNumberHash: 'hash-split',
      accountName: 'MOTHER',
    },
  });

  if (options.walletFixed !== undefined) {
    await prisma.splitRule.create({
      data: {
        userId: user.id,
        name: 'Wallet rule',
        walletId: wallet.id,
        kind: 'fixed',
        value: options.walletFixed,
        priority: 1,
        status: 'active',
      },
    });
  }
  if (options.beneficiaryPercent !== undefined) {
    await prisma.splitRule.create({
      data: {
        userId: user.id,
        name: 'Beneficiary rule',
        beneficiaryId: beneficiary.id,
        kind: 'percent',
        value: options.beneficiaryPercent,
        priority: 2,
        status: 'active',
      },
    });
  }

  return { user, wallet, beneficiary };
}

describe('split execution (PRD v2 §6.6)', () => {
  it('executes rules and posts wallet and beneficiary movements', async () => {
    const { user, wallet, beneficiary } = await seedSplit({
      walletFixed: 20_000_000n,
      beneficiaryPercent: 1000,
    });

    const result = await executeSplit(deps, {
      userId: user.id,
      salaryKobo: 60_000_000,
      trigger: 'automatic',
    });
    expect(result.status).toBe('successful');
    expect(result.duplicate).toBe(false);

    const lines = await prisma.splitExecutionLine.findMany({
      where: { executionId: result.executionId },
    });
    expect(lines).toHaveLength(2);
    expect(lines.map((line) => line.allocatedKobo)).toEqual([20_000_000n, 6_000_000n]);

    expect(await accountNet(`ext:wallet:${wallet.id}`)).toBe(20_000_000n);
    expect(await accountNet(`ext:dest:${beneficiary.id}`)).toBe(6_000_000n);
    expect(await accountNet('provider:balance')).toBe(-26_000_000n);

    const stored = await prisma.beneficiary.findUniqueOrThrow({
      where: { id: beneficiary.id },
    });
    expect(stored.providerRecipientCode).toBeTruthy();

    const execution = await prisma.splitExecution.findUniqueOrThrow({
      where: { id: result.executionId },
    });
    expect(execution.remainderKobo).toBe(34_000_000n);
  });

  it('skips rules that cannot be fully funded and keeps the remainder', async () => {
    const { user } = await seedSplit({ walletFixed: 10_000_000n, beneficiaryPercent: 10_000 });

    const result = await executeSplit(deps, {
      userId: user.id,
      salaryKobo: 60_000_000,
      trigger: 'automatic',
    });
    expect(result.status).toBe('partially_completed');

    const lines = await prisma.splitExecutionLine.findMany({
      where: { executionId: result.executionId },
      orderBy: { requestedKobo: 'asc' },
    });
    expect(lines.map((line) => line.status)).toEqual(['success', 'skipped_insufficient_funds']);
    expect(lines[1]?.availableKobo).toBe(50_000_000n);

    const execution = await prisma.splitExecution.findUniqueOrThrow({
      where: { id: result.executionId },
    });
    expect(execution.totalAllocatedKobo).toBe(10_000_000n);
    expect(execution.remainderKobo).toBe(50_000_000n);
  });

  it('is idempotent per cycle', async () => {
    const { user } = await seedSplit({ walletFixed: 5_000_000n });
    const plan = await prisma.plan.create({
      data: {
        userId: user.id,
        version: 1,
        status: 'active',
        paydayDay: 25,
        windowDays: 3,
        expectedKobo: 60_000_000n,
        keepMinimumKobo: 0n,
        cancelWindowMinutes: 0,
      },
    });
    const cycle = await prisma.cycle.create({
      data: {
        userId: user.id,
        planId: plan.id,
        period: new Date('2026-12-01'),
        status: 'paying',
        incomeKobo: 60_000_000n,
      },
    });

    const first = await executeSplit(deps, {
      userId: user.id,
      salaryKobo: 60_000_000,
      trigger: 'automatic',
      cycleId: cycle.id,
    });
    const second = await executeSplit(deps, {
      userId: user.id,
      salaryKobo: 60_000_000,
      trigger: 'automatic',
      cycleId: cycle.id,
    });

    expect(second.duplicate).toBe(true);
    expect(second.executionId).toBe(first.executionId);
    expect(await prisma.splitExecution.count()).toBe(1);
    expect(await prisma.ledgerTransaction.count()).toBe(1);
  });

  it('marks the execution partially completed when a transfer fails', async () => {
    await setScenario(fakeProvider, { transfer: 'failed' });
    const { user } = await seedSplit({ walletFixed: 5_000_000n, beneficiaryPercent: 1000 });

    const result = await executeSplit(deps, {
      userId: user.id,
      salaryKobo: 60_000_000,
      trigger: 'automatic',
    });
    expect(result.status).toBe('partially_completed');

    const failedLine = await prisma.splitExecutionLine.findFirstOrThrow({
      where: { executionId: result.executionId, walletId: null },
    });
    expect(failedLine.status).toBe('transfer_failed');
    expect(await accountNet('provider:balance')).toBe(-5_000_000n);
  });

  it('handles a user with no active rules', async () => {
    const { user } = await seedSplit();
    const result = await executeSplit(deps, {
      userId: user.id,
      salaryKobo: 60_000_000,
      trigger: 'manual',
    });
    expect(result.status).toBe('successful');

    const execution = await prisma.splitExecution.findUniqueOrThrow({
      where: { id: result.executionId },
    });
    expect(execution.remainderKobo).toBe(60_000_000n);
  });
});
