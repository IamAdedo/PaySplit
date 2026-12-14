import { postPayoutRefund } from '@paysplit/ledger';

import { settleCycle, completePayout, dispatchPayout } from './executor';
import type { WorkerDeps } from './deps';
import { killSwitchEnabled } from './kill-switch';
import { postLedger } from './ledger-posting';
import { recoverUnfinishedSplits } from './split-executor';

/** Failed payouts retry for 24 hours before being refunded (D5). */
export const RETRY_WINDOW_MS = 24 * 60 * 60 * 1000;

/**
 * Periodic recovery job (D5): reconciles pending transfers via the provider,
 * retries failed payouts with their original reference, and refunds payouts
 * whose retry window has expired.
 */
export async function processFailedPayouts(
  deps: WorkerDeps,
): Promise<{ retried: number; refunded: number; reconciled: number }> {
  if (await killSwitchEnabled(deps)) {
    return { retried: 0, refunded: 0, reconciled: 0 };
  }
  let retried = 0;
  let refunded = 0;
  let reconciled = 0;

  const pending = await deps.prisma.payout.findMany({ where: { status: 'pending' } });
  for (const payout of pending) {
    const state = await deps.payment.verifyTransfer(payout.reference);
    if (state.status === 'success') {
      await completePayout(deps, payout.id, state.providerRef);
      reconciled += 1;
    } else if (state.status === 'failed') {
      await deps.prisma.payout.update({
        where: { id: payout.id },
        data: { status: 'failed_retryable' },
      });
    }
  }

  const now = deps.now();
  const retryable = await deps.prisma.payout.findMany({ where: { status: 'failed_retryable' } });
  for (const payout of retryable) {
    const firstAttempt = payout.firstAttemptAt ?? payout.createdAt;
    if (now.getTime() - firstAttempt.getTime() >= RETRY_WINDOW_MS) {
      await deps.prisma.payout.update({
        where: { id: payout.id },
        data: { status: 'refund_due' },
      });
      refunded += 1;
    } else {
      await dispatchPayout(deps, payout.id);
      retried += 1;
    }
  }

  const refundDue = await deps.prisma.payout.findMany({ where: { status: 'refund_due' } });
  for (const payout of refundDue) {
    await refundPayout(deps, payout.id);
  }

  // Split transfers have their own retry path: failed or pending beneficiary
  // transfers are re-checked with the provider and posted when they succeed.
  reconciled += await recoverUnfinishedSplits(deps);

  return { retried, refunded, reconciled };
}

/**
 * Refunds a failed payout to the user's bank account. The refund reference is
 * derived deterministically from the payout reference so a retry can never
 * create a second refund transfer.
 */
export async function refundPayout(deps: WorkerDeps, payoutId: string): Promise<void> {
  const payout = await deps.prisma.payout.findUniqueOrThrow({
    where: { id: payoutId },
    include: { cycle: true },
  });
  if (payout.status !== 'refund_due') {
    return;
  }

  const bankLink = await deps.prisma.bankLink.findFirstOrThrow({
    where: { userId: payout.cycle.userId, status: 'active' },
    orderBy: { createdAt: 'desc' },
  });
  const recipient = await deps.payment.createRecipient({
    bankCode: bankLink.bankCode,
    accountNumber: deps.encryption.decrypt(bankLink.accountNumberEnc),
    name: bankLink.accountName,
  });

  const refundedKobo = Number(payout.amountKobo) + Number(payout.feeKobo);
  const result = await deps.payment.transfer({
    recipientCode: recipient.recipientCode,
    amountKobo: refundedKobo,
    reference: `refund_${payout.reference}`,
    reason: `PaySplit refund for payout ${payout.id}`,
  });
  if (result.status !== 'success') {
    return;
  }

  await deps.prisma.$transaction(async (tx) => {
    const updated = await tx.payout.updateMany({
      where: { id: payoutId, status: 'refund_due' },
      data: { status: 'refunded' },
    });
    if (updated.count !== 1) {
      return;
    }
    await postLedger(
      tx,
      postPayoutRefund({
        userId: payout.cycle.userId,
        refundedKobo,
        idempotencyKey: `refund:${payout.id}`,
        cycleId: payout.cycleId,
      }),
    );
  });

  await settleCycle(deps, payout.cycleId);
}
