import { postWalletToSalary } from '@paysplit/ledger';

import type { WorkerDeps } from './deps';
import { postLedger } from './ledger-posting';

/**
 * Posts pending wallet-to-salary movements (PRD v2 FR-11). The ledger entries
 * and the status update commit in one transaction, and the movement id is the
 * idempotency key so a retry cannot move the same funds twice.
 */
export async function processPendingWalletMovements(
  deps: WorkerDeps,
): Promise<{ processed: number }> {
  const movements = await deps.prisma.walletMovement.findMany({
    where: { status: 'pending', direction: 'to_salary' },
    orderBy: { createdAt: 'asc' },
    take: 10,
  });

  let processed = 0;
  for (const movement of movements) {
    try {
      await deps.prisma.$transaction(async (tx) => {
        const claimed = await tx.walletMovement.updateMany({
          where: { id: movement.id, status: 'pending' },
          data: { status: 'success' },
        });
        if (claimed.count !== 1) {
          return;
        }
        await postLedger(
          tx,
          postWalletToSalary({
            walletId: movement.walletId,
            amountKobo: Number(movement.amountKobo),
            idempotencyKey: `wallet-movement:${movement.id}`,
          }),
        );
      });
      processed += 1;
    } catch {
      await deps.prisma.walletMovement.update({
        where: { id: movement.id },
        data: { status: 'failed' },
      });
    }
  }

  return { processed };
}
