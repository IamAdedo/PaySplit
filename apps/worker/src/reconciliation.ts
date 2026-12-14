import { postPayoutReversal } from '@paysplit/ledger';

import { completePayout, settleCycle } from './executor';
import type { WorkerDeps } from './deps';
import { postLedger } from './ledger-posting';
import { recoverUnfinishedSplits } from './split-executor';

export type ReconciliationReport = {
  payoutsChecked: number;
  cyclesChecked: number;
  discrepancies: number;
};

/**
 * Daily reconciliation (D7): compares local payout/ledger state against
 * provider records, heals safe mismatches, handles reversals, and records
 * every discrepancy for the admin console.
 */
export async function reconcileDaily(deps: WorkerDeps): Promise<ReconciliationReport> {
  let payoutsChecked = 0;
  let discrepancies = 0;

  const payouts = await deps.prisma.payout.findMany({
    where: { status: { in: ['pending', 'submitted', 'failed_retryable', 'success'] } },
  });
  for (const payout of payouts) {
    payoutsChecked += 1;
    let providerStatus: string;
    let providerRef = '';
    try {
      const providerState = await deps.payment.verifyTransfer(payout.reference);
      providerStatus = providerState.status;
      providerRef = providerState.providerRef;
    } catch {
      discrepancies += 1;
      await recordDiscrepancy(deps, 'payout', payout.id, 'provider_lookup_failed');
      continue;
    }

    if (providerStatus === 'success' && payout.status !== 'success') {
      await completePayout(deps, payout.id, providerRef);
      await settleCycle(deps, payout.cycleId);
      discrepancies += 1;
      await recordDiscrepancy(
        deps,
        'payout',
        payout.id,
        `provider reports success but local status was ${payout.status}`,
      );
    } else if (providerStatus === 'reversed' && payout.status === 'success') {
      if (await handleReversal(deps, payout.id)) {
        discrepancies += 1;
      }
    } else if (providerStatus === 'failed' && payout.status === 'success') {
      discrepancies += 1;
      await recordDiscrepancy(
        deps,
        'payout',
        payout.id,
        'provider reports failure but local status is success',
      );
    }
  }

  let cyclesChecked = 0;
  const cycles = await deps.prisma.cycle.findMany({
    where: { status: { in: ['completed', 'completed_with_issues'] } },
  });
  for (const cycle of cycles) {
    cyclesChecked += 1;
    const reversedPayouts = await deps.prisma.payout.count({
      where: { cycleId: cycle.id, status: 'reversed' },
    });
    if (reversedPayouts > 0) {
      // A reversal temporarily returns funds to the provider balance until
      // the refund transfer is posted; do not flag it as a discrepancy.
      continue;
    }
    const entries = await deps.prisma.ledgerEntry.findMany({
      where: {
        transaction: { cycleId: cycle.id },
        account: { code: 'provider:balance' },
      },
    });
    const net = entries.reduce((total, entry) => total + entry.amountKobo, 0n);
    if (net !== 0n) {
      discrepancies += 1;
      await recordDiscrepancy(
        deps,
        'cycle',
        cycle.id,
        `provider balance is not cleared: ${net.toString()}`,
      );
    }
  }

  // Split transfers that never reached a final state are retried/reconciled.
  discrepancies += await recoverUnfinishedSplits(deps);

  return { payoutsChecked, cyclesChecked, discrepancies };
}

/**
 * Handles a provider-side reversal of a successful payout: marks the payout
 * reversed, posts the reversing ledger entries, audits and notifies the user
 * (PRD §7.3). Returns false when the payout was already handled.
 */
export async function handleReversal(deps: WorkerDeps, payoutId: string): Promise<boolean> {
  const payout = await deps.prisma.payout.findUniqueOrThrow({
    where: { id: payoutId },
    include: { cycle: true },
  });

  return deps.prisma.$transaction(async (tx) => {
    const updated = await tx.payout.updateMany({
      where: { id: payoutId, status: 'success' },
      data: { status: 'reversed' },
    });
    if (updated.count !== 1) {
      return false;
    }
    await postLedger(
      tx,
      postPayoutReversal({
        destinationId: payout.destinationId,
        payoutKobo: Number(payout.amountKobo),
        idempotencyKey: `reversal:${payoutId}`,
        cycleId: payout.cycleId,
      }),
    );
    await tx.auditLog.create({
      data: {
        actorType: 'system',
        action: 'payout.reversed',
        entity: 'payout',
        entityId: payoutId,
        before: { status: 'success' },
        after: { status: 'reversed' },
      },
    });
    await tx.notification.create({
      data: {
        userId: payout.cycle.userId,
        channel: 'email',
        template: 'payout_reversed',
        status: 'pending',
      },
    });
    return true;
  });
}

async function recordDiscrepancy(
  deps: WorkerDeps,
  entity: string,
  entityId: string,
  detail: string,
): Promise<void> {
  await deps.prisma.auditLog.create({
    data: {
      actorType: 'system',
      action: 'reconciliation.mismatch',
      entity,
      entityId,
      after: { detail },
    },
  });
}
