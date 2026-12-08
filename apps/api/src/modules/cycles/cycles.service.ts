import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  cyclePeriod,
  cycleStateMachine,
  isMandateDebitAllowed,
  StateMachineError,
  transition,
} from '@paysplit/shared';
import type { CycleEvent, CycleState, MandateState, RunNowInput } from '@paysplit/shared';

import { PrismaService } from '../../prisma.service';

@Injectable()
export class CyclesService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  /**
   * Creates this period's cycle on demand (D6). The worker scheduler plans and
   * executes it; the same guards as automatic runs apply.
   */
  async runNow(userId: string, input: RunNowInput): Promise<{ cycleId: string; created: boolean }> {
    const plan = await this.prisma.plan.findFirst({
      where: { userId, status: 'active' },
      orderBy: { version: 'desc' },
    });
    if (!plan) {
      throw new BadRequestException('no active plan');
    }

    const mandate = await this.prisma.mandate.findFirst({
      where: { bankLink: { userId }, status: 'active' },
      orderBy: { createdAt: 'desc' },
    });
    if (!mandate) {
      throw new BadRequestException('no active mandate');
    }
    if (
      !isMandateDebitAllowed(
        { status: mandate.status as MandateState, firstDebitAfter: mandate.firstDebitAfter },
        new Date(),
      )
    ) {
      throw new BadRequestException('mandate first-debit delay has not elapsed');
    }

    const period = cyclePeriod(new Date());
    const existing = await this.prisma.cycle.findUnique({
      where: { userId_period: { userId, period } },
    });
    if (existing) {
      return { cycleId: existing.id, created: false };
    }

    const cycle = await this.prisma.cycle.create({
      data: {
        userId,
        planId: plan.id,
        period,
        status: 'awaiting_income',
        incomeKobo: BigInt(input.incomeKobo ?? 0),
      },
    });
    return { cycleId: cycle.id, created: true };
  }

  async list(userId: string) {
    const cycles = await this.prisma.cycle.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    });
    return cycles.map((cycle) => ({
      id: cycle.id,
      period: cycle.period.toISOString().slice(0, 10),
      status: cycle.status,
      incomeKobo: Number(cycle.incomeKobo),
      totalDebitKobo: Number(cycle.totalDebitKobo),
      executeAt: cycle.executeAt,
      completedAt: cycle.completedAt,
      createdAt: cycle.createdAt,
    }));
  }

  async get(userId: string, cycleId: string) {
    const cycle = await this.prisma.cycle.findFirst({
      where: { id: cycleId, userId },
      include: { cycleLines: true, debits: true, payouts: true },
    });
    if (!cycle) {
      throw new NotFoundException('cycle not found');
    }
    return {
      id: cycle.id,
      period: cycle.period.toISOString().slice(0, 10),
      status: cycle.status,
      incomeKobo: Number(cycle.incomeKobo),
      totalDebitKobo: Number(cycle.totalDebitKobo),
      executeAt: cycle.executeAt,
      completedAt: cycle.completedAt,
      lines: cycle.cycleLines.map((line) => ({
        id: line.id,
        ruleId: line.ruleId,
        destinationId: line.destinationId,
        desiredKobo: Number(line.desiredKobo),
        payoutKobo: Number(line.payoutKobo),
        feeKobo: Number(line.feeKobo),
        status: line.status,
      })),
      debits: cycle.debits.map((debit) => ({
        id: debit.id,
        reference: debit.reference,
        amountKobo: Number(debit.amountKobo),
        status: debit.status,
      })),
      payouts: cycle.payouts.map((payout) => ({
        id: payout.id,
        reference: payout.reference,
        amountKobo: Number(payout.amountKobo),
        status: payout.status,
      })),
    };
  }

  /** Cancels a cycle during its cancel window (D6). */
  async cancel(userId: string, cycleId: string): Promise<{ id: string; status: string }> {
    const cycle = await this.prisma.cycle.findFirst({ where: { id: cycleId, userId } });
    if (!cycle) {
      throw new NotFoundException('cycle not found');
    }
    const next = this.applyTransition(cycle.status as CycleState, 'cancel');
    await this.persistTransition(cycleId, cycle.status, next, 'cancel');
    return { id: cycleId, status: next };
  }

  /** Skips the current period's cycle (D6). */
  async skip(userId: string): Promise<{ id: string; status: string }> {
    const period = cyclePeriod(new Date());
    const cycle = await this.prisma.cycle.findUnique({
      where: { userId_period: { userId, period } },
    });
    if (!cycle) {
      throw new BadRequestException('no cycle for the current period');
    }

    if (cycle.status === 'awaiting_income') {
      const next = this.applyTransition('awaiting_income', 'window_ended');
      await this.persistTransition(cycle.id, cycle.status, next, 'window_ended');
      return { id: cycle.id, status: next };
    }
    if (cycle.status === 'planned' || cycle.status === 'cancel_window') {
      const next = this.applyTransition(cycle.status as CycleState, 'cancel');
      await this.persistTransition(cycle.id, cycle.status, next, 'cancel');
      return { id: cycle.id, status: next };
    }
    throw new BadRequestException(`cannot skip a cycle in state ${cycle.status}`);
  }

  private applyTransition(from: CycleState, event: CycleEvent): CycleState {
    try {
      return transition(cycleStateMachine, from, event) as CycleState;
    } catch (error) {
      if (error instanceof StateMachineError) {
        throw new BadRequestException(error.message);
      }
      throw error;
    }
  }

  private async persistTransition(
    cycleId: string,
    from: string,
    to: string,
    event: string,
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const updated = await tx.cycle.updateMany({
        where: { id: cycleId, status: from },
        data: { status: to },
      });
      if (updated.count !== 1) {
        throw new ConflictException('cycle state changed concurrently');
      }
      await tx.auditLog.create({
        data: {
          actorType: 'user',
          action: `cycle.${event}`,
          entity: 'cycle',
          entityId: cycleId,
          before: { status: from },
          after: { status: to },
        },
      });
    });
  }
}
