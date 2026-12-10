import { Inject, Injectable, NotFoundException, ForbiddenException } from '@nestjs/common';
import type { SalaryAccount } from '@prisma/client';
import type { PaymentProvider, VirtualAccountProvider } from '@paysplit/providers';
import { FieldEncryption } from '@paysplit/shared';

import { PrismaService } from '../../prisma.service';
import { PAYMENT_PROVIDER } from '../providers/providers.module';

export type SalaryAccountView = {
  id: string;
  accountName: string;
  accountNumber: string;
  bankName: string;
  status: string;
};

/** Dedicated virtual salary collection account (PRD v2 FR-07). */
@Injectable()
export class SalaryAccountService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(PAYMENT_PROVIDER)
    private readonly payment: PaymentProvider & VirtualAccountProvider,
    @Inject(FieldEncryption) private readonly encryption: FieldEncryption,
  ) {}

  async get(userId: string): Promise<SalaryAccountView> {
    const account = await this.prisma.salaryAccount.findUnique({ where: { userId } });
    if (!account) {
      throw new NotFoundException('salary account not provisioned');
    }
    return this.toView(account);
  }

  /**
   * Provisions the account once per user through the payments port. It is
   * idempotent: an active account is returned as-is.
   */
  async provision(userId: string): Promise<SalaryAccountView> {
    const existing = await this.prisma.salaryAccount.findUnique({ where: { userId } });
    if (existing?.status === 'active') {
      return this.toView(existing);
    }

    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    if (user.kycStatus !== 'verified') {
      throw new ForbiddenException('KYC verification required before provisioning');
    }

    const account = await this.payment.createVirtualAccount({
      userId,
      name: user.legalName ?? undefined,
    });

    const saved = await this.prisma.salaryAccount.upsert({
      where: { userId },
      update: {
        providerAccountId: account.providerRef,
        accountNumberEnc: this.encryption.encrypt(account.accountNumber),
        accountName: account.accountName,
        bankName: account.bankName,
        status: 'active',
      },
      create: {
        userId,
        provider: 'paystack',
        providerAccountId: account.providerRef,
        accountNumberEnc: this.encryption.encrypt(account.accountNumber),
        accountName: account.accountName,
        bankName: account.bankName,
        status: 'active',
      },
    });
    return this.toView(saved);
  }

  private toView(account: SalaryAccount): SalaryAccountView {
    return {
      id: account.id,
      accountName: account.accountName ?? '',
      accountNumber: account.accountNumberEnc
        ? this.encryption.decrypt(account.accountNumberEnc)
        : '',
      bankName: account.bankName ?? '',
      status: account.status,
    };
  }
}
