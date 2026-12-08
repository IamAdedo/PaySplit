import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Plan, Rule as PrismaRule } from '@prisma/client';
import { allocate, applyBps, MoneyError } from '@paysplit/shared';
import type { PlanPreviewInput, PlanUpsertInput } from '@paysplit/shared';

import { PrismaService } from '../../prisma.service';

type PlanWithRules = Plan & { rules: PrismaRule[] };

export type PlanRuleView = {
  id: string;
  destinationId: string;
  kind: string;
  value: number;
  priority: number;
  onShortfall: string;
};

export type PlanView = {
  id: string;
  version: number;
  status: string;
  paydayDay: number;
  windowDays: number;
  expectedKobo: number;
  keepMinimumKobo: number;
  cancelWindowMinutes: number;
  rules: PlanRuleView[];
};

@Injectable()
export class PlansService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  /**
   * Creates a new plan version from the payload (C2, C3, C5). The previous
   * active plan keeps running until the new version is activated.
   */
  async upsert(userId: string, input: PlanUpsertInput): Promise<PlanView> {
    const priorities = new Set(input.rules.map((rule) => rule.priority));
    if (priorities.size !== input.rules.length) {
      throw new BadRequestException('rule priorities must be unique');
    }

    const destinationIds = [...new Set(input.rules.map((rule) => rule.destinationId))];
    const destinations = await this.prisma.destination.findMany({
      where: { userId, id: { in: destinationIds } },
    });
    if (destinations.length !== destinationIds.length) {
      throw new NotFoundException('destination not found');
    }
    const unconfirmed = destinations.find((destination) => destination.confirmedAt === null);
    if (unconfirmed) {
      throw new BadRequestException(`destination ${unconfirmed.id} is not confirmed`);
    }

    for (const rule of input.rules) {
      if (rule.kind === 'percent' && rule.value > 10_000) {
        throw new BadRequestException('percent rule value cannot exceed 10000 bps');
      }
    }

    const desiredTotal = input.rules.reduce(
      (total, rule) =>
        total + (rule.kind === 'percent' ? applyBps(input.expectedKobo, rule.value) : rule.value),
      0,
    );
    if (desiredTotal > input.expectedKobo - input.keepMinimumKobo) {
      throw new BadRequestException('rules exceed the expected salary minus the keep minimum');
    }

    const last = await this.prisma.plan.findFirst({
      where: { userId },
      orderBy: { version: 'desc' },
      select: { version: true },
    });
    const version = (last?.version ?? 0) + 1;

    const plan = await this.prisma.plan.create({
      data: {
        userId,
        version,
        status: 'draft',
        paydayDay: input.paydayDay,
        windowDays: input.windowDays,
        expectedKobo: BigInt(input.expectedKobo),
        keepMinimumKobo: BigInt(input.keepMinimumKobo),
        cancelWindowMinutes: input.cancelWindowMinutes,
        rules: {
          create: input.rules.map((rule) => ({
            destinationId: rule.destinationId,
            kind: rule.kind,
            value: BigInt(rule.value),
            priority: rule.priority,
            onShortfall: rule.onShortfall,
          })),
        },
      },
      include: { rules: { orderBy: { priority: 'asc' } } },
    });
    return this.toView(plan);
  }

  async get(userId: string): Promise<PlanView> {
    const plan = await this.current(userId);
    if (!plan) {
      throw new NotFoundException('no plan');
    }
    return this.toView(plan);
  }

  /** Runs the production allocation engine on a sample salary without mutating state (C4). */
  async preview(userId: string, input: PlanPreviewInput): Promise<ReturnType<typeof allocate>> {
    const plan = await this.current(userId);
    if (!plan && !input.rules) {
      throw new NotFoundException('no plan');
    }

    const rules =
      input.rules?.map((rule, index) => ({
        id: `draft-${index}`,
        kind: rule.kind,
        value: rule.value,
        priority: rule.priority,
        destinationId: rule.destinationId,
        onShortfall: rule.onShortfall,
        createdAt: '1970-01-01T00:00:00.000Z',
      })) ??
      plan!.rules.map((rule) => ({
        id: rule.id,
        kind: rule.kind as 'percent' | 'fixed',
        value: Number(rule.value),
        priority: rule.priority,
        destinationId: rule.destinationId,
        onShortfall: rule.onShortfall as 'reduce' | 'skip',
        createdAt: rule.createdAt.toISOString(),
      }));

    try {
      return allocate({
        incomeKobo: input.incomeKobo,
        keepMinimumKobo: input.keepMinimumKobo ?? Number(plan?.keepMinimumKobo ?? 0n),
        feeFor: () => 0,
        debitFeeKobo: 0,
        rules,
      });
    } catch (error) {
      if (error instanceof MoneyError) {
        throw new BadRequestException(error.message);
      }
      throw error;
    }
  }

  async activate(userId: string): Promise<PlanView> {
    const plan = await this.latest(userId);
    if (!plan) {
      throw new NotFoundException('no plan');
    }
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    if (user.kycStatus !== 'verified') {
      throw new ForbiddenException('KYC verification required before activation');
    }

    const activated = await this.prisma.$transaction(async (tx) => {
      await tx.plan.updateMany({
        where: { userId, status: 'active', id: { not: plan.id } },
        data: { status: 'superseded' },
      });
      return tx.plan.update({
        where: { id: plan.id },
        data: { status: 'active' },
        include: { rules: { orderBy: { priority: 'asc' } } },
      });
    });
    return this.toView(activated);
  }

  async pause(userId: string): Promise<PlanView> {
    const active = await this.prisma.plan.findFirst({
      where: { userId, status: 'active' },
      include: { rules: { orderBy: { priority: 'asc' } } },
    });
    if (!active) {
      throw new NotFoundException('no active plan');
    }
    const updated = await this.prisma.plan.update({
      where: { id: active.id },
      data: { status: 'paused' },
      include: { rules: { orderBy: { priority: 'asc' } } },
    });
    return this.toView(updated);
  }

  private async current(userId: string): Promise<PlanWithRules | null> {
    const active = await this.prisma.plan.findFirst({
      where: { userId, status: 'active' },
      include: { rules: { orderBy: { priority: 'asc' } } },
    });
    return active ?? this.latest(userId);
  }

  private latest(userId: string): Promise<PlanWithRules | null> {
    return this.prisma.plan.findFirst({
      where: { userId },
      orderBy: { version: 'desc' },
      include: { rules: { orderBy: { priority: 'asc' } } },
    });
  }

  private toView(plan: PlanWithRules): PlanView {
    return {
      id: plan.id,
      version: plan.version,
      status: plan.status,
      paydayDay: plan.paydayDay,
      windowDays: plan.windowDays,
      expectedKobo: Number(plan.expectedKobo),
      keepMinimumKobo: Number(plan.keepMinimumKobo),
      cancelWindowMinutes: plan.cancelWindowMinutes,
      rules: plan.rules.map((rule) => ({
        id: rule.id,
        destinationId: rule.destinationId,
        kind: rule.kind,
        value: Number(rule.value),
        priority: rule.priority,
        onShortfall: rule.onShortfall,
      })),
    };
  }
}
