import type { Prisma } from '@prisma/client';
import type { LedgerTransactionDraft } from '@paysplit/ledger';

/** Upserts a ledger account by code and returns its id. */
export async function ensureLedgerAccount(
  tx: Prisma.TransactionClient,
  code: string,
): Promise<string> {
  const kind = code.startsWith('exp:') ? 'expense' : 'asset';
  const account = await tx.ledgerAccount.upsert({
    where: { code },
    update: {},
    create: { code, kind },
  });
  return account.id;
}

/**
 * Persists a balanced ledger transaction with its entries inside the caller's
 * transaction, so state changes and postings commit atomically.
 */
export async function postLedger(
  tx: Prisma.TransactionClient,
  draft: LedgerTransactionDraft,
): Promise<void> {
  const entries: Array<{ accountId: string; amountKobo: bigint }> = [];
  for (const entry of draft.entries) {
    entries.push({
      accountId: await ensureLedgerAccount(tx, entry.accountCode),
      amountKobo: BigInt(entry.amountKobo),
    });
  }

  await tx.ledgerTransaction.create({
    data: {
      cycleId: draft.cycleId ?? null,
      kind: draft.kind,
      idempotencyKey: draft.idempotencyKey,
      entries: { create: entries },
    },
  });
}
