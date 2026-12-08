import { createHmac } from 'node:crypto';

import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { PaymentProvider } from '@paysplit/providers';
import type { DestinationCreateInput } from '@paysplit/shared';

import { FieldEncryptionService } from '../../common/field-encryption.service';
import { PrismaService } from '../../prisma.service';
import { PAYMENT_PROVIDER } from '../providers/providers.module';

export const MAX_DESTINATIONS = 20;

export type DestinationView = {
  id: string;
  kind: string;
  label: string;
  bankCode: string;
  accountName: string;
  confirmedAt: Date | null;
};

@Injectable()
export class DestinationsService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(PAYMENT_PROVIDER) private readonly payment: PaymentProvider,
    @Inject(FieldEncryptionService) private readonly encryption: FieldEncryptionService,
  ) {}

  async create(
    userId: string,
    input: DestinationCreateInput,
  ): Promise<DestinationView & { requiresConfirmation: boolean }> {
    const count = await this.prisma.destination.count({ where: { userId } });
    if (count >= MAX_DESTINATIONS) {
      throw new BadRequestException(`destination limit of ${MAX_DESTINATIONS} reached`);
    }

    const accountNumberHash = this.hashAccountNumber(input.accountNumber);
    const duplicate = await this.prisma.destination.findFirst({
      where: { userId, bankCode: input.bankCode, accountNumberHash },
      select: { id: true },
    });
    if (duplicate) {
      throw new ConflictException('destination already exists');
    }

    const { accountName } = await this.payment.resolveAccount(input.bankCode, input.accountNumber);
    const destination = await this.prisma.destination.create({
      data: {
        userId,
        kind: input.kind,
        label: input.label,
        bankCode: input.bankCode,
        accountNumberEnc: this.encryption.encrypt(input.accountNumber),
        accountNumberHash,
        accountName,
      },
    });

    return {
      id: destination.id,
      kind: destination.kind,
      label: destination.label,
      bankCode: destination.bankCode,
      accountName: destination.accountName,
      confirmedAt: destination.confirmedAt,
      requiresConfirmation: true,
    };
  }

  async confirm(userId: string, destinationId: string): Promise<DestinationView> {
    const destination = await this.prisma.destination.findFirst({
      where: { id: destinationId, userId },
    });
    if (!destination) {
      throw new NotFoundException('destination not found');
    }
    const updated = await this.prisma.destination.update({
      where: { id: destination.id },
      data: { confirmedAt: destination.confirmedAt ?? new Date() },
    });
    return this.toView(updated);
  }

  async list(userId: string): Promise<DestinationView[]> {
    const destinations = await this.prisma.destination.findMany({
      where: { userId },
      orderBy: { createdAt: 'asc' },
    });
    return destinations.map((destination) => this.toView(destination));
  }

  async remove(userId: string, destinationId: string): Promise<void> {
    const destination = await this.prisma.destination.findFirst({
      where: { id: destinationId, userId },
    });
    if (!destination) {
      throw new NotFoundException('destination not found');
    }

    const activePlan = await this.prisma.plan.findFirst({
      where: { userId, status: 'active' },
      select: { id: true },
    });
    if (activePlan) {
      const referenced = await this.prisma.rule.count({
        where: { planId: activePlan.id, destinationId },
      });
      if (referenced > 0) {
        throw new ConflictException('destination is used by the active plan');
      }
    }

    try {
      await this.prisma.destination.delete({ where: { id: destinationId } });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2003') {
        throw new ConflictException('destination is referenced by an existing plan');
      }
      throw error;
    }
  }

  private hashAccountNumber(accountNumber: string): string {
    const key = process.env.FIELD_ENCRYPTION_KEY ?? 'dev-kyc-hash-key';
    return createHmac('sha256', key).update(accountNumber).digest('hex');
  }

  private toView(destination: {
    id: string;
    kind: string;
    label: string;
    bankCode: string;
    accountName: string;
    confirmedAt: Date | null;
  }): DestinationView {
    return {
      id: destination.id,
      kind: destination.kind,
      label: destination.label,
      bankCode: destination.bankCode,
      accountName: destination.accountName,
      confirmedAt: destination.confirmedAt,
    };
  }
}
