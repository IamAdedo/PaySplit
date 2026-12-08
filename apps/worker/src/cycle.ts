import type { Prisma } from '@prisma/client';
import { cycleStateMachine, transition } from '@paysplit/shared';
import type { CycleEvent, CycleState } from '@paysplit/shared';

export class CycleTransitionConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CycleTransitionConflictError';
  }
}

/**
 * Validates and applies one cycle state transition inside a transaction,
 * writing an audit row. The conditional update makes concurrent transitions
 * safe: exactly one caller wins.
 */
export async function moveCycle(
  tx: Prisma.TransactionClient,
  cycleId: string,
  from: CycleState,
  event: CycleEvent,
  guard?: string,
): Promise<CycleState> {
  const to = transition(cycleStateMachine, from, event, guard) as CycleState;
  const result = await tx.cycle.updateMany({
    where: { id: cycleId, status: from },
    data: { status: to },
  });
  if (result.count !== 1) {
    throw new CycleTransitionConflictError(`cycle ${cycleId} is not in state ${from}`);
  }
  await tx.auditLog.create({
    data: {
      actorType: 'system',
      action: `cycle.${event}`,
      entity: 'cycle',
      entityId: cycleId,
      before: { status: from },
      after: { status: to },
    },
  });
  return to;
}
