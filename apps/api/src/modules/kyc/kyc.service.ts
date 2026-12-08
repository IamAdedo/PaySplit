import { createHmac } from 'node:crypto';

import {
  ForbiddenException,
  Inject,
  Injectable,
  UnprocessableEntityException,
} from '@nestjs/common';
import { nameSimilarity } from '@paysplit/shared';

import { PrismaService } from '../../prisma.service';
import { KYC_PROVIDER } from '../providers/providers.module';
import type { KycProvider } from '@paysplit/providers';

/** Minimum name similarity between BVN and NIN records (A3). */
export const KYC_NAME_MATCH_THRESHOLD = 0.8;

export type KycVerificationResult = {
  kycStatus: string;
  legalName: string | null;
};

/** BVN/NIN verification: stores only hashes, never raw identifiers. */
@Injectable()
export class KycService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(KYC_PROVIDER) private readonly kyc: KycProvider,
  ) {}

  async verify(
    userId: string,
    input: { bvn: string; nin: string },
  ): Promise<KycVerificationResult> {
    const [bvnResult, ninResult] = await Promise.all([
      this.kyc.verifyBvn({ bvn: input.bvn }),
      this.kyc.verifyNin({ nin: input.nin }),
    ]);

    if (!bvnResult.verified || !ninResult.verified) {
      await this.prisma.user.update({
        where: { id: userId },
        data: { kycStatus: 'failed' },
      });
      throw new UnprocessableEntityException('identity verification failed');
    }

    const similarity = nameSimilarity(bvnResult.legalName ?? '', ninResult.legalName ?? '');
    if (similarity < KYC_NAME_MATCH_THRESHOLD) {
      await this.prisma.user.update({
        where: { id: userId },
        data: { kycStatus: 'name_mismatch' },
      });
      throw new ForbiddenException('BVN and NIN names do not match');
    }

    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: {
        legalName: bvnResult.legalName,
        bvnHash: this.hashIdentifier(input.bvn),
        ninHash: this.hashIdentifier(input.nin),
        kycStatus: 'verified',
      },
    });
    return { kycStatus: updated.kycStatus, legalName: updated.legalName };
  }

  private hashIdentifier(value: string): string {
    const key = process.env.FIELD_ENCRYPTION_KEY ?? 'dev-kyc-hash-key';
    return createHmac('sha256', key).update(value).digest('hex');
  }
}
