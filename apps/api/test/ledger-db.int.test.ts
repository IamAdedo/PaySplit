import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ?? 'postgresql://paysplit:paysplit@localhost:5432/paysplit_test';

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: TEST_DATABASE_URL }),
});

const TABLES = [
  'ledger_entries',
  'ledger_transactions',
  'ledger_accounts',
  'payouts',
  'debits',
  'cycle_lines',
  'cycles',
  'rules',
  'plans',
  'destinations',
  'income_events',
  'income_sources',
  'mandates',
  'bank_links',
  'provider_events',
  'idempotency_keys',
  'notifications',
  'detection_log',
  'audit_log',
  'admin_users',
  'users',
];

let counter = 0;
function unique(prefix: string): string {
  counter += 1;
  return `${prefix}-${Date.now()}-${counter}`;
}

async function createUser() {
  const suffix = unique('user');
  return prisma.user.create({
    data: {
      email: `${suffix}@example.test`,
      phone: `+234-${suffix}`,
      passwordHash: 'argon2id-hash',
      status: 'active',
      kycStatus: 'verified',
    },
  });
}

async function createPlan(userId: string, version = 1, status = 'draft') {
  return prisma.plan.create({
    data: {
      userId,
      version,
      status,
      paydayDay: 25,
      windowDays: 3,
      expectedKobo: 60_000_000n,
      keepMinimumKobo: 0n,
      cancelWindowMinutes: 30,
    },
  });
}

async function createCycle(userId: string, planId: string, period = new Date('2026-12-01')) {
  return prisma.cycle.create({
    data: { userId, planId, period, status: 'awaiting_income', incomeKobo: 0n },
  });
}

async function createDestination(userId: string) {
  const suffix = unique('dest');
  return prisma.destination.create({
    data: {
      userId,
      kind: 'person',
      label: suffix,
      bankCode: '058',
      accountNumberEnc: `enc-${suffix}`,
      accountNumberHash: `hash-${suffix}`,
      accountName: 'Test Recipient',
    },
  });
}

async function createLedgerAccounts() {
  const suffix = unique('acct');
  const debit = await prisma.ledgerAccount.create({
    data: { code: `provider:balance:${suffix}`, kind: 'asset' },
  });
  const credit = await prisma.ledgerAccount.create({
    data: { code: `ext:user_bank:${suffix}`, kind: 'asset' },
  });
  return { debit, credit };
}

async function postTransaction(
  entries: Array<{ accountId: string; amountKobo: bigint }>,
  idempotencyKey = unique('idem'),
): Promise<string> {
  return prisma.$transaction(async (tx) => {
    const transaction = await tx.ledgerTransaction.create({
      data: { kind: 'test', idempotencyKey },
    });
    for (const entry of entries) {
      await tx.ledgerEntry.create({
        data: {
          transactionId: transaction.id,
          accountId: entry.accountId,
          amountKobo: entry.amountKobo,
        },
      });
    }
    return transaction.id;
  });
}

beforeAll(async () => {
  await prisma.$queryRaw`SELECT 1`;
});

beforeEach(async () => {
  await prisma.$executeRawUnsafe(
    `TRUNCATE TABLE ${TABLES.map((table) => `"${table}"`).join(', ')} CASCADE`,
  );
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('ledger invariants', () => {
  it('accepts a balanced transaction', async () => {
    const { debit, credit } = await createLedgerAccounts();
    await expect(
      postTransaction([
        { accountId: debit.id, amountKobo: 1_000n },
        { accountId: credit.id, amountKobo: -1_000n },
      ]),
    ).resolves.toBeTypeOf('string');
  });

  it('rejects an unbalanced transaction at commit', async () => {
    const { debit, credit } = await createLedgerAccounts();
    await expect(
      postTransaction([
        { accountId: debit.id, amountKobo: 1_000n },
        { accountId: credit.id, amountKobo: -900n },
      ]),
    ).rejects.toThrow(/unbalanced ledger transaction/);
  });

  it('rejects deleting an entry from a balanced transaction', async () => {
    const { debit, credit } = await createLedgerAccounts();
    const transactionId = await postTransaction([
      { accountId: debit.id, amountKobo: 1_000n },
      { accountId: credit.id, amountKobo: -1_000n },
    ]);
    const entries = await prisma.ledgerEntry.findMany({ where: { transactionId } });
    await expect(prisma.ledgerEntry.delete({ where: { id: entries[0]!.id } })).rejects.toThrow();
  });

  it('rejects updating an entry amount in a balanced transaction', async () => {
    const { debit, credit } = await createLedgerAccounts();
    const transactionId = await postTransaction([
      { accountId: debit.id, amountKobo: 1_000n },
      { accountId: credit.id, amountKobo: -1_000n },
    ]);
    const entry = await prisma.ledgerEntry.findFirstOrThrow({
      where: { transactionId, amountKobo: 1_000n },
    });
    await expect(
      prisma.ledgerEntry.update({ where: { id: entry.id }, data: { amountKobo: 999n } }),
    ).rejects.toThrow();
  });

  it('rejects duplicate ledger idempotency keys', async () => {
    const key = unique('idem');
    await prisma.ledgerTransaction.create({ data: { kind: 'test', idempotencyKey: key } });
    await expect(
      prisma.ledgerTransaction.create({ data: { kind: 'test', idempotencyKey: key } }),
    ).rejects.toMatchObject({ code: 'P2002' });
  });
});

describe('provider event deduplication', () => {
  it('rejects a duplicate (provider, event_id) but allows the same event id elsewhere', async () => {
    const eventId = unique('evt');
    const base = {
      eventId,
      eventType: 'transfer.success',
      payload: { data: {} },
      signatureValid: true,
    };
    await prisma.providerEvent.create({ data: { ...base, provider: 'paystack' } });
    await expect(
      prisma.providerEvent.create({ data: { ...base, provider: 'paystack' } }),
    ).rejects.toMatchObject({ code: 'P2002' });
    await expect(
      prisma.providerEvent.create({ data: { ...base, provider: 'bankdata' } }),
    ).resolves.toBeDefined();
  });
});

describe('money-movement uniqueness', () => {
  it('allows only one cycle per (user, period)', async () => {
    const user = await createUser();
    const plan = await createPlan(user.id);
    const period = new Date('2026-12-01');
    await createCycle(user.id, plan.id, period);
    await expect(createCycle(user.id, plan.id, period)).rejects.toMatchObject({ code: 'P2002' });
    await expect(createCycle(user.id, plan.id, new Date('2027-01-01'))).resolves.toBeDefined();
  });

  it('allows only one debit per reference', async () => {
    const user = await createUser();
    const plan = await createPlan(user.id);
    const cycle = await createCycle(user.id, plan.id);
    const data = {
      cycleId: cycle.id,
      amountKobo: 1_000n,
      reference: unique('debit'),
      status: 'pending',
    };
    await prisma.debit.create({ data });
    await expect(prisma.debit.create({ data })).rejects.toMatchObject({ code: 'P2002' });
  });

  it('allows only one payout per reference', async () => {
    const user = await createUser();
    const destination = await createDestination(user.id);
    const plan = await createPlan(user.id);
    const rule = await prisma.rule.create({
      data: {
        planId: plan.id,
        destinationId: destination.id,
        kind: 'fixed',
        value: 10_000n,
        priority: 1,
        onShortfall: 'reduce',
      },
    });
    const cycle = await createCycle(user.id, plan.id);
    const cycleLine = await prisma.cycleLine.create({
      data: {
        cycleId: cycle.id,
        ruleId: rule.id,
        destinationId: destination.id,
        desiredKobo: 10_000n,
        payoutKobo: 10_000n,
        feeKobo: 0n,
        status: 'full',
      },
    });
    const data = {
      cycleId: cycle.id,
      cycleLineId: cycleLine.id,
      destinationId: destination.id,
      amountKobo: 10_000n,
      feeKobo: 0n,
      reference: unique('payout'),
      status: 'queued',
    };
    await prisma.payout.create({ data });
    await expect(prisma.payout.create({ data })).rejects.toMatchObject({ code: 'P2002' });
  });

  it('allows only one active plan per user', async () => {
    const user = await createUser();
    await createPlan(user.id, 1, 'active');
    await expect(createPlan(user.id, 2, 'active')).rejects.toMatchObject({ code: 'P2002' });
    await expect(createPlan(user.id, 3, 'draft')).resolves.toBeDefined();
  });

  it('allows only one rule per (plan, priority)', async () => {
    const user = await createUser();
    const destination = await createDestination(user.id);
    const plan = await createPlan(user.id);
    const data = {
      planId: plan.id,
      destinationId: destination.id,
      kind: 'fixed',
      value: 10_000n,
      priority: 1,
      onShortfall: 'reduce',
    };
    await prisma.rule.create({ data });
    await expect(prisma.rule.create({ data })).rejects.toMatchObject({ code: 'P2002' });
  });

  it('allows only one destination per (user, bank, account hash)', async () => {
    const user = await createUser();
    const destination = await createDestination(user.id);
    await expect(
      prisma.destination.create({
        data: {
          userId: user.id,
          kind: destination.kind,
          label: 'duplicate',
          bankCode: destination.bankCode,
          accountNumberEnc: 'other-enc',
          accountNumberHash: destination.accountNumberHash,
          accountName: destination.accountName,
        },
      }),
    ).rejects.toMatchObject({ code: 'P2002' });
  });
});
