import type { PrismaClient } from '@prisma/client';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import type { WorkerDeps } from '../src/deps';
import { processPendingSalaryPayins } from '../src/payin-processor';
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

async function seedPayinContext() {
  const admin = await prisma.adminUser.create({
    data: { email: 'admin@example.test', role: 'admin' },
  });
  const user = await prisma.user.create({
    data: {
      email: 'payin@example.test',
      phone: '+2348000000011',
      passwordHash: 'hash',
      status: 'active',
      kycStatus: 'verified',
    },
  });
  await prisma.salaryAccount.create({
    data: { userId: user.id, provider: 'paystack', status: 'active' },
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
  const payin = await prisma.adminSalaryPayin.create({
    data: {
      adminId: admin.id,
      userId: user.id,
      amountKobo: 60_000_000n,
      reference: 'pyin_test_1',
      status: 'pending',
    },
  });
  return { user, wallet, payin };
}

describe('salary pay-in processing (PRD v2 §6.3, §6.6)', () => {
  it('confirms the pay-in, posts the salary receipt and executes the split', async () => {
    const { wallet, payin } = await seedPayinContext();

    expect(await processPendingSalaryPayins(deps)).toEqual({ processed: 1 });

    const updated = await prisma.adminSalaryPayin.findUniqueOrThrow({ where: { id: payin.id } });
    expect(updated.status).toBe('confirmed');
    expect(updated.providerRef).toBeTruthy();
    expect(updated.executionId).toBeTruthy();

    const execution = await prisma.splitExecution.findUniqueOrThrow({
      where: { id: updated.executionId! },
      include: { lines: true },
    });
    expect(execution.status).toBe('successful');
    expect(execution.lines).toHaveLength(1);

    expect(await accountNet('income:salary')).toBe(-60_000_000n);
    expect(await accountNet(`ext:wallet:${wallet.id}`)).toBe(20_000_000n);
    expect(await accountNet('provider:balance')).toBe(40_000_000n);

    const recorded = await fakeProvider.inject({ method: 'GET', url: '/__admin/payins' });
    expect((recorded.json() as { data: unknown[] }).data).toHaveLength(1);
  });

  it('never processes the same pay-in twice', async () => {
    await seedPayinContext();

    await processPendingSalaryPayins(deps);
    expect(await processPendingSalaryPayins(deps)).toEqual({ processed: 0 });

    expect(await prisma.splitExecution.count()).toBe(1);
    expect(await prisma.ledgerTransaction.count({ where: { kind: 'salary_receipt' } })).toBe(1);
  });

  it('resumes a confirmed pay-in whose split never ran', async () => {
    const { payin } = await seedPayinContext();
    // Simulates a crash after confirmation (salary receipt already committed)
    // and before executeSplit.
    await prisma.adminSalaryPayin.update({
      where: { id: payin.id },
      data: { status: 'confirmed', providerRef: 'prov_resume' },
    });
    const provider = await prisma.ledgerAccount.upsert({
      where: { code: 'provider:balance' },
      update: {},
      create: { code: 'provider:balance', kind: 'asset' },
    });
    const income = await prisma.ledgerAccount.upsert({
      where: { code: 'income:salary' },
      update: {},
      create: { code: 'income:salary', kind: 'asset' },
    });
    await prisma.ledgerTransaction.create({
      data: {
        kind: 'salary_receipt',
        idempotencyKey: `payin:${payin.id}`,
        entries: {
          create: [
            { accountId: provider.id, amountKobo: 60_000_000n },
            { accountId: income.id, amountKobo: -60_000_000n },
          ],
        },
      },
    });

    expect(await processPendingSalaryPayins(deps)).toEqual({ processed: 1 });
    const updated = await prisma.adminSalaryPayin.findUniqueOrThrow({ where: { id: payin.id } });
    expect(updated.executionId).toBeTruthy();
    expect(await prisma.splitExecution.count()).toBe(1);
  });

  it('honours the global kill switch', async () => {
    await seedPayinContext();
    await prisma.systemSetting.create({ data: { key: 'kill_switch', value: true } });

    expect(await processPendingSalaryPayins(deps)).toEqual({ processed: 0 });
    expect(await prisma.splitExecution.count()).toBe(0);
  });
});
