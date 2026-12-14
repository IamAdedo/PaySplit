import type { PrismaClient } from '@prisma/client';
import {
  HttpBankDataProvider,
  HttpEmailProvider,
  HttpPaymentProvider,
  HttpSmsProvider,
  SmtpEmailProvider,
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
  /** Hard cap on one cycle's total debit, in kobo (S7). */
  maxCycleDebitKobo: number;
  /** Hard cap on one recipient's payout within a cycle, in kobo (S7). */
  maxRecipientPayoutKobo: number;
};

/** Builds the worker dependencies from the environment. */
export function createWorkerDeps(env: NodeJS.ProcessEnv = process.env): WorkerDeps {
  if (env.NODE_ENV === 'production' && (env.PROVIDER_MODE ?? 'fake') !== 'real') {
    throw new Error('PROVIDER_MODE must be "real" in production: the fake provider is not allowed');
  }
  const prisma = createPrismaClient(env.DATABASE_URL);
  const baseUrl = env.FAKE_PROVIDER_URL ?? 'http://localhost:4010';
  const bankData = new HttpBankDataProvider({ baseUrl });

  return {
    prisma,
    payment: new HttpPaymentProvider({ baseUrl }),
    bankData,
    sms: new HttpSmsProvider({ baseUrl }),
    email:
      (env.PROVIDER_MODE ?? 'fake') === 'fake'
        ? new HttpEmailProvider({ baseUrl })
        : new SmtpEmailProvider({
            from: env.EMAIL_FROM ?? 'no-reply@paysplit.test',
            host: env.SMTP_HOST ?? 'smtp.gmail.com',
            port: Number(env.SMTP_PORT ?? 465),
            secure: (env.SMTP_SECURE ?? 'true') === 'true',
            user: env.SMTP_USER,
            pass: env.SMTP_PASS,
          }),
    encryption: new FieldEncryption(
      env.FIELD_ENCRYPTION_KEY ?? '',
      (env.FIELD_ENCRYPTION_PREVIOUS_KEYS ?? '')
        .split(',')
        .map((key) => key.trim())
        .filter(Boolean),
    ),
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
    maxCycleDebitKobo: Number(env.MAX_CYCLE_DEBIT_KOBO ?? 1_000_000_000),
    maxRecipientPayoutKobo: Number(env.MAX_RECIPIENT_PAYOUT_KOBO ?? 200_000_000),
  };
}
