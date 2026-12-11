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

  const rules = await deps.prisma.splitRule.findMany({
    where: { userId: input.userId, status: 'active' },
    orderBy: [{ priority: 'asc' }, { createdAt: 'asc' }],
  });
  const ruleDestinations = new Map(
    rules.map((rule) => [rule.id, { walletId: rule.walletId, beneficiaryId: rule.beneficiaryId }]),
  );

  const allocation = allocateSplit({
    salaryKobo: input.salaryKobo,
    ...(input.availableKobo === undefined ? {} : { availableKobo: input.availableKobo }),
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

  const execution = await deps.prisma.splitExecution.create({
    data: {
      userId: input.userId,
      cycleId: input.cycleId ?? null,
      trigger: input.trigger,
      salaryKobo: BigInt(input.salaryKobo),
      availableKobo: BigInt(input.availableKobo ?? input.salaryKobo),
      totalAllocatedKobo: BigInt(allocation.totalAllocatedKobo),
      remainderKobo: BigInt(allocation.remainderKobo),
      status: allocation.status,
      lines: {
        create: allocation.lines.map((line) => ({
          ruleId: line.ruleId,
          walletId: ruleDestinations.get(line.ruleId)?.walletId ?? null,
          beneficiaryId: ruleDestinations.get(line.ruleId)?.beneficiaryId ?? null,
          requestedKobo: BigInt(line.requestedKobo),
          allocatedKobo: BigInt(line.allocatedKobo),
          availableKobo: BigInt(line.availableKobo),
          status: line.status,
        })),
      },
    },
    include: { lines: true },
  });

  let executionStatus: string = allocation.status;

  for (const line of execution.lines) {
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
            idempotencyKey: `split:${execution.id}:${line.id}`,
            cycleId: input.cycleId,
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
        reason: `PaySplit split ${execution.id}`,
      });

      if (transfer.status === 'success') {
        await deps.prisma.$transaction(async (tx) => {
          await postLedger(
            tx,
            postBeneficiaryPayout({
              beneficiaryId: beneficiary.id,
              amountKobo: Number(line.allocatedKobo),
              idempotencyKey: `split:${execution.id}:${line.id}`,
              cycleId: input.cycleId,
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
      where: { id: execution.id },
      data: { status: executionStatus },
    });
  }

  return { executionId: execution.id, status: executionStatus, duplicate: false };
}
