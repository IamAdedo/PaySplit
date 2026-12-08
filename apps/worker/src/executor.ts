import { randomUUID } from 'node:crypto';

import { postDirectDebit, postPayout, postProviderFee } from '@paysplit/ledger';
import { isMandateDebitAllowed } from '@paysplit/shared';
import type { MandateState } from '@paysplit/shared';

import { moveCycle } from './cycle';
import type { WorkerDeps } from './deps';
import { postLedger } from './ledger-posting';

export const MAX_DEBIT_ATTEMPTS = 3;

/**
 * Advances a cycle through the post-cancel-window states (D3, D4): balance
 * check, exact-allocation debit, then idempotent payout dispatch.
 */
export async function executeCycle(deps: WorkerDeps, cycleId: string): Promise<void> {
  let cycle = await deps.prisma.cycle.findUnique({ where: { id: cycleId } });
  if (!cycle) {
    throw new Error(`cycle ${cycleId} not found`);
  }

  if (cycle.status === 'cancel_window') {
    if (!cycle.executeAt || cycle.executeAt > deps.now()) {
      return;
    }
    if (await cycleExceedsLimits(deps, cycle)) {
      return;
    }
    const balance = await deps.getBalance(cycle.userId);
    const sufficient = balance >= Number(cycle.totalDebitKobo);
    await deps.prisma.$transaction((tx) =>
      sufficient
        ? moveCycle(tx, cycleId, 'cancel_window', 'execute', 'balance_sufficient')
        : moveCycle(tx, cycleId, 'cancel_window', 'execute', 'balance_insufficient'),
    );
    cycle = await deps.prisma.cycle.findUniqueOrThrow({ where: { id: cycleId } });
  }

  if (cycle.status === 'debiting') {
    await performDebit(deps, cycleId);
    cycle = await deps.prisma.cycle.findUniqueOrThrow({ where: { id: cycleId } });
  }

  if (cycle.status === 'paying') {
    await dispatchCyclePayouts(deps, cycleId);
    await settleCycle(deps, cycleId);
  }
}

/**
 * Enforces the per-cycle and per-recipient caps (S7). A cycle that would
 * exceed them is safely canceled and audited instead of debited.
 */
async function cycleExceedsLimits(
  deps: WorkerDeps,
  cycle: { id: string; totalDebitKobo: bigint },
): Promise<boolean> {
  const lines = await deps.prisma.cycleLine.findMany({
    where: { cycleId: cycle.id },
    select: { payoutKobo: true },
  });
  const exceedsCycle = Number(cycle.totalDebitKobo) > deps.maxCycleDebitKobo;
  const exceedsRecipient = lines.some(
    (line) => Number(line.payoutKobo) > deps.maxRecipientPayoutKobo,
  );
  if (!exceedsCycle && !exceedsRecipient) {
    return false;
  }

  await deps.prisma.$transaction(async (tx) => {
    await moveCycle(tx, cycle.id, 'cancel_window', 'cancel');
    await tx.auditLog.create({
      data: {
        actorType: 'system',
        action: 'cycle.limit_exceeded',
        entity: 'cycle',
        entityId: cycle.id,
        after: {
          totalDebitKobo: Number(cycle.totalDebitKobo),
          maxCycleDebitKobo: deps.maxCycleDebitKobo,
          maxRecipientPayoutKobo: deps.maxRecipientPayoutKobo,
          exceedsCycle,
          exceedsRecipient,
        },
      },
    });
  });
  return true;
}

/**
 * Charges the mandate for exactly `total_debit_kobo`. The debit reference is
 * persisted before the first provider call and reused for every retry.
 */
export async function performDebit(deps: WorkerDeps, cycleId: string): Promise<void> {
  const cycle = await deps.prisma.cycle.findUniqueOrThrow({ where: { id: cycleId } });

  if (cycle.totalDebitKobo === 0n) {
    await deps.prisma.$transaction(async (tx) => {
      await moveCycle(tx, cycleId, 'debiting', 'charge_success');
    });
    return;
  }

  let debit = await deps.prisma.debit.findFirst({ where: { cycleId } });
  if (!debit) {
    const mandate = await deps.prisma.mandate.findFirst({
      where: { bankLink: { userId: cycle.userId }, status: 'active' },
      orderBy: { createdAt: 'desc' },
    });
    if (!mandate) {
      throw new Error(`no active mandate for cycle ${cycleId}`);
    }
    if (
      !isMandateDebitAllowed(
        { status: mandate.status as MandateState, firstDebitAfter: mandate.firstDebitAfter },
        deps.now(),
      )
    ) {
      throw new Error(`mandate first-debit delay has not elapsed for cycle ${cycleId}`);
    }
    debit = await deps.prisma.debit.create({
      data: {
        cycleId,
        amountKobo: cycle.totalDebitKobo,
        reference: `dbt_${randomUUID()}`,
        status: 'pending',
      },
    });
  }
  if (debit.status === 'success') {
    return;
  }

  const mandate = await deps.prisma.mandate.findFirstOrThrow({
    where: { bankLink: { userId: cycle.userId } },
    orderBy: { createdAt: 'desc' },
  });

  for (let attempt = debit.attempts; attempt < MAX_DEBIT_ATTEMPTS; attempt += 1) {
    const result = await deps.payment.chargeMandate({
      authorizationCode: deps.encryption.decrypt(mandate.authorizationCodeEnc),
      email: mandate.authEmail,
      amountKobo: Number(debit.amountKobo),
      reference: debit.reference,
    });
    if (result.status === 'success') {
      await completeDebit(deps, cycleId, debit.id, result.providerRef);
      return;
    }
    debit = await deps.prisma.debit.update({
      where: { id: debit.id },
      data: { attempts: { increment: 1 }, status: 'failed', providerRef: result.providerRef },
    });
  }

  await deps.prisma.$transaction(async (tx) => {
    const current = await tx.cycle.findUniqueOrThrow({ where: { id: cycleId } });
    if (current.status !== 'debiting') {
      return;
    }
    await moveCycle(tx, cycleId, 'debiting', 'charge_failed', 'retries_exhausted');
  });
}

async function completeDebit(
  deps: WorkerDeps,
  cycleId: string,
  debitId: string,
  providerRef: string,
): Promise<void> {
  const debit = await deps.prisma.debit.findUniqueOrThrow({ where: { id: debitId } });
  const cycle = await deps.prisma.cycle.findUniqueOrThrow({ where: { id: cycleId } });

  await deps.prisma.$transaction(async (tx) => {
    const updated = await tx.debit.updateMany({
      where: { id: debitId, status: { not: 'success' } },
      data: { status: 'success', providerRef },
    });
    if (updated.count !== 1) {
      return;
    }

    await postLedger(
      tx,
      postDirectDebit({
        userId: cycle.userId,
        totalDebitKobo: Number(debit.amountKobo),
        idempotencyKey: `debit:${debit.id}`,
        cycleId,
      }),
    );
    if (deps.debitFeeKobo > 0) {
      await postLedger(
        tx,
        postProviderFee({
          feeKobo: deps.debitFeeKobo,
          idempotencyKey: `debit-fee:${debit.id}`,
          cycleId,
        }),
      );
    }

    await moveCycle(tx, cycleId, 'debiting', 'charge_success');

    const lines = await tx.cycleLine.findMany({
      where: { cycleId, payoutKobo: { gt: 0n } },
      orderBy: { id: 'asc' },
    });
    for (const line of lines) {
      const existing = await tx.payout.findFirst({ where: { cycleLineId: line.id } });
      if (existing) {
        continue;
      }
      await tx.payout.create({
        data: {
          cycleId,
          cycleLineId: line.id,
          destinationId: line.destinationId,
          amountKobo: line.payoutKobo,
          feeKobo: line.feeKobo,
          reference: `pyt_${randomUUID()}`,
          status: 'queued',
        },
      });
    }
  });
}

/** Dispatches every queued/retryable payout of a cycle. */
export async function dispatchCyclePayouts(deps: WorkerDeps, cycleId: string): Promise<void> {
  const payouts = await deps.prisma.payout.findMany({
    where: { cycleId, status: { in: ['queued', 'submitted', 'failed_retryable'] } },
    orderBy: { createdAt: 'asc' },
  });
  for (const payout of payouts) {
    await dispatchPayout(deps, payout.id);
  }
}

/**
 * Submits one payout to the provider. The payout reference is immutable:
 * retries always reuse it (D4).
 */
export async function dispatchPayout(deps: WorkerDeps, payoutId: string): Promise<void> {
  const payout = await deps.prisma.payout.findUniqueOrThrow({
    where: { id: payoutId },
    include: { destination: true },
  });
  if (!['queued', 'submitted', 'failed_retryable'].includes(payout.status)) {
    return;
  }

  const claimed = await deps.prisma.payout.updateMany({
    where: { id: payoutId, status: payout.status },
    data: {
      status: 'submitted',
      firstAttemptAt: payout.firstAttemptAt ?? deps.now(),
      attempts: { increment: 1 },
    },
  });
  if (claimed.count !== 1) {
    return;
  }

  let recipientCode = payout.destination.providerRecipientCode;
  if (!recipientCode) {
    const created = await deps.payment.createRecipient({
      bankCode: payout.destination.bankCode,
      accountNumber: deps.encryption.decrypt(payout.destination.accountNumberEnc),
      name: payout.destination.accountName,
    });
    await deps.prisma.destination.update({
      where: { id: payout.destinationId },
      data: { providerRecipientCode: created.recipientCode },
    });
    recipientCode = created.recipientCode;
  }

  const result = await deps.payment.transfer({
    recipientCode,
    amountKobo: Number(payout.amountKobo),
    reference: payout.reference,
    reason: `PaySplit payout ${payout.id}`,
  });

  if (result.status === 'success') {
    await completePayout(deps, payoutId, result.providerRef);
  } else if (result.status === 'pending') {
    await deps.prisma.payout.update({
      where: { id: payoutId },
      data: { status: 'pending', providerRef: result.providerRef },
    });
  } else {
    await deps.prisma.payout.update({
      where: { id: payoutId },
      data: { status: 'failed_retryable', providerRef: result.providerRef },
    });
  }
}

/** Marks a payout successful and posts its ledger entries atomically. */
export async function completePayout(
  deps: WorkerDeps,
  payoutId: string,
  providerRef: string,
): Promise<void> {
  const payout = await deps.prisma.payout.findUniqueOrThrow({ where: { id: payoutId } });
  await deps.prisma.$transaction(async (tx) => {
    const updated = await tx.payout.updateMany({
      where: { id: payoutId, status: { notIn: ['success', 'refunded', 'reversed'] } },
      data: { status: 'success', providerRef },
    });
    if (updated.count !== 1) {
      return;
    }
    await postLedger(
      tx,
      postPayout({
        destinationId: payout.destinationId,
        payoutKobo: Number(payout.amountKobo),
        idempotencyKey: `payout:${payoutId}`,
        cycleId: payout.cycleId,
      }),
    );
    if (payout.feeKobo > 0n) {
      await postLedger(
        tx,
        postProviderFee({
          feeKobo: Number(payout.feeKobo),
          idempotencyKey: `payout-fee:${payoutId}`,
          cycleId: payout.cycleId,
        }),
      );
    }
  });
}

/** Completes the cycle once every payout is settled (D4). */
export async function settleCycle(deps: WorkerDeps, cycleId: string): Promise<void> {
  const payouts = await deps.prisma.payout.findMany({ where: { cycleId } });
  const settled = payouts.every((payout) =>
    ['success', 'refunded', 'reversed'].includes(payout.status),
  );
  if (!settled) {
    return;
  }
  const hasIssues = payouts.some((payout) => payout.status !== 'success');

  await deps.prisma.$transaction(async (tx) => {
    const cycle = await tx.cycle.findUniqueOrThrow({ where: { id: cycleId } });
    if (cycle.status !== 'paying') {
      return;
    }
    await moveCycle(
      tx,
      cycleId,
      'paying',
      'payouts_settled',
      hasIssues ? 'has_issues' : 'all_success',
    );
    await tx.cycle.update({ where: { id: cycleId }, data: { completedAt: deps.now() } });
  });
}
