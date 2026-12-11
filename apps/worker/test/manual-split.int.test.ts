import type { PrismaClient } from '@prisma/client';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import type { WorkerDeps } from '../src/deps';
import { processPendingManualSplits } from '../src/split-executor';
import {
  buildTestDeps,
  createTestPrisma,
  resetDatabase,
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

async function seedContext(options: { available?: bigint } = {}) {
  const admin = await prisma.adminUser.create({
    data: { email: 'admin@example.test', role: 'admin' },
  });
  const user = await prisma.user.create({
    data: {
      email: 'manual@example.test',
      phone: '+2348000000014',
      passwordHash: 'hash',
      status: 'active',
      kycStatus: 'verified',
    },
  });
  const wallet = await prisma.wallet.create({
    data: { userId: user.id, name: 'Savings', category: 'savings' },
  });
  await prisma.splitRule.create({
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
  if (options.available !== undefined) {
    await prisma.adminSalaryPayin.create({
      data: {
        adminId: admin.id,
        userId: user.id,
        amountKobo: options.available,
        reference: `pyin_seed_${Date.now()}`,
        status: 'confirmed',
      },
    });
  }
  const request = await prisma.splitExecution.create({
    data: {
      userId: user.id,
      trigger: 'manual',
      salaryKobo: 0n,
      availableKobo: 0n,
      totalAllocatedKobo: 0n,
      remainderKobo: 0n,
      status: 'pending',
    },
  });
  return { user, wallet, request };
}

describe('manual Run Now processing (PRD v2 §6.6)', () => {
  it('allocates the unallocated salary and credits the wallet', async () => {
    const { wallet, request } = await seedContext({ available: 60_000_000n });

    expect(await processPendingManualSplits(deps)).toEqual({ processed: 1 });

    const execution = await prisma.splitExecution.findUniqueOrThrow({
      where: { id: request.id },
      include: { lines: true },
    });
    expect(execution.status).toBe('successful');
    expect(execution.totalAllocatedKobo).toBe(20_000_000n);
    expect(execution.remainderKobo).toBe(40_000_000n);
    expect(execution.lines).toHaveLength(1);
    expect(await accountNet(`ext:wallet:${wallet.id}`)).toBe(20_000_000n);

    // Nothing left to process on the next tick.
    expect(await processPendingManualSplits(deps)).toEqual({ processed: 0 });
  });

  it('fails the request when no unallocated salary remains', async () => {
    const { request } = await seedContext();

    expect(await processPendingManualSplits(deps)).toEqual({ processed: 0 });
    expect(
      (await prisma.splitExecution.findUniqueOrThrow({ where: { id: request.id } })).status,
    ).toBe('failed');
  });

  it('does not re-allocate funds already assigned by earlier executions', async () => {
    const { request } = await seedContext({ available: 60_000_000n });
    await processPendingManualSplits(deps);

    const second = await prisma.splitExecution.create({
      data: {
        userId: request.userId,
        trigger: 'manual',
        salaryKobo: 0n,
        availableKobo: 0n,
        totalAllocatedKobo: 0n,
        remainderKobo: 0n,
        status: 'pending',
      },
    });
    await processPendingManualSplits(deps);

    const execution = await prisma.splitExecution.findUniqueOrThrow({ where: { id: second.id } });
    expect(execution.availableKobo).toBe(40_000_000n);
    expect(execution.totalAllocatedKobo).toBe(20_000_000n);
  });
});
