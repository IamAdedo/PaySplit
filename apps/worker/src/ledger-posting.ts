import { Prisma } from '@prisma/client';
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

export type LedgerPostOutcome = 'posted' | 'already_posted' | 'conflict';

function netByAccount(entries: Array<{ code: string; amountKobo: bigint }>): Map<string, bigint> {
  const net = new Map<string, bigint>();
  for (const entry of entries) {
    net.set(entry.code, (net.get(entry.code) ?? 0n) + entry.amountKobo);
  }
  return net;
}

/**
 * Posts a ledger draft at most once. A retry after a crash sees the existing
 * transaction by idempotency key: if the entries are identical it is a no-op,
 * and if they differ it reports a conflict instead of silently accepting the
 * wrong posting.
 */
export async function postLedgerOnce(
  tx: Prisma.TransactionClient,
  draft: LedgerTransactionDraft,
): Promise<LedgerPostOutcome> {
  const existing = await tx.ledgerTransaction.findUnique({
    where: { idempotencyKey: draft.idempotencyKey },
    include: { entries: { include: { account: true } } },
  });
  if (existing) {
    const expected = netByAccount(
      draft.entries.map((entry) => ({
        code: entry.accountCode,
        amountKobo: BigInt(entry.amountKobo),
      })),
    );
    const actual = netByAccount(
      existing.entries.map((entry) => ({
        code: entry.account.code,
        amountKobo: entry.amountKobo,
      })),
    );
    const same =
      expected.size === actual.size &&
      [...expected].every(([code, amount]) => actual.get(code) === amount);
    return same ? 'already_posted' : 'conflict';
  }

  try {
    await postLedger(tx, draft);
    return 'posted';
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      // A concurrent worker posted the same key between our read and write.
      return 'already_posted';
    }
    throw error;
  }
}
