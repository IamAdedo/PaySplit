import { Prisma } from '@prisma/client';
import { cyclePeriod, isMandateDebitAllowed } from '@paysplit/shared';
import type { MandateState } from '@paysplit/shared';

import { CycleTransitionConflictError } from './cycle';
import type { WorkerDeps } from './deps';
import { executeCycle } from './executor';
import { planCycle } from './planner';

export const KILL_SWITCH_KEY = 'kill_switch';

async function killSwitchEnabled(deps: WorkerDeps): Promise<boolean> {
  // Raw SQL so the worker does not depend on a newly generated Prisma model.
  const rows = await deps.prisma.$queryRaw<Array<{ value: unknown }>>`
    SELECT "value" FROM "system_settings" WHERE "key" = ${KILL_SWITCH_KEY}
  `;
  return rows[0]?.value === true;
}

/**
 * Creates this period's cycle for every due user (D1) and plans it. Safe to
 * run repeatedly: the `(user_id, period)` unique constraint makes duplicates
 * no-ops.
 */
export async function scheduleDueCycles(
  deps: WorkerDeps,
): Promise<{ created: number; planned: number }> {
  if (await killSwitchEnabled(deps)) {
    return { created: 0, planned: 0 };
  }
  const now = deps.now();
  const period = cyclePeriod(now);
  const payday = now.getUTCDate();

  const plans = await deps.prisma.plan
    .findMany({
      where: { status: 'active', paydayDay: { lte: payday } },
    })
    .then((rows) => rows.filter((plan) => payday <= plan.paydayDay + plan.windowDays));

  let created = 0;
  let planned = 0;
  for (const plan of plans) {
    const mandate = await deps.prisma.mandate.findFirst({
      where: { bankLink: { userId: plan.userId }, status: 'active' },
      orderBy: { createdAt: 'desc' },
    });
    if (!mandate) {
      continue;
    }
    if (
      !isMandateDebitAllowed(
        { status: mandate.status as MandateState, firstDebitAfter: mandate.firstDebitAfter },
        now,
      )
    ) {
      continue;
    }

    let cycle = await deps.prisma.cycle.findUnique({
      where: { userId_period: { userId: plan.userId, period } },
    });
    if (!cycle) {
      try {
        cycle = await deps.prisma.cycle.create({
          data: {
            userId: plan.userId,
            planId: plan.id,
            period,
            status: 'awaiting_income',
            incomeKobo: 0n,
          },
        });
        created += 1;
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
          cycle = await deps.prisma.cycle.findUniqueOrThrow({
            where: { userId_period: { userId: plan.userId, period } },
          });
        } else {
          throw error;
        }
      }
    }

    if (cycle.status === 'awaiting_income') {
      await planCycle(deps, cycle.id);
      planned += 1;
    }
  }

  return { created, planned };
}

/** Executes every cycle that is due or mid-flight (D3, D4). */
export async function executeDueCycles(deps: WorkerDeps): Promise<{ executed: number }> {
  if (await killSwitchEnabled(deps)) {
    return { executed: 0 };
  }
  const now = deps.now();
  const [due, debiting, paying] = await Promise.all([
    deps.prisma.cycle.findMany({
      where: { status: 'cancel_window', executeAt: { lte: now } },
      select: { id: true },
    }),
    deps.prisma.cycle.findMany({ where: { status: 'debiting' }, select: { id: true } }),
    deps.prisma.cycle.findMany({ where: { status: 'paying' }, select: { id: true } }),
  ]);

  const ids = [...new Set([...due, ...debiting, ...paying].map((cycle) => cycle.id))];
  for (const cycleId of ids) {
    try {
      await executeCycle(deps, cycleId);
    } catch (error) {
      if (!(error instanceof CycleTransitionConflictError)) {
        throw error;
      }
    }
  }
  return { executed: ids.length };
}
