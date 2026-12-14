import { Prisma } from '@prisma/client';
import { postBeneficiaryPayout, postWalletAllocation } from '@paysplit/ledger';
import { allocateSplit } from '@paysplit/shared';

import type { WorkerDeps } from './deps';
import { killSwitchEnabled } from './kill-switch';
import { postLedgerOnce } from './ledger-posting';

/** Failed transfers are retried for this long before the funds are released. */
export const SPLIT_RETRY_WINDOW_MS = 24 * 60 * 60 * 1000;

/** Line states that still hold salary funds (they are not available again). */
export const RESERVED_LINE_STATES = ['success', 'wallet_pending', 'transfer_pending'] as const;

export type ExecuteSplitInput = {
  userId: string;
  /** The original confirmed salary payment, in kobo. */
  salaryKobo: number;
  /** Funds currently available; defaults to the salary. */
  availableKobo?: number;
  trigger: 'automatic' | 'manual';
  cycleId?: string;
  /** Immutable funding-source identity, e.g. `payin:<id>`, for exactly-once splits. */
  sourceKey?: string;
};

export type ExecuteSplitResult = { executionId: string; status: string; duplicate: boolean };

function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
}

/**
 * Executes the user's active split rules for one salary payment (PRD v2
 * §6.6): allocates with the shared engine, persists the execution and its
 * lines, credits wallet destinations in the ledger, and transfers to
 * beneficiaries with an immutable per-line reference.
 */
export async function executeSplit(
  deps: WorkerDeps,
  input: ExecuteSplitInput,
): Promise<ExecuteSplitResult> {
  const identity = [
    ...(input.cycleId ? [{ cycleId: input.cycleId }] : []),
    ...(input.sourceKey ? [{ sourceKey: input.sourceKey }] : []),
  ];
  if (identity.length > 0) {
    const existing = await deps.prisma.splitExecution.findFirst({ where: { OR: identity } });
    if (existing) {
      return { executionId: existing.id, status: existing.status, duplicate: true };
    }
  }

  const availableKobo = input.availableKobo ?? input.salaryKobo;
  let execution;
  try {
    execution = await deps.prisma.splitExecution.create({
      data: {
        userId: input.userId,
        cycleId: input.cycleId ?? null,
        sourceKey: input.sourceKey ?? null,
        trigger: input.trigger,
        salaryKobo: BigInt(input.salaryKobo),
        availableKobo: BigInt(availableKobo),
        totalAllocatedKobo: 0n,
        remainderKobo: BigInt(input.salaryKobo),
        status: 'pending',
      },
    });
  } catch (error) {
    if (isUniqueViolation(error) && identity.length > 0) {
      const existing = await deps.prisma.splitExecution.findFirst({ where: { OR: identity } });
      if (existing) {
        return { executionId: existing.id, status: existing.status, duplicate: true };
      }
    }
    throw error;
  }

  const status = await runSplitOnExecution(deps, execution.id, input.salaryKobo, availableKobo);
  return { executionId: execution.id, status, duplicate: false };
}

type LineStatusView = { status: string; allocatedKobo: bigint };

/** Final execution status derived only from what actually happened to the lines. */
function deriveExecutionStatus(lines: LineStatusView[]): string {
  if (lines.length === 0) {
    return 'successful';
  }
  if (
    lines.some((line) => line.status === 'transfer_pending' || line.status === 'wallet_pending')
  ) {
    return 'processing';
  }
  if (lines.some((line) => line.status === 'transfer_failed')) {
    return 'partially_completed';
  }
  if (lines.some((line) => line.status === 'skipped_insufficient_funds')) {
    return 'partially_completed';
  }
  return 'successful';
}

/**
 * Fills and disburses one split execution. Idempotent and resumable: the
 * execution is only moved to a final status after every line has been settled,
 * so a crash leaves it in `processing` and the recovery job picks it up again.
 */
export async function runSplitOnExecution(
  deps: WorkerDeps,
  executionId: string,
  salaryKobo: number,
  availableKobo: number,
): Promise<string> {
  const execution = await deps.prisma.splitExecution.findUniqueOrThrow({
    where: { id: executionId },
  });
  if (execution.status === 'successful' || execution.status === 'failed') {
    return execution.status;
  }

  let lines = await deps.prisma.splitExecutionLine.findMany({
    where: { executionId },
    orderBy: { createdAt: 'asc' },
  });

  if (lines.length === 0) {
    const rules = await deps.prisma.splitRule.findMany({
      where: { userId: execution.userId, status: 'active' },
      orderBy: [{ priority: 'asc' }, { createdAt: 'asc' }],
    });
    const ruleDestinations = new Map(
      rules.map((rule) => [
        rule.id,
        { walletId: rule.walletId, beneficiaryId: rule.beneficiaryId },
      ]),
    );

    const allocation = allocateSplit({
      salaryKobo,
      availableKobo,
      rules: rules.map((rule) => ({
        id: rule.id,
        destinationId: rule.walletId ?? rule.beneficiaryId ?? '',
        destinationType: rule.walletId ? ('wallet' as const) : ('beneficiary' as const),
        kind: rule.kind as 'fixed' | 'percent',
        value: Number(rule.value),
        priority: rule.priority,
        createdAt: rule.createdAt.toISOString(),
      })),
    });

    const claimed = await deps.prisma.$transaction(async (tx) => {
      const updated = await tx.splitExecution.updateMany({
        where: { id: executionId, status: 'pending' },
        data: {
          salaryKobo: BigInt(salaryKobo),
          availableKobo: BigInt(availableKobo),
          totalAllocatedKobo: BigInt(allocation.totalAllocatedKobo),
          remainderKobo: BigInt(allocation.remainderKobo),
          status: 'processing',
        },
      });
      if (updated.count !== 1) {
        return false;
      }
      await tx.splitExecutionLine.createMany({
        data: allocation.lines.map((line) => ({
          executionId,
          ruleId: line.ruleId,
          walletId: ruleDestinations.get(line.ruleId)?.walletId ?? null,
          beneficiaryId: ruleDestinations.get(line.ruleId)?.beneficiaryId ?? null,
          requestedKobo: BigInt(line.requestedKobo),
          allocatedKobo: BigInt(line.allocatedKobo),
          availableKobo: BigInt(line.availableKobo),
          status:
            line.status === 'success'
              ? ruleDestinations.get(line.ruleId)?.walletId
                ? 'wallet_pending'
                : 'transfer_pending'
              : line.status,
        })),
      });
      return true;
    });
    if (!claimed) {
      const current = await deps.prisma.splitExecution.findUniqueOrThrow({
        where: { id: executionId },
      });
      return current.status;
    }
    lines = await deps.prisma.splitExecutionLine.findMany({
      where: { executionId },
      orderBy: { createdAt: 'asc' },
    });
  }

  for (const line of lines) {
    if (line.allocatedKobo === 0n || line.status === 'success') {
      continue;
    }
    if (line.status === 'skipped_insufficient_funds') {
      continue;
    }
    if (line.walletId) {
      await settleWalletLine(deps, line.id);
    } else if (line.beneficiaryId) {
      await settleBeneficiaryLine(deps, line.id, execution.cycleId);
    }
  }

  const settledLines = await deps.prisma.splitExecutionLine.findMany({
    where: { executionId },
    select: { status: true, allocatedKobo: true },
  });
  const status = deriveExecutionStatus(settledLines);
  await deps.prisma.splitExecution.updateMany({
    where: { id: executionId, status: { notIn: ['successful', 'failed'] } },
    data: { status },
  });
  return status;
}

async function settleWalletLine(deps: WorkerDeps, lineId: string): Promise<void> {
  const line = await deps.prisma.splitExecutionLine.findUniqueOrThrow({ where: { id: lineId } });
  if (!line.walletId) {
    return;
  }
  try {
    await deps.prisma.$transaction(async (tx) => {
      const outcome = await postLedgerOnce(
        tx,
        postWalletAllocation({
          walletId: line.walletId!,
          amountKobo: Number(line.allocatedKobo),
          idempotencyKey: `split:${line.executionId}:${line.id}`,
        }),
      );
      if (outcome === 'conflict') {
        throw new Error('conflicting ledger posting for wallet allocation');
      }
      await tx.splitExecutionLine.update({
        where: { id: line.id },
        data: { status: 'success', failureReason: null },
      });
    });
  } catch (error) {
    await deps.prisma.splitExecutionLine.update({
      where: { id: line.id },
      data: {
        status: 'transfer_failed',
        failureReason: error instanceof Error ? error.message : 'wallet posting failed',
      },
    });
  }
}

async function settleBeneficiaryLine(
  deps: WorkerDeps,
  lineId: string,
  cycleId: string | null,
): Promise<void> {
  let line = await deps.prisma.splitExecutionLine.findUniqueOrThrow({ where: { id: lineId } });
  if (!line.beneficiaryId) {
    return;
  }
  const beneficiary = await deps.prisma.beneficiary.findUniqueOrThrow({
    where: { id: line.beneficiaryId },
  });

  if (!line.transferReference) {
    const reference = `spl_${line.id}`;
    await deps.prisma.splitExecutionLine.updateMany({
      where: { id: line.id, transferReference: null },
      data: { transferReference: reference },
    });
    line = await deps.prisma.splitExecutionLine.findUniqueOrThrow({ where: { id: line.id } });
  }
  const reference = line.transferReference!;

  // A previous attempt may already have reached the provider: never send a
  // second transfer before checking the immutable reference.
  if (line.attempts > 0) {
    let providerState: { status: string };
    try {
      providerState = await deps.payment.verifyTransfer(reference);
    } catch {
      // Unknown state: keep the funds reserved and retry the lookup later
      // instead of risking a duplicate transfer.
      await deps.prisma.splitExecutionLine.update({
        where: { id: line.id },
        data: { status: 'transfer_pending' },
      });
      return;
    }
    if (providerState.status === 'success') {
      await postBeneficiarySuccess(
        deps,
        line.id,
        beneficiary.id,
        Number(line.allocatedKobo),
        cycleId,
      );
      return;
    }
    if (providerState.status === 'pending') {
      await deps.prisma.splitExecutionLine.update({
        where: { id: line.id },
        data: { status: 'transfer_pending' },
      });
      return;
    }
    if (providerState.status !== 'failed') {
      // Reversed/unknown: do not send money again automatically.
      await deps.prisma.splitExecutionLine.update({
        where: { id: line.id },
        data: { status: 'transfer_pending', failureReason: `provider_${providerState.status}` },
      });
      return;
    }
    const firstAttempt = line.lastAttemptAt ?? line.createdAt;
    if (deps.now().getTime() - firstAttempt.getTime() >= SPLIT_RETRY_WINDOW_MS) {
      await deps.prisma.splitExecutionLine.update({
        where: { id: line.id },
        data: { status: 'transfer_failed', failureReason: 'retry_window_expired' },
      });
      return;
    }
  }

  let recipientCode = beneficiary.providerRecipientCode;
  if (!recipientCode) {
    const created = await deps.payment.createRecipient({
      bankCode: beneficiary.bankCode,
      accountNumber: deps.encryption.decrypt(beneficiary.accountNumberEnc),
      name: beneficiary.accountName,
    });
    await deps.prisma.beneficiary.update({
      where: { id: beneficiary.id },
      data: { providerRecipientCode: created.recipientCode },
    });
    recipientCode = created.recipientCode;
  }

  try {
    const transfer = await deps.payment.transfer({
      recipientCode,
      amountKobo: Number(line.allocatedKobo),
      reference,
      reason: `PaySplit split ${line.executionId}`,
    });
    if (transfer.status === 'success') {
      await postBeneficiarySuccess(
        deps,
        line.id,
        beneficiary.id,
        Number(line.allocatedKobo),
        cycleId,
      );
      return;
    }
    await deps.prisma.splitExecutionLine.update({
      where: { id: line.id },
      data: {
        status: transfer.status === 'pending' ? 'transfer_pending' : 'transfer_failed',
        attempts: { increment: 1 },
        lastAttemptAt: deps.now(),
      },
    });
  } catch (error) {
    await deps.prisma.splitExecutionLine.update({
      where: { id: line.id },
      data: {
        status: 'transfer_pending',
        attempts: { increment: 1 },
        lastAttemptAt: deps.now(),
        failureReason: error instanceof Error ? error.message : 'transfer request failed',
      },
    });
  }
}

async function postBeneficiarySuccess(
  deps: WorkerDeps,
  lineId: string,
  beneficiaryId: string,
  amountKobo: number,
  cycleId: string | null,
): Promise<void> {
  const line = await deps.prisma.splitExecutionLine.findUniqueOrThrow({ where: { id: lineId } });
  await deps.prisma.$transaction(async (tx) => {
    const outcome = await postLedgerOnce(
      tx,
      postBeneficiaryPayout({
        beneficiaryId,
        amountKobo,
        idempotencyKey: `split:${line.executionId}:${line.id}`,
        cycleId: cycleId ?? undefined,
      }),
    );
    if (outcome === 'conflict') {
      throw new Error('conflicting ledger posting for beneficiary payout');
    }
    await tx.splitExecutionLine.update({
      where: { id: line.id },
      data: { status: 'success', failureReason: null },
    });
  });
}

/**
 * Processes manual Run Now requests and resumes executions interrupted by a
 * crash: any execution still holding unresolved lines is picked up again.
 */
export async function processPendingManualSplits(deps: WorkerDeps): Promise<{ processed: number }> {
  if (await killSwitchEnabled(deps)) {
    return { processed: 0 };
  }

  const pending = await deps.prisma.splitExecution.findMany({
    where: { status: 'pending', trigger: 'manual' },
    orderBy: { createdAt: 'asc' },
    take: 10,
  });

  let processed = 0;
  for (const request of pending) {
    const available = await unallocatedSalaryKobo(deps, request.userId);
    if (available <= 0) {
      await deps.prisma.splitExecution.update({
        where: { id: request.id },
        data: { status: 'failed' },
      });
      continue;
    }
    await runSplitOnExecution(deps, request.id, available, available);
    processed += 1;
  }

  const resumed = await recoverUnfinishedSplits(deps, 10);
  return { processed: processed + resumed };
}

/** Retries or reconciles split lines whose transfer never reached a final state. */
export async function recoverUnfinishedSplits(deps: WorkerDeps, take = 10): Promise<number> {
  if (await killSwitchEnabled(deps)) {
    return 0;
  }
  const retryCutoff = new Date(deps.now().getTime() - SPLIT_RETRY_WINDOW_MS);
  const unfinished = await deps.prisma.splitExecution.findMany({
    where: {
      OR: [
        {
          status: 'processing',
          lines: { some: { status: { in: ['wallet_pending', 'transfer_pending'] } } },
        },
        {
          status: { in: ['processing', 'partially_completed'] },
          lines: {
            some: {
              status: 'transfer_failed',
              OR: [{ lastAttemptAt: null }, { lastAttemptAt: { gte: retryCutoff } }],
            },
          },
        },
      ],
    },
    orderBy: { createdAt: 'asc' },
    take,
  });

  let resumed = 0;
  for (const execution of unfinished) {
    await runSplitOnExecution(
      deps,
      execution.id,
      Number(execution.salaryKobo),
      Number(execution.availableKobo),
    );
    resumed += 1;
  }
  return resumed;
}

/** Confirmed salary pay-ins minus what executions still hold. */
export async function unallocatedSalaryKobo(deps: WorkerDeps, userId: string): Promise<number> {
  const [received, allocated] = await Promise.all([
    deps.prisma.adminSalaryPayin.aggregate({
      where: { userId, status: 'confirmed' },
      _sum: { amountKobo: true },
    }),
    deps.prisma.splitExecutionLine.aggregate({
      where: {
        execution: { userId },
        status: { in: [...RESERVED_LINE_STATES] },
      },
      _sum: { allocatedKobo: true },
    }),
  ]);
  return Math.max(
    0,
    Number(received._sum.amountKobo ?? 0n) - Number(allocated._sum.allocatedKobo ?? 0n),
  );
}
