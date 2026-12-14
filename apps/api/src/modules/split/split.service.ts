import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { allocateSplit } from '@paysplit/shared';
import type { SplitOutput } from '@paysplit/shared';

import { killSwitchEnabled } from '../../common/kill-switch';
import { PrismaService } from '../../prisma.service';

const IDEMPOTENCY_KEY_PATTERN = /^[A-Za-z0-9-]{8,100}$/;

/** Line states that still hold salary funds (mirrors the worker's reserve set). */
const RESERVED_LINE_STATES = ['success', 'wallet_pending', 'transfer_pending'];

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

  /** Unallocated salary: confirmed pay-ins minus what executions still hold. */
  async unallocatedKobo(userId: string): Promise<number> {
    const [received, allocated] = await Promise.all([
      this.prisma.adminSalaryPayin.aggregate({
        where: { userId, status: 'confirmed' },
        _sum: { amountKobo: true },
      }),
      this.prisma.splitExecutionLine.aggregate({
        where: {
          execution: { userId },
          status: { in: RESERVED_LINE_STATES },
        },
        _sum: { allocatedKobo: true },
      }),
    ]);
    return Math.max(
      0,
      Number(received._sum.amountKobo ?? 0n) - Number(allocated._sum.allocatedKobo ?? 0n),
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

  /**
   * Queues a manual split request that the worker will execute. The caller
   * supplies an Idempotency-Key so a retried or double-clicked request returns
   * the original execution instead of creating a second one.
   */
  async requestRunNow(
    userId: string,
    idempotencyKey?: string,
  ): Promise<{ executionId: string; status: string }> {
    if (!idempotencyKey || !IDEMPOTENCY_KEY_PATTERN.test(idempotencyKey)) {
      throw new BadRequestException('a valid Idempotency-Key header is required');
    }
    if (await killSwitchEnabled(this.prisma)) {
      throw new ServiceUnavailableException('money movement is temporarily paused');
    }

    // Scoped per user so two people may use the same key.
    const scope = `split.run-now:${userId}`;
    const where = { scope_key: { scope, key: idempotencyKey } };
    const existing = await this.prisma.idempotencyKey.findUnique({ where });
    if (existing?.response) {
      return existing.response as { executionId: string; status: string };
    }

    const preview = await this.previewRunNow(userId);
    if (preview.availableKobo <= 0) {
      throw new BadRequestException('no unallocated salary available');
    }

    try {
      return await this.prisma.$transaction(async (tx) => {
        // Claim the key before doing any work; the unique (scope, key) wins the race.
        await tx.idempotencyKey.create({
          data: { scope, key: idempotencyKey, requestHash: 'split-run-now' },
        });
        const execution = await tx.splitExecution.create({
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
        const result = { executionId: execution.id, status: execution.status };
        await tx.idempotencyKey.update({ where, data: { response: result } });
        return result;
      });
    } catch (error) {
      if ((error as { code?: string } | null)?.code !== 'P2002') {
        throw error;
      }
      // A concurrent request claimed the key first; replay its result once it is stored.
      const claimed = await this.prisma.idempotencyKey.findUnique({ where });
      if (claimed?.response) {
        return claimed.response as { executionId: string; status: string };
      }
      throw new ConflictException('a request with this Idempotency-Key is already in progress');
    }
  }
}
