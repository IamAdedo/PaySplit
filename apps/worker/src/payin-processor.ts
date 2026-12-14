import { postSalaryReceipt } from '@paysplit/ledger';

import type { WorkerDeps } from './deps';
import { killSwitchEnabled } from './kill-switch';
import { postLedgerOnce } from './ledger-posting';
import { executeSplit } from './split-executor';

/**
 * Confirms pending salary pay-ins (PRD v2 §6.3, §6.6): the provider pay-in uses
 * the persisted reference, the salary receipt is posted to the ledger, and the
 * active split rules run against that salary.
 *
 * A pay-in that was confirmed but crashed before its split ran is picked up
 * again on the next tick; the split itself is unique per pay-in.
 */
export async function processPendingSalaryPayins(deps: WorkerDeps): Promise<{ processed: number }> {
  if (await killSwitchEnabled(deps)) {
    return { processed: 0 };
  }

  const payins = await deps.prisma.adminSalaryPayin.findMany({
    where: {
      OR: [{ status: 'pending' }, { status: 'confirmed', executionId: null }],
    },
    orderBy: { createdAt: 'asc' },
    take: 10,
  });

  let processed = 0;
  for (const payin of payins) {
    if (payin.status === 'pending') {
      const result = await deps.payment.payIn({
        userId: payin.userId,
        amountKobo: Number(payin.amountKobo),
        reference: payin.reference,
        narration: 'SALARY PAY-IN',
      });

      if (result.status !== 'success') {
        await deps.prisma.adminSalaryPayin.update({
          where: { id: payin.id },
          data: { status: 'failed', providerRef: result.providerRef },
        });
        continue;
      }

      const claimed = await deps.prisma.$transaction(async (tx) => {
        const updated = await tx.adminSalaryPayin.updateMany({
          where: { id: payin.id, status: 'pending' },
          data: { status: 'confirmed', providerRef: result.providerRef },
        });
        if (updated.count !== 1) {
          return false;
        }
        const outcome = await postLedgerOnce(
          tx,
          postSalaryReceipt({
            amountKobo: Number(payin.amountKobo),
            idempotencyKey: `payin:${payin.id}`,
          }),
        );
        if (outcome === 'conflict') {
          throw new Error('conflicting ledger posting for salary receipt');
        }
        return true;
      });
      if (!claimed) {
        // Another worker confirmed it; that worker runs the split.
        continue;
      }
    }

    // Idempotent per funding source: a crash between confirmation and this
    // call resumes the exact same execution instead of creating a second one.
    const split = await executeSplit(deps, {
      userId: payin.userId,
      salaryKobo: Number(payin.amountKobo),
      trigger: 'automatic',
      sourceKey: `payin:${payin.id}`,
    });
    await deps.prisma.adminSalaryPayin.updateMany({
      where: { id: payin.id, executionId: null },
      data: { executionId: split.executionId },
    });
    processed += 1;
  }

  return { processed };
}
