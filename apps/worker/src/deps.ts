import type { PrismaClient } from '@prisma/client';
import {
  HttpBankDataProvider,
  HttpEmailProvider,
  HttpPaymentProvider,
  HttpSmsProvider,
} from '@paysplit/providers';
import type {
  BankDataProvider,
  EmailProvider,
  PaymentProvider,
  SmsProvider,
} from '@paysplit/providers';
import { FieldEncryption } from '@paysplit/shared';

import { createPrismaClient } from './prisma';

/** Real-time available balance of the user's salary account, in kobo. */
export type BalanceChecker = (userId: string) => Promise<number>;

export type WorkerDeps = {
  prisma: PrismaClient;
  payment: PaymentProvider;
  bankData: BankDataProvider;
  sms: SmsProvider;
  email: EmailProvider;
  encryption: FieldEncryption;
  getBalance: BalanceChecker;
  now: () => Date;
  /** Provider fee for one payout amount, in kobo. */
  feeFor: (amountKobo: number) => number;
  /** Provider fee for the single direct debit, in kobo. */
  debitFeeKobo: number;
};

/** Builds the worker dependencies from the environment. */
export function createWorkerDeps(env: NodeJS.ProcessEnv = process.env): WorkerDeps {
  const prisma = createPrismaClient(env.DATABASE_URL);
  const baseUrl = env.FAKE_PROVIDER_URL ?? 'http://localhost:4010';
  const bankData = new HttpBankDataProvider({ baseUrl });

  return {
    prisma,
    payment: new HttpPaymentProvider({ baseUrl }),
    bankData,
    sms: new HttpSmsProvider({ baseUrl }),
    email: new HttpEmailProvider({ baseUrl }),
    encryption: new FieldEncryption(env.FIELD_ENCRYPTION_KEY ?? ''),
    getBalance: async (userId) => {
      const link = await prisma.bankLink.findFirst({
        where: { userId, status: 'active' },
        orderBy: { createdAt: 'desc' },
      });
      return bankData.getBalance(link?.providerCustomerRef ?? 'acc_demo');
    },
    now: () => new Date(),
    feeFor: () => 0,
    debitFeeKobo: 0,
  };
}
