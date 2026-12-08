import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { Bank, PaymentProvider } from '@paysplit/providers';
import type { BankLinkCreateInput } from '@paysplit/shared';

import { FieldEncryptionService } from '../../common/field-encryption.service';
import { TtlCache } from '../../common/ttl-cache';
import { PrismaService } from '../../prisma.service';
import { PAYMENT_PROVIDER } from '../providers/providers.module';

export const BANK_CACHE_TTL_MS = 6 * 60 * 60 * 1000;

@Injectable()
export class BankLinksService {
  private readonly banksCache = new TtlCache<Bank[]>(BANK_CACHE_TTL_MS);

  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(PAYMENT_PROVIDER) private readonly payment: PaymentProvider,
    @Inject(FieldEncryptionService) private readonly encryption: FieldEncryptionService,
  ) {}

  async listBanks(): Promise<Bank[]> {
    const cached = this.banksCache.get('direct-debit');
    if (cached) {
      return cached;
    }
    const banks = await this.payment.listDirectDebitBanks();
    this.banksCache.set('direct-debit', banks);
    return banks;
  }

  async createBankLink(
    userId: string,
    input: BankLinkCreateInput,
  ): Promise<{ id: string; accountName: string; requiresConfirmation: boolean }> {
    const banks = await this.listBanks();
    if (!banks.some((bank) => bank.code === input.bankCode)) {
      throw new BadRequestException('bank does not support direct debit');
    }

    const { accountName } = await this.payment.resolveAccount(input.bankCode, input.accountNumber);
    const link = await this.prisma.bankLink.create({
      data: {
        userId,
        bankCode: input.bankCode,
        accountNumberEnc: this.encryption.encrypt(input.accountNumber),
        accountName,
        status: 'pending_confirmation',
      },
    });
    return { id: link.id, accountName: link.accountName, requiresConfirmation: true };
  }

  async confirmBankLink(
    userId: string,
    bankLinkId: string,
  ): Promise<{ id: string; status: string; accountName: string }> {
    const link = await this.prisma.bankLink.findFirst({
      where: { id: bankLinkId, userId },
    });
    if (!link) {
      throw new NotFoundException('bank link not found');
    }

    const [, updated] = await this.prisma.$transaction([
      this.prisma.bankLink.updateMany({
        where: { userId, id: { not: link.id }, status: 'active' },
        data: { status: 'inactive' },
      }),
      this.prisma.bankLink.update({
        where: { id: link.id },
        data: { status: 'active' },
      }),
    ]);
    return { id: updated.id, status: updated.status, accountName: updated.accountName };
  }
}
