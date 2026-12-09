import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { createTestContext, destroyTestContext, resetTestState } from './test-app';
import type { TestContext } from './test-app';

let context: TestContext;
let sequence = 0;

async function seedUser(): Promise<string> {
  sequence += 1;
  const user = await context.prisma.user.create({
    data: {
      email: `v2-${sequence}@example.test`,
      phone: `+23480000000${String(sequence).padStart(2, '0')}`,
      passwordHash: 'hash',
      status: 'active',
      kycStatus: 'verified',
    },
  });
  return user.id;
}

async function seedWallet(userId: string): Promise<string> {
  sequence += 1;
  const wallet = await context.prisma.wallet.create({
    data: { userId, name: `Wallet ${sequence}`, category: 'savings' },
  });
  return wallet.id;
}

async function seedBeneficiary(userId: string): Promise<string> {
  sequence += 1;
  const beneficiary = await context.prisma.beneficiary.create({
    data: {
      userId,
      name: `Beneficiary ${sequence}`,
      category: 'family',
      bankCode: '058',
      accountNumberEnc: 'enc',
      accountNumberHash: `hash-${sequence}`,
      accountName: 'RECIPIENT NAME',
    },
  });
  return beneficiary.id;
}

function ruleData(userId: string, walletId?: string, beneficiaryId?: string) {
  return {
    userId,
    name: 'Rule',
    walletId: walletId ?? null,
    beneficiaryId: beneficiaryId ?? null,
    kind: 'fixed',
    value: 10_000n,
    priority: 1,
    status: 'draft',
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

describe('v2 schema guarantees', () => {
  it('allows exactly one rule destination (wallet XOR beneficiary)', async () => {
    const userId = await seedUser();
    const walletId = await seedWallet(userId);
    const beneficiaryId = await seedBeneficiary(userId);

    await expect(
      context.prisma.splitRule.create({ data: ruleData(userId, walletId) }),
    ).resolves.toBeDefined();
    await expect(
      context.prisma.splitRule.create({
        data: { ...ruleData(userId, undefined, beneficiaryId), priority: 2 },
      }),
    ).resolves.toBeDefined();

    await expect(
      context.prisma.splitRule.create({
        data: { ...ruleData(userId, walletId, beneficiaryId), priority: 3 },
      }),
    ).rejects.toThrow();
    await expect(
      context.prisma.splitRule.create({ data: { ...ruleData(userId), priority: 4 } }),
    ).rejects.toThrow();
  });

  it('allows at most one rule per wallet and per beneficiary', async () => {
    const userId = await seedUser();
    const walletId = await seedWallet(userId);
    const beneficiaryId = await seedBeneficiary(userId);

    await context.prisma.splitRule.create({ data: ruleData(userId, walletId) });
    await expect(
      context.prisma.splitRule.create({
        data: { ...ruleData(userId, walletId), priority: 2 },
      }),
    ).rejects.toMatchObject({ code: 'P2002' });

    await context.prisma.splitRule.create({
      data: { ...ruleData(userId, undefined, beneficiaryId), priority: 3 },
    });
    await expect(
      context.prisma.splitRule.create({
        data: { ...ruleData(userId, undefined, beneficiaryId), priority: 4 },
      }),
    ).rejects.toMatchObject({ code: 'P2002' });
  });

  it('allows one salary account per user', async () => {
    const userId = await seedUser();
    await context.prisma.salaryAccount.create({
      data: { userId, provider: 'paystack', status: 'active' },
    });
    await expect(
      context.prisma.salaryAccount.create({
        data: { userId, provider: 'paystack', status: 'pending' },
      }),
    ).rejects.toMatchObject({ code: 'P2002' });
  });

  it('keeps split execution line transfer references unique', async () => {
    const userId = await seedUser();
    const execution = await context.prisma.splitExecution.create({
      data: {
        userId,
        trigger: 'manual',
        salaryKobo: 60_000_000n,
        availableKobo: 60_000_000n,
        totalAllocatedKobo: 10_000n,
        remainderKobo: 59_990_000n,
        status: 'successful',
      },
    });
    await context.prisma.splitExecutionLine.create({
      data: {
        executionId: execution.id,
        requestedKobo: 10_000n,
        allocatedKobo: 10_000n,
        availableKobo: 60_000_000n,
        status: 'success',
        transferReference: 'trf-unique-1',
      },
    });
    await expect(
      context.prisma.splitExecutionLine.create({
        data: {
          executionId: execution.id,
          requestedKobo: 10_000n,
          allocatedKobo: 10_000n,
          availableKobo: 59_990_000n,
          status: 'success',
          transferReference: 'trf-unique-1',
        },
      }),
    ).rejects.toMatchObject({ code: 'P2002' });
  });
});
