import { createHmac } from 'node:crypto';

import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { LivenessCapableVerificationProvider } from '@paysplit/providers';
import type { KycLivenessInput, KycVerifyInput } from '@paysplit/shared';

import { PrismaService } from '../../prisma.service';
import { VERIFICATION_PROVIDER } from '../providers/providers.module';

export type KycStatusView = {
  kycStatus: string;
  verification: {
    reference: string;
    status: string;
    identifierType: string;
    legalName: string | null;
    livenessStatus: string | null;
    createdAt: Date;
  } | null;
};

/**
 * KYC v2 (PRD v2 FR-04): one identifier (BVN or NIN) plus a liveness stage,
 * through the VerificationProvider port. Raw identifiers are never stored,
 * returned or logged - only a keyed hash.
 */
@Injectable()
export class KycService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(VERIFICATION_PROVIDER)
    private readonly verification: LivenessCapableVerificationProvider,
  ) {}

  async startVerification(
    userId: string,
    input: KycVerifyInput,
  ): Promise<{ reference: string; status: string; nextStep?: 'liveness' }> {
    const result = await this.verification.startKyc({
      userId,
      identifierType: input.identifierType,
      identifier: input.identifier,
    });
    const identifierHash = this.hashIdentifier(input.identifier);

    if (result.status === 'rejected') {
      await this.prisma.$transaction(async (tx) => {
        await tx.verification.create({
          data: {
            userId,
            provider: 'nigeria-http',
            reference: result.reference,
            identifierType: input.identifierType,
            identifierHash,
            status: 'rejected',
          },
        });
        await tx.user.update({ where: { id: userId }, data: { kycStatus: 'failed' } });
      });
      return { reference: result.reference, status: 'rejected' };
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.verification.create({
        data: {
          userId,
          provider: 'nigeria-http',
          reference: result.reference,
          identifierType: input.identifierType,
          identifierHash,
          status: 'in_review',
          legalName: result.legalName ?? null,
        },
      });
      await tx.user.update({
        where: { id: userId },
        data: {
          kycStatus: 'in_review',
          ...(result.legalName ? { legalName: result.legalName } : {}),
          ...(input.identifierType === 'bvn'
            ? { bvnHash: identifierHash }
            : { ninHash: identifierHash }),
        },
      });
    });

    return { reference: result.reference, status: 'in_review', nextStep: 'liveness' };
  }

  async completeLiveness(
    userId: string,
    input: KycLivenessInput,
  ): Promise<{ kycStatus: string; status: string }> {
    const verification = await this.prisma.verification.findFirst({
      where: { userId, reference: input.reference },
    });
    if (!verification) {
      throw new NotFoundException('verification not found');
    }
    if (verification.status !== 'in_review') {
      throw new BadRequestException(`verification is in state ${verification.status}`);
    }

    const liveness = await this.verification.startLiveness({ reference: input.reference });
    const approved = liveness.status === 'approved';
    const status = approved ? 'approved' : 'rejected';

    await this.prisma.$transaction(async (tx) => {
      await tx.verification.update({
        where: { id: verification.id },
        data: { status, livenessStatus: liveness.status },
      });
      await tx.user.update({
        where: { id: userId },
        data: { kycStatus: approved ? 'verified' : 'failed' },
      });
    });

    return { kycStatus: approved ? 'verified' : 'failed', status };
  }

  async getStatus(userId: string): Promise<KycStatusView> {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    const verification = await this.prisma.verification.findFirst({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    });
    return {
      kycStatus: user.kycStatus,
      verification: verification
        ? {
            reference: verification.reference,
            status: verification.status,
            identifierType: verification.identifierType,
            legalName: verification.legalName,
            livenessStatus: verification.livenessStatus,
            createdAt: verification.createdAt,
          }
        : null,
    };
  }

  private hashIdentifier(value: string): string {
    const key = process.env.FIELD_ENCRYPTION_KEY ?? 'dev-kyc-hash-key';
    return createHmac('sha256', key).update(value).digest('hex');
  }
}
