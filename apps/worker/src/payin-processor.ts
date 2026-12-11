import { postSalaryReceipt } from '@paysplit/ledger';

import type { WorkerDeps } from './deps';
import { postLedger } from './ledger-posting';
import { executeSplit } from './split-executor';

/**
 * Confirms pending salary pay-ins (PRD v2 §6.3, §6.6): the provider pay-in uses
 * the persisted reference, the salary receipt is posted to the ledger, and the
 * active split rules run against that salary.
 */
export async function processPendingSalaryPayins(deps: WorkerDeps): Promise<{ processed: number }> {
  const payins = await deps.prisma.adminSalaryPayin.findMany({
    where: { status: 'pending' },
    orderBy: { createdAt: 'asc' },
    take: 10,
  });

  let processed = 0;
  for (const payin of payins) {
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
      await postLedger(
        tx,
        postSalaryReceipt({
          amountKobo: Number(payin.amountKobo),
          idempotencyKey: `payin:${payin.id}`,
        }),
      );
      return true;
    });
    if (!claimed) {
      continue;
    }

    const split = await executeSplit(deps, {
      userId: payin.userId,
      salaryKobo: Number(payin.amountKobo),
      trigger: 'automatic',
    });
    await deps.prisma.adminSalaryPayin.update({
      where: { id: payin.id },
      data: { executionId: split.executionId },
    });
    processed += 1;
  }

  return { processed };
}
