import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { allocateSplit } from '@paysplit/shared';
import type { SplitOutput } from '@paysplit/shared';

import { PrismaService } from '../../prisma.service';

export type RunNowPreview = {
  availableKobo: number;
  allocation: SplitOutput;
  rules: Array<{
    id: string;
    name: string;
    destinationType: 'wallet' | 'beneficiary';
    destinationName: string;
    kind: string;
    value: number;
    priority: number;
  }>;
};

@Injectable()
export class SplitService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  /** Unallocated salary: confirmed pay-ins minus what previous executions allocated. */
  async unallocatedKobo(userId: string): Promise<number> {
    const [received, allocated] = await Promise.all([
      this.prisma.adminSalaryPayin.aggregate({
        where: { userId, status: 'confirmed' },
        _sum: { amountKobo: true },
      }),
      this.prisma.splitExecution.aggregate({
        where: { userId, status: { in: ['successful', 'partially_completed'] } },
        _sum: { totalAllocatedKobo: true },
      }),
    ]);
    return Math.max(
      0,
      Number(received._sum.amountKobo ?? 0n) - Number(allocated._sum.totalAllocatedKobo ?? 0n),
    );
  }

  /** Review step for Run Now: the exact production allocation, without side effects. */
  async previewRunNow(userId: string): Promise<RunNowPreview> {
    const availableKobo = await this.unallocatedKobo(userId);
    const rules = await this.prisma.splitRule.findMany({
      where: { userId, status: 'active' },
      include: { wallet: true, beneficiary: true },
      orderBy: [{ priority: 'asc' }, { createdAt: 'asc' }],
    });
    if (rules.length === 0) {
      throw new BadRequestException('no active split rules');
    }

    const allocation = allocateSplit({
      salaryKobo: availableKobo,
      rules: rules.map((rule) => ({
        id: rule.id,
        destinationId: rule.walletId ?? rule.beneficiaryId ?? '',
        destinationType: rule.walletId ? ('wallet' as const) : ('beneficiary' as const),
        kind: rule.kind as 'fixed' | 'percent',
        value: Number(rule.value),
        priority: rule.priority,
        createdAt: rule.createdAt.toISOString(),
      })),
    });

    return {
      availableKobo,
      allocation,
      rules: rules.map((rule) => ({
        id: rule.id,
        name: rule.name,
        destinationType: rule.walletId ? 'wallet' : 'beneficiary',
        destinationName: rule.wallet?.name ?? rule.beneficiary?.name ?? '',
        kind: rule.kind,
        value: Number(rule.value),
        priority: rule.priority,
      })),
    };
  }

  /** Queues a manual split request that the worker will execute. */
  async requestRunNow(userId: string): Promise<{ executionId: string; status: string }> {
    const preview = await this.previewRunNow(userId);
    if (preview.availableKobo <= 0) {
      throw new BadRequestException('no unallocated salary available');
    }

    const execution = await this.prisma.splitExecution.create({
      data: {
        userId,
        trigger: 'manual',
        salaryKobo: BigInt(preview.availableKobo),
        availableKobo: BigInt(preview.availableKobo),
        totalAllocatedKobo: 0n,
        remainderKobo: BigInt(preview.availableKobo),
        status: 'pending',
      },
    });
    return { executionId: execution.id, status: execution.status };
  }
}
