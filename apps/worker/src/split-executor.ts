import { postBeneficiaryPayout, postWalletAllocation } from '@paysplit/ledger';
import { allocateSplit } from '@paysplit/shared';

import type { WorkerDeps } from './deps';
import { postLedger } from './ledger-posting';

export type ExecuteSplitInput = {
  userId: string;
  /** The original confirmed salary payment, in kobo. */
  salaryKobo: number;
  /** Funds currently available; defaults to the salary. */
  availableKobo?: number;
  trigger: 'automatic' | 'manual';
  cycleId?: string;
};

export type ExecuteSplitResult = { executionId: string; status: string; duplicate: boolean };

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
  if (input.cycleId) {
    const existing = await deps.prisma.splitExecution.findUnique({
      where: { cycleId: input.cycleId },
    });
    if (existing) {
      return { executionId: existing.id, status: existing.status, duplicate: true };
    }
  }

  const availableKobo = input.availableKobo ?? input.salaryKobo;
  const execution = await deps.prisma.splitExecution.create({
    data: {
      userId: input.userId,
      cycleId: input.cycleId ?? null,
      trigger: input.trigger,
      salaryKobo: BigInt(input.salaryKobo),
      availableKobo: BigInt(availableKobo),
      totalAllocatedKobo: 0n,
      remainderKobo: BigInt(input.salaryKobo),
      status: 'pending',
    },
  });

  const status = await runSplitOnExecution(deps, execution.id, input.salaryKobo, availableKobo);
  return { executionId: execution.id, status, duplicate: false };
}

/**
 * Fills and disburses one pending split execution. Idempotent: a non-pending
 * execution is returned as-is, and the conditional status claim means only
 * one caller can process a request.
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
  if (execution.status !== 'pending') {
    return execution.status;
  }

  const rules = await deps.prisma.splitRule.findMany({
    where: { userId: execution.userId, status: 'active' },
    orderBy: [{ priority: 'asc' }, { createdAt: 'asc' }],
  });
  const ruleDestinations = new Map(
    rules.map((rule) => [rule.id, { walletId: rule.walletId, beneficiaryId: rule.beneficiaryId }]),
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

  const claimed = await deps.prisma.splitExecution.updateMany({
    where: { id: executionId, status: 'pending' },
    data: {
      salaryKobo: BigInt(salaryKobo),
      availableKobo: BigInt(availableKobo),
      totalAllocatedKobo: BigInt(allocation.totalAllocatedKobo),
      remainderKobo: BigInt(allocation.remainderKobo),
      status: allocation.status,
    },
  });
  if (claimed.count !== 1) {
    const current = await deps.prisma.splitExecution.findUniqueOrThrow({
      where: { id: executionId },
    });
    return current.status;
  }

  await deps.prisma.splitExecutionLine.createMany({
    data: allocation.lines.map((line) => ({
      executionId,
      ruleId: line.ruleId,
      walletId: ruleDestinations.get(line.ruleId)?.walletId ?? null,
      beneficiaryId: ruleDestinations.get(line.ruleId)?.beneficiaryId ?? null,
      requestedKobo: BigInt(line.requestedKobo),
      allocatedKobo: BigInt(line.allocatedKobo),
      availableKobo: BigInt(line.availableKobo),
      status: line.status,
    })),
  });

  const lines = await deps.prisma.splitExecutionLine.findMany({ where: { executionId } });
  let executionStatus: string = allocation.status;

  for (const line of lines) {
    if (line.status !== 'success' || line.allocatedKobo === 0n) {
      continue;
    }

    if (line.walletId) {
      const walletId = line.walletId;
      await deps.prisma.$transaction(async (tx) => {
        await postLedger(
          tx,
          postWalletAllocation({
            walletId,
            amountKobo: Number(line.allocatedKobo),
            idempotencyKey: `split:${executionId}:${line.id}`,
            cycleId: execution.cycleId ?? undefined,
          }),
        );
      });
      continue;
    }

    if (line.beneficiaryId) {
      const beneficiary = await deps.prisma.beneficiary.findUniqueOrThrow({
        where: { id: line.beneficiaryId },
      });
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

      const reference = `spl_${line.id}`;
      await deps.prisma.splitExecutionLine.updateMany({
        where: { id: line.id, transferReference: null },
        data: { transferReference: reference },
      });
      const transfer = await deps.payment.transfer({
        recipientCode,
        amountKobo: Number(line.allocatedKobo),
        reference,
        reason: `PaySplit split ${executionId}`,
      });

      if (transfer.status === 'success') {
        await deps.prisma.$transaction(async (tx) => {
          await postLedger(
            tx,
            postBeneficiaryPayout({
              beneficiaryId: beneficiary.id,
              amountKobo: Number(line.allocatedKobo),
              idempotencyKey: `split:${executionId}:${line.id}`,
              cycleId: execution.cycleId ?? undefined,
            }),
          );
        });
      } else {
        await deps.prisma.splitExecutionLine.update({
          where: { id: line.id },
          data: { status: `transfer_${transfer.status}` },
        });
        executionStatus = 'partially_completed';
      }
    }
  }

  if (executionStatus !== allocation.status) {
    await deps.prisma.splitExecution.update({
      where: { id: executionId },
      data: { status: executionStatus },
    });
  }

  return executionStatus;
}

/**
 * Processes manual Run Now requests: allocates the unallocated salary funds
 * (confirmed pay-ins minus earlier allocations) across the active rules.
 */
export async function processPendingManualSplits(deps: WorkerDeps): Promise<{ processed: number }> {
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
  return { processed };
}

/** Confirmed salary pay-ins minus what previous executions allocated. */
export async function unallocatedSalaryKobo(deps: WorkerDeps, userId: string): Promise<number> {
  const [received, allocated] = await Promise.all([
    deps.prisma.adminSalaryPayin.aggregate({
      where: { userId, status: 'confirmed' },
      _sum: { amountKobo: true },
    }),
    deps.prisma.splitExecution.aggregate({
      where: {
        userId,
        status: { in: ['successful', 'partially_completed'] },
      },
      _sum: { totalAllocatedKobo: true },
    }),
  ]);
  return Math.max(
    0,
    Number(received._sum.amountKobo ?? 0n) - Number(allocated._sum.totalAllocatedKobo ?? 0n),
  );
}
