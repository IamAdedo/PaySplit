import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Beneficiary, SplitRule, Wallet } from '@prisma/client';
import type { SplitRuleCreateInput, SplitRuleUpdateInput } from '@paysplit/shared';

import { PrismaService } from '../../prisma.service';

type RuleWithDestination = SplitRule & { wallet: Wallet | null; beneficiary: Beneficiary | null };

export type SplitRuleView = {
  id: string;
  name: string;
  destinationType: 'wallet' | 'beneficiary';
  destinationId: string;
  destinationName: string;
  kind: string;
  value: number;
  priority: number;
  status: string;
  createdAt: Date;
};

const PERCENT_TOTAL_BPS = 10_000;

@Injectable()
export class SplitRulesService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async create(userId: string, input: SplitRuleCreateInput): Promise<SplitRuleView> {
    await this.assertDestinationOwned(userId, input.destinationType, input.destinationId);
    await this.assertNoRuleForDestination(input.destinationType, input.destinationId);
    this.assertPercentValue(input.kind, input.value);
    if (input.kind === 'percent') {
      await this.assertPercentTotals(userId, input.value);
    }

    const rule = await this.prisma.splitRule.create({
      data: {
        userId,
        name: input.name,
        walletId: input.destinationType === 'wallet' ? input.destinationId : null,
        beneficiaryId: input.destinationType === 'beneficiary' ? input.destinationId : null,
        kind: input.kind,
        value: BigInt(input.value),
        priority: input.priority,
        status: 'draft',
      },
      include: { wallet: true, beneficiary: true },
    });
    return this.toView(rule);
  }

  async list(userId: string, status?: string): Promise<SplitRuleView[]> {
    const rules = await this.prisma.splitRule.findMany({
      where: { userId, ...(status ? { status } : {}) },
      include: { wallet: true, beneficiary: true },
      orderBy: [{ priority: 'asc' }, { createdAt: 'asc' }],
    });
    return rules.map((rule) => this.toView(rule));
  }

  async get(userId: string, ruleId: string): Promise<SplitRuleView> {
    return this.toView(await this.findOwned(userId, ruleId));
  }

  async update(
    userId: string,
    ruleId: string,
    input: SplitRuleUpdateInput,
  ): Promise<SplitRuleView> {
    const rule = await this.findOwned(userId, ruleId);
    const kind = input.kind ?? rule.kind;
    const value = input.value ?? Number(rule.value);
    this.assertPercentValue(kind, value);
    if (kind === 'percent') {
      await this.assertPercentTotals(userId, value, ruleId);
    }

    const updated = await this.prisma.splitRule.update({
      where: { id: ruleId },
      data: {
        ...(input.name === undefined ? {} : { name: input.name }),
        ...(input.kind === undefined ? {} : { kind: input.kind }),
        ...(input.value === undefined ? {} : { value: BigInt(input.value) }),
        ...(input.priority === undefined ? {} : { priority: input.priority }),
      },
      include: { wallet: true, beneficiary: true },
    });
    return this.toView(updated);
  }

  async activate(userId: string, ruleId: string): Promise<SplitRuleView> {
    const rule = await this.findOwned(userId, ruleId);
    if (rule.status === 'active') {
      return this.toView(rule);
    }
    if (rule.kind === 'percent') {
      await this.assertPercentTotals(userId, Number(rule.value), ruleId);
    }
    const updated = await this.prisma.splitRule.update({
      where: { id: ruleId },
      data: { status: 'active' },
      include: { wallet: true, beneficiary: true },
    });
    return this.toView(updated);
  }

  async pause(userId: string, ruleId: string): Promise<SplitRuleView> {
    const rule = await this.findOwned(userId, ruleId);
    if (rule.status !== 'active') {
      throw new BadRequestException(`cannot pause a rule in state ${rule.status}`);
    }
    const updated = await this.prisma.splitRule.update({
      where: { id: ruleId },
      data: { status: 'paused' },
      include: { wallet: true, beneficiary: true },
    });
    return this.toView(updated);
  }

  async remove(userId: string, ruleId: string): Promise<void> {
    await this.findOwned(userId, ruleId);
    await this.prisma.splitRule.delete({ where: { id: ruleId } });
  }

  private async findOwned(userId: string, ruleId: string): Promise<RuleWithDestination> {
    const rule = await this.prisma.splitRule.findFirst({
      where: { id: ruleId, userId },
      include: { wallet: true, beneficiary: true },
    });
    if (!rule) {
      throw new NotFoundException('split rule not found');
    }
    return rule;
  }

  private async assertDestinationOwned(
    userId: string,
    destinationType: 'wallet' | 'beneficiary',
    destinationId: string,
  ): Promise<void> {
    const owned =
      destinationType === 'wallet'
        ? await this.prisma.wallet.findFirst({ where: { id: destinationId, userId } })
        : await this.prisma.beneficiary.findFirst({ where: { id: destinationId, userId } });
    if (!owned) {
      throw new NotFoundException(`${destinationType} not found`);
    }
  }

  private async assertNoRuleForDestination(
    destinationType: 'wallet' | 'beneficiary',
    destinationId: string,
  ): Promise<void> {
    const existing = await this.prisma.splitRule.findFirst({
      where:
        destinationType === 'wallet'
          ? { walletId: destinationId }
          : { beneficiaryId: destinationId },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException('destination already has a split rule');
    }
  }

  private assertPercentValue(kind: string, value: number): void {
    if (kind === 'percent' && value > PERCENT_TOTAL_BPS) {
      throw new BadRequestException('percent rule cannot exceed 100%');
    }
  }

  private async assertPercentTotals(
    userId: string,
    addedValue: number,
    excludeRuleId?: string,
  ): Promise<void> {
    const aggregate = await this.prisma.splitRule.aggregate({
      where: {
        userId,
        kind: 'percent',
        status: { not: 'paused' },
        ...(excludeRuleId ? { id: { not: excludeRuleId } } : {}),
      },
      _sum: { value: true },
    });
    const used = Number(aggregate._sum.value ?? 0n);
    if (used + addedValue > PERCENT_TOTAL_BPS) {
      throw new BadRequestException('total percentage across rules cannot exceed 100%');
    }
  }

  private toView(rule: RuleWithDestination): SplitRuleView {
    const destinationType: 'wallet' | 'beneficiary' = rule.walletId ? 'wallet' : 'beneficiary';
    const destination = rule.wallet ?? rule.beneficiary;
    return {
      id: rule.id,
      name: rule.name,
      destinationType,
      destinationId: (rule.walletId ?? rule.beneficiaryId) as string,
      destinationName: destination?.name ?? '',
      kind: rule.kind,
      value: Number(rule.value),
      priority: rule.priority,
      status: rule.status,
      createdAt: rule.createdAt,
    };
  }
}
