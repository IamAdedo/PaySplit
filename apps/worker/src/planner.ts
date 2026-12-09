import { allocate } from '@paysplit/shared';

import type { WorkerDeps } from './deps';
import { moveCycle } from './cycle';

/**
 * Computes the allocation for an `awaiting_income` cycle (using the actual
 * income when known, else the plan's expected salary), stores the cycle lines,
 * and opens the cancel window (D2, D3).
 */
export async function planCycle(deps: WorkerDeps, cycleId: string): Promise<void> {
  const cycle = await deps.prisma.cycle.findUnique({
    where: { id: cycleId },
    include: { plan: { include: { rules: { orderBy: { priority: 'asc' } } } } },
  });
  if (!cycle || cycle.status !== 'awaiting_income') {
    return;
  }

  const incomeKobo =
    cycle.incomeKobo > 0n ? Number(cycle.incomeKobo) : Number(cycle.plan.expectedKobo);

  const allocation = allocate({
    incomeKobo,
    keepMinimumKobo: Number(cycle.plan.keepMinimumKobo),
    feeFor: deps.feeFor,
    debitFeeKobo: deps.debitFeeKobo,
    rules: cycle.plan.rules.map((rule) => ({
      id: rule.id,
      kind: rule.kind as 'percent' | 'fixed',
      value: Number(rule.value),
      priority: rule.priority,
      destinationId: rule.destinationId,
      onShortfall: rule.onShortfall as 'reduce' | 'skip',
      createdAt: rule.createdAt.toISOString(),
    })),
  });

  await deps.prisma.$transaction(async (tx) => {
    const current = await tx.cycle.findUniqueOrThrow({ where: { id: cycleId } });
    if (current.status !== 'awaiting_income') {
      return;
    }
    await moveCycle(tx, cycleId, 'awaiting_income', 'income_confirmed');
    await tx.cycle.update({
      where: { id: cycleId },
      data: {
        incomeKobo: BigInt(incomeKobo),
        totalDebitKobo: BigInt(allocation.totalDebitKobo),
      },
    });

    if (!cycle.incomeEventId) {
      const periodKey = cycle.period.toISOString().slice(0, 10);
      const incomeEvent = await tx.incomeEvent.upsert({
        where: { userId_sourceTxId: { userId: cycle.userId, sourceTxId: `payday:${periodKey}` } },
        update: { amountKobo: BigInt(incomeKobo) },
        create: {
          userId: cycle.userId,
          sourceTxId: `payday:${periodKey}`,
          amountKobo: BigInt(incomeKobo),
          narration: 'Payday window (Layer 1)',
          postedAt: deps.now(),
          score: 1,
          tier: 'payday',
          status: 'confirmed',
        },
      });
      await tx.cycle.update({ where: { id: cycleId }, data: { incomeEventId: incomeEvent.id } });
    }

    await tx.cycleLine.deleteMany({ where: { cycleId } });
    await tx.cycleLine.createMany({
      data: allocation.lines.map((line) => ({
        cycleId,
        ruleId: line.ruleId,
        destinationId: line.destinationId,
        desiredKobo: BigInt(line.desiredKobo),
        payoutKobo: BigInt(line.payoutKobo),
        feeKobo: BigInt(line.feeKobo),
        status: line.status,
      })),
    });
  });

  await openCancelWindow(deps, cycleId);
}

/** Moves a `planned` cycle into its cancel window (D3). */
export async function openCancelWindow(deps: WorkerDeps, cycleId: string): Promise<void> {
  const cycle = await deps.prisma.cycle.findUnique({
    where: { id: cycleId },
    include: { plan: true },
  });
  if (!cycle || cycle.status !== 'planned') {
    return;
  }
  const executeAt = new Date(deps.now().getTime() + cycle.plan.cancelWindowMinutes * 60_000);
  await deps.prisma.$transaction(async (tx) => {
    const current = await tx.cycle.findUniqueOrThrow({ where: { id: cycleId } });
    if (current.status !== 'planned') {
      return;
    }
    await moveCycle(tx, cycleId, 'planned', 'notification_sent');
    await tx.cycle.update({ where: { id: cycleId }, data: { executeAt } });
  });
}
