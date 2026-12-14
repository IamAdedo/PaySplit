import type { PrismaClient } from '@prisma/client';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import type { WorkerDeps } from '../src/deps';
import { processPendingWalletMovements } from '../src/wallet-movement-processor';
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

async function seedMovement(amountKobo = 5_000_000n) {
  const user = await prisma.user.create({
    data: {
      email: 'movement@example.test',
      phone: '+2348000000015',
      passwordHash: 'hash',
      status: 'active',
      kycStatus: 'verified',
    },
  });
  const wallet = await prisma.wallet.create({
    data: { userId: user.id, name: 'Savings', category: 'savings' },
  });
  const provider = await prisma.ledgerAccount.upsert({
    where: { code: 'provider:balance' },
    update: {},
    create: { code: 'provider:balance', kind: 'asset' },
  });
  const walletAccount = await prisma.ledgerAccount.upsert({
    where: { code: `ext:wallet:${wallet.id}` },
    update: {},
    create: { code: `ext:wallet:${wallet.id}`, kind: 'asset' },
  });
  const fundingKobo = 10_000_000n;
  await prisma.ledgerTransaction.create({
    data: {
      kind: 'wallet_allocation',
      idempotencyKey: `seed:${wallet.id}`,
      entries: {
        create: [
          { accountId: walletAccount.id, amountKobo: fundingKobo },
          { accountId: provider.id, amountKobo: -fundingKobo },
        ],
      },
    },
  });
  const movement = await prisma.walletMovement.create({
    data: {
      walletId: wallet.id,
      userId: user.id,
      amountKobo,
      direction: 'to_salary',
      reference: `wmv_${Date.now()}`,
      status: 'pending',
    },
  });
  return { user, wallet, movement };
}

describe('wallet to salary movements (PRD v2 FR-11)', () => {
  it('posts the ledger entries and marks the movement successful', async () => {
    const { wallet, movement } = await seedMovement();

    expect(await processPendingWalletMovements(deps)).toEqual({ processed: 1 });

    const stored = await prisma.walletMovement.findUniqueOrThrow({
      where: { id: movement.id },
    });
    expect(stored.status).toBe('success');
    // Seeded with 10m, then 5m moved out.
    expect(await accountNet(`ext:wallet:${wallet.id}`)).toBe(5_000_000n);
    expect(await accountNet('provider:balance')).toBe(-5_000_000n);

    expect(await processPendingWalletMovements(deps)).toEqual({ processed: 0 });
    expect(await prisma.ledgerTransaction.count({ where: { kind: 'wallet_to_salary' } })).toBe(1);
  });

  it('marks the movement failed when the ledger posting fails', async () => {
    const { movement } = await seedMovement();
    // A pre-existing transaction with the same idempotency key makes the post fail.
    const provider = await prisma.ledgerAccount.findUniqueOrThrow({
      where: { code: 'provider:balance' },
    });
    const walletAccount = await prisma.ledgerAccount.create({
      data: { code: 'ext:wallet:collision', kind: 'asset' },
    });
    await prisma.ledgerTransaction.create({
      data: {
        kind: 'wallet_to_salary',
        idempotencyKey: `wallet-movement:${movement.id}`,
        entries: {
          create: [
            { accountId: provider.id, amountKobo: 1n },
            { accountId: walletAccount.id, amountKobo: -1n },
          ],
        },
      },
    });

    expect(await processPendingWalletMovements(deps)).toEqual({ processed: 0 });
    const stored = await prisma.walletMovement.findUniqueOrThrow({
      where: { id: movement.id },
    });
    expect(stored.status).toBe('failed');
  });
});
