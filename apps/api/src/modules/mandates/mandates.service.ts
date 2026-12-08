import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { Mandate } from '@prisma/client';
import type { PaymentProvider } from '@paysplit/providers';
import {
  CYCLE_TERMINAL_STATES,
  FieldEncryption,
  FIRST_DEBIT_DELAY_MS,
  isMandateDebitAllowed,
} from '@paysplit/shared';
import type { AddressInput, MandateState } from '@paysplit/shared';

import { PrismaService } from '../../prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PAYMENT_PROVIDER } from '../providers/providers.module';

@Injectable()
export class MandatesService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(PAYMENT_PROVIDER) private readonly payment: PaymentProvider,
    @Inject(FieldEncryption) private readonly encryption: FieldEncryption,
    @Inject(NotificationsService) private readonly notifications: NotificationsService,
  ) {}

  async createMandate(
    userId: string,
    address: AddressInput,
  ): Promise<{ mandateId: string; reference: string; authorizationUrl: string }> {
    const bankLink = await this.prisma.bankLink.findFirst({
      where: { userId, status: 'active' },
      orderBy: { createdAt: 'desc' },
    });
    if (!bankLink) {
      throw new BadRequestException('no active bank link');
    }

    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    const accountNumber = this.encryption.decrypt(bankLink.accountNumberEnc);
    const init = await this.payment.initMandate({
      userEmail: user.email,
      bankCode: bankLink.bankCode,
      accountNumber,
      address,
    });

    const mandate = await this.prisma.mandate.create({
      data: {
        bankLinkId: bankLink.id,
        provider: 'paystack',
        authorizationCodeEnc: this.encryption.encrypt(init.reference),
        authEmail: user.email,
        status: 'pending_authorization',
      },
    });
    return {
      mandateId: mandate.id,
      reference: init.reference,
      authorizationUrl: init.authorizationStep.url,
    };
  }

  async currentMandate(userId: string): Promise<{
    id: string;
    status: string;
    authorizedAt: Date | null;
    firstDebitAfter: Date | null;
    canDebit: boolean;
  }> {
    const mandate = await this.prisma.mandate.findFirst({
      where: { bankLink: { userId } },
      orderBy: { createdAt: 'desc' },
    });
    if (!mandate) {
      throw new NotFoundException('no mandate');
    }

    await this.syncFromProvider(mandate);
    const current = await this.prisma.mandate.findUniqueOrThrow({
      where: { id: mandate.id },
    });
    return {
      id: current.id,
      status: current.status,
      authorizedAt: current.authorizedAt,
      firstDebitAfter: current.firstDebitAfter,
      canDebit: isMandateDebitAllowed(
        {
          status: current.status as MandateState,
          firstDebitAfter: current.firstDebitAfter,
        },
        new Date(),
      ),
    };
  }

  /**
   * Mirrors the provider status locally (B2). The 6-hour first-debit delay is
   * stamped the first time the mandate is seen authorized/active (B3).
   */
  private async syncFromProvider(mandate: Mandate): Promise<void> {
    const reference = this.encryption.decrypt(mandate.authorizationCodeEnc);
    const providerState = await this.payment.verifyMandate(reference);
    if (providerState.status === mandate.status) {
      return;
    }

    const now = new Date();
    const needsAuthorizationStamp =
      (providerState.status === 'authorized' || providerState.status === 'active') &&
      mandate.authorizedAt === null;

    await this.prisma.mandate.update({
      where: { id: mandate.id },
      data: {
        status: providerState.status,
        ...(needsAuthorizationStamp
          ? {
              authorizedAt: now,
              firstDebitAfter: new Date(now.getTime() + FIRST_DEBIT_DELAY_MS),
            }
          : {}),
      },
    });
  }

  /** Revokes the mandate, cancels future non-terminal cycles and notifies the user (B4). */
  async revokeMandate(userId: string): Promise<{ status: string }> {
    const mandate = await this.prisma.mandate.findFirst({
      where: { bankLink: { userId }, status: { not: 'revoked' } },
      orderBy: { createdAt: 'desc' },
    });
    if (!mandate) {
      throw new NotFoundException('no mandate');
    }

    const reference = this.encryption.decrypt(mandate.authorizationCodeEnc);
    await this.payment.deactivateMandate(reference);

    await this.prisma.$transaction(async (tx) => {
      await tx.mandate.update({ where: { id: mandate.id }, data: { status: 'revoked' } });
      await tx.cycle.updateMany({
        where: { userId, status: { notIn: [...CYCLE_TERMINAL_STATES] } },
        data: { status: 'canceled' },
      });
    });

    await this.notifications.notify({
      userId,
      template: 'mandate_revoked',
      channels: ['email'],
    });

    return { status: 'revoked' };
  }
}
