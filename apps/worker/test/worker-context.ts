import type { AddressInfo } from 'node:net';

import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import {
  HttpBankDataProvider,
  HttpEmailProvider,
  HttpPaymentProvider,
  HttpSmsProvider,
} from '@paysplit/providers';
import { FieldEncryption } from '@paysplit/shared';
import type { FastifyInstance } from 'fastify';

import { buildApp as buildFakeProvider } from '../../fake-provider/src/app';
import type { WorkerDeps } from '../src/deps';

export const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ?? 'postgresql://paysplit:paysplit@localhost:5432/paysplit_test';

export function createTestPrisma(): PrismaClient {
  return new PrismaClient({
    adapter: new PrismaPg({ connectionString: TEST_DATABASE_URL }),
  });
}

export async function startFakeProvider(): Promise<{
  fakeProvider: FastifyInstance;
  baseUrl: string;
}> {
  const fakeProvider = buildFakeProvider();
  await fakeProvider.listen({ port: 0, host: '127.0.0.1' });
  const address = fakeProvider.server.address() as AddressInfo;
  return { fakeProvider, baseUrl: `http://127.0.0.1:${address.port}` };
}

export function buildTestDeps(input: {
  prisma: PrismaClient;
  baseUrl: string;
  getBalance: () => number;
  now: () => Date;
}): WorkerDeps {
  return {
    prisma: input.prisma,
    payment: new HttpPaymentProvider({ baseUrl: input.baseUrl }),
    bankData: new HttpBankDataProvider({ baseUrl: input.baseUrl }),
    sms: new HttpSmsProvider({ baseUrl: input.baseUrl }),
    email: new HttpEmailProvider({ baseUrl: input.baseUrl }),
    encryption: new FieldEncryption('worker-test-key'),
    getBalance: async () => input.getBalance(),
    now: input.now,
    feeFor: () => 0,
    debitFeeKobo: 0,
    maxCycleDebitKobo: 1_000_000_000,
    maxRecipientPayoutKobo: 200_000_000,
  };
}

export async function resetDatabase(
  prisma: PrismaClient,
  fakeProvider: FastifyInstance,
): Promise<void> {
  await prisma.$executeRawUnsafe(
    'TRUNCATE TABLE "users", "provider_events", "idempotency_keys", "admin_users", "audit_log", "system_settings", "ledger_entries", "ledger_transactions", "ledger_accounts" CASCADE',
  );
  await fakeProvider.inject({ method: 'POST', url: '/__admin/reset' });
}

/** Sets a scenario on the fake provider. */
export async function setScenario(
  fakeProvider: FastifyInstance,
  payload: Record<string, unknown>,
): Promise<void> {
  await fakeProvider.inject({ method: 'POST', url: '/__admin/scenario', payload });
}

/** Credits the fake bank feed so the bank-data balance reflects a salary. */
export async function creditBankFeed(
  fakeProvider: FastifyInstance,
  amountKobo: number,
): Promise<void> {
  await fakeProvider.inject({
    method: 'POST',
    url: '/__admin/bank-feed/credits',
    payload: { amount_kobo: amountKobo },
  });
}

export async function seedPlan(
  deps: WorkerDeps,
  options: {
    rules?: Array<{ kind: 'percent' | 'fixed'; value: bigint; priority: number }>;
    cancelWindowMinutes?: number;
    expectedKobo?: bigint;
  } = {},
): Promise<{ userId: string; planId: string }> {
  const user = await deps.prisma.user.create({
    data: {
      email: 'sola@example.test',
      phone: '+2348012345678',
      passwordHash: 'hash',
      status: 'active',
      kycStatus: 'verified',
    },
  });
  const bankLink = await deps.prisma.bankLink.create({
    data: {
      userId: user.id,
      bankCode: '058',
      accountNumberEnc: deps.encryption.encrypt('0123456789'),
      accountName: 'SALARIED SOLA',
      providerCustomerRef: 'acc_demo',
      status: 'active',
    },
  });
  await deps.prisma.mandate.create({
    data: {
      bankLinkId: bankLink.id,
      provider: 'paystack',
      authorizationCodeEnc: deps.encryption.encrypt('mdt_test'),
      authEmail: user.email,
      status: 'active',
      authorizedAt: new Date('2026-12-01T00:00:00Z'),
      firstDebitAfter: new Date('2026-12-01T06:00:00Z'),
    },
  });
  const destination = await deps.prisma.destination.create({
    data: {
      userId: user.id,
      kind: 'person',
      label: 'Mother',
      bankCode: '058',
      accountNumberEnc: deps.encryption.encrypt('9876543210'),
      accountNumberHash: 'hash-1',
      accountName: 'MOTHER',
      confirmedAt: new Date('2026-12-01T00:00:00Z'),
    },
  });
  const plan = await deps.prisma.plan.create({
    data: {
      userId: user.id,
      version: 1,
      status: 'active',
      paydayDay: 25,
      windowDays: 3,
      expectedKobo: options.expectedKobo ?? 60_000_000n,
      keepMinimumKobo: 0n,
      cancelWindowMinutes: options.cancelWindowMinutes ?? 0,
      rules: {
        create: (options.rules ?? [{ kind: 'fixed', value: 10_000_000n, priority: 1 }]).map(
          (rule) => ({
            destinationId: destination.id,
            kind: rule.kind,
            value: rule.value,
            priority: rule.priority,
            onShortfall: 'reduce',
          }),
        ),
      },
    },
  });
  return { userId: user.id, planId: plan.id };
}

/** Seeds the global kill-switch setting without relying on generated model types. */
export async function setKillSwitch(prisma: PrismaClient, enabled: boolean): Promise<void> {
  await prisma.$executeRaw`
    INSERT INTO "system_settings" ("key", "value", "updated_at")
    VALUES ('kill_switch', ${JSON.stringify(enabled)}::jsonb, now())
    ON CONFLICT ("key") DO UPDATE SET "value" = ${JSON.stringify(enabled)}::jsonb, "updated_at" = now()
  `;
}

/** Net signed ledger balance per account id. */
export async function ledgerBalances(deps: WorkerDeps): Promise<Map<string, bigint>> {
  const entries = await deps.prisma.ledgerEntry.findMany();
  const balances = new Map<string, bigint>();
  for (const entry of entries) {
    balances.set(entry.accountId, (balances.get(entry.accountId) ?? 0n) + entry.amountKobo);
  }
  return balances;
}
