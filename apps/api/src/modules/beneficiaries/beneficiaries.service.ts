import { createHmac } from 'node:crypto';

import { ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { Beneficiary } from '@prisma/client';
import type { PaymentProvider } from '@paysplit/providers';
import { FieldEncryption } from '@paysplit/shared';
import type { BeneficiaryCreateInput, BeneficiaryUpdateInput } from '@paysplit/shared';

import { PrismaService } from '../../prisma.service';
import { PAYMENT_PROVIDER } from '../providers/providers.module';

export type BeneficiaryView = {
  id: string;
  name: string;
  category: string;
  bankCode: string;
  accountName: string;
  maskedAccountNumber: string;
  narration: string | null;
  createdAt: Date;
};

@Injectable()
export class BeneficiariesService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(PAYMENT_PROVIDER) private readonly payment: PaymentProvider,
    @Inject(FieldEncryption) private readonly encryption: FieldEncryption,
  ) {}

  async create(userId: string, input: BeneficiaryCreateInput): Promise<BeneficiaryView> {
    const accountNumberHash = this.hashAccountNumber(input.accountNumber);
    const duplicate = await this.prisma.beneficiary.findFirst({
      where: { userId, bankCode: input.bankCode, accountNumberHash },
      select: { id: true },
    });
    if (duplicate) {
      throw new ConflictException('beneficiary already exists');
    }

    const { accountName } = await this.payment.resolveAccount(input.bankCode, input.accountNumber);
    const beneficiary = await this.prisma.beneficiary.create({
      data: {
        userId,
        name: input.name,
        category: input.category,
        bankCode: input.bankCode,
        accountNumberEnc: this.encryption.encrypt(input.accountNumber),
        accountNumberHash,
        accountName,
        narration: input.narration ?? null,
      },
    });
    return this.toView(beneficiary);
  }

  async list(userId: string): Promise<BeneficiaryView[]> {
    const beneficiaries = await this.prisma.beneficiary.findMany({
      where: { userId },
      orderBy: { createdAt: 'asc' },
    });
    return beneficiaries.map((beneficiary) => this.toView(beneficiary));
  }

  async get(userId: string, beneficiaryId: string): Promise<BeneficiaryView> {
    return this.toView(await this.findOwned(userId, beneficiaryId));
  }

  async update(
    userId: string,
    beneficiaryId: string,
    input: BeneficiaryUpdateInput,
  ): Promise<BeneficiaryView> {
    const beneficiary = await this.findOwned(userId, beneficiaryId);

    let bankDetails: {
      bankCode?: string;
      accountNumberEnc?: string;
      accountNumberHash?: string;
      accountName?: string;
    } = {};
    if (input.bankCode !== undefined || input.accountNumber !== undefined) {
      const bankCode = input.bankCode ?? beneficiary.bankCode;
      const accountNumber =
        input.accountNumber ?? this.encryption.decrypt(beneficiary.accountNumberEnc);
      const { accountName } = await this.payment.resolveAccount(bankCode, accountNumber);
      bankDetails = {
        bankCode,
        accountNumberEnc: this.encryption.encrypt(accountNumber),
        accountNumberHash: this.hashAccountNumber(accountNumber),
        accountName,
      };
    }

    const updated = await this.prisma.beneficiary.update({
      where: { id: beneficiaryId },
      data: {
        ...(input.name === undefined ? {} : { name: input.name }),
        ...(input.category === undefined ? {} : { category: input.category }),
        ...(input.narration === undefined ? {} : { narration: input.narration }),
        ...bankDetails,
      },
    });
    return this.toView(updated);
  }

  async remove(userId: string, beneficiaryId: string): Promise<void> {
    await this.findOwned(userId, beneficiaryId);
    if ((await this.prisma.splitRule.count({ where: { beneficiaryId } })) > 0) {
      throw new ConflictException('beneficiary is used by a split rule');
    }
    await this.prisma.beneficiary.delete({ where: { id: beneficiaryId } });
  }

  private async findOwned(userId: string, beneficiaryId: string): Promise<Beneficiary> {
    const beneficiary = await this.prisma.beneficiary.findFirst({
      where: { id: beneficiaryId, userId },
    });
    if (!beneficiary) {
      throw new NotFoundException('beneficiary not found');
    }
    return beneficiary;
  }

  private hashAccountNumber(accountNumber: string): string {
    const key = process.env.FIELD_ENCRYPTION_KEY ?? 'dev-kyc-hash-key';
    return createHmac('sha256', key).update(accountNumber).digest('hex');
  }

  private toView(beneficiary: Beneficiary): BeneficiaryView {
    const accountNumber = this.encryption.decrypt(beneficiary.accountNumberEnc);
    return {
      id: beneficiary.id,
      name: beneficiary.name,
      category: beneficiary.category,
      bankCode: beneficiary.bankCode,
      accountName: beneficiary.accountName,
      maskedAccountNumber: `****${accountNumber.slice(-4)}`,
      narration: beneficiary.narration,
      createdAt: beneficiary.createdAt,
    };
  }
}
