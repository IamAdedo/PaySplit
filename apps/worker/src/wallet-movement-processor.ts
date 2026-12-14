import { postWalletToSalary } from '@paysplit/ledger';

import type { WorkerDeps } from './deps';
import { killSwitchEnabled } from './kill-switch';
import { postLedgerOnce } from './ledger-posting';

/**
 * Posts pending wallet-to-salary movements (PRD v2 FR-11).
 *
 * Each movement is re-validated under a row lock: the wallet balance minus all
 * other pending outbound movements must still cover it. That closes the race
 * where two requests both pass the API check and the second overdraws the
 * wallet. The ledger entries and the status update commit in one transaction,
 * and the movement id is the idempotency key so a retry cannot move the same
 * funds twice.
 */
export async function processPendingWalletMovements(
  deps: WorkerDeps,
): Promise<{ processed: number }> {
  if (await killSwitchEnabled(deps)) {
    return { processed: 0 };
  }

  const movements = await deps.prisma.walletMovement.findMany({
    where: { status: 'pending', direction: 'to_salary' },
    orderBy: { createdAt: 'asc' },
    take: 10,
  });

  let processed = 0;
  for (const movement of movements) {
    try {
      const posted = await deps.prisma.$transaction(async (tx) => {
        // Lock this movement first: a concurrent worker may have settled it.
        const locked = await tx.$queryRaw<Array<{ status: string }>>`
          SELECT "status" FROM "wallet_movements" WHERE "id" = ${movement.id}::uuid FOR UPDATE
        `;
        if (locked[0]?.status !== 'pending') {
          return false;
        }

        // Serialize every movement for this wallet, then re-check its balance.
        await tx.$queryRaw`
          SELECT "id" FROM "wallets" WHERE "id" = ${movement.walletId}::uuid FOR UPDATE
        `;
        const account = await tx.ledgerAccount.findUnique({
          where: { code: `ext:wallet:${movement.walletId}` },
        });
        const balance = account
          ? Number(
              (
                await tx.ledgerEntry.aggregate({
                  where: { accountId: account.id },
                  _sum: { amountKobo: true },
                })
              )._sum.amountKobo ?? 0n,
            )
          : 0;
        const otherPending = await tx.walletMovement.aggregate({
          where: {
            walletId: movement.walletId,
            direction: 'to_salary',
            status: { in: ['pending', 'processing'] },
            id: { not: movement.id },
          },
          _sum: { amountKobo: true },
        });
        const available = balance - Number(otherPending._sum.amountKobo ?? 0n);
        if (Number(movement.amountKobo) > available) {
          await tx.walletMovement.update({
            where: { id: movement.id },
            data: { status: 'failed' },
          });
          return false;
        }

        const outcome = await postLedgerOnce(
          tx,
          postWalletToSalary({
            walletId: movement.walletId,
            amountKobo: Number(movement.amountKobo),
            idempotencyKey: `wallet-movement:${movement.id}`,
          }),
        );
        if (outcome === 'conflict') {
          throw new Error('conflicting ledger posting for wallet movement');
        }
        await tx.walletMovement.update({
          where: { id: movement.id },
          data: { status: 'success' },
        });
        return true;
      });
      if (posted) {
        processed += 1;
      }
    } catch {
      await deps.prisma.walletMovement.updateMany({
        where: { id: movement.id, status: { in: ['pending', 'processing'] } },
        data: { status: 'failed' },
      });
    }
  }

  return { processed };
}
