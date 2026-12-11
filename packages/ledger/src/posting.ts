import { isKobo } from '@paysplit/shared';

import {
  destinationAccountCode,
  PROVIDER_BALANCE_ACCOUNT,
  PROVIDER_FEES_ACCOUNT,
  SALARY_INCOME_ACCOUNT,
  userBankAccountCode,
  walletAccountCode,
} from './accounts';
import { LedgerError } from './errors';

export type LedgerTransactionKind =
  | 'direct_debit'
  | 'payout'
  | 'payout_reversal'
  | 'provider_fee'
  | 'payout_refund'
  | 'salary_receipt'
  | 'wallet_allocation'
  | 'beneficiary_payout'
  | 'wallet_to_salary';

/**
 * One ledger entry to post. `amountKobo` is signed: positive = debit,
 * negative = credit. Entries of a transaction must sum to zero.
 */
export type LedgerEntryDraft = {
  accountCode: string;
  amountKobo: number;
};

/** A balanced, idempotent ledger transaction ready to be persisted. */
export type LedgerTransactionDraft = {
  kind: LedgerTransactionKind;
  idempotencyKey: string;
  cycleId?: string;
  entries: LedgerEntryDraft[];
};

function assertLedgerKobo(amountKobo: number, label: string): void {
  if (!isKobo(amountKobo)) {
    throw new LedgerError(
      `${label} must be a safe integer number of kobo, received ${String(amountKobo)}`,
    );
  }
}

function assertPositiveKobo(amountKobo: number, label: string): void {
  assertLedgerKobo(amountKobo, label);
  if (amountKobo <= 0) {
    throw new LedgerError(`${label} must be a positive amount of kobo, received ${amountKobo}`);
  }
}

function assertIdempotencyKey(idempotencyKey: string): void {
  if (typeof idempotencyKey !== 'string' || idempotencyKey.trim().length === 0) {
    throw new LedgerError('idempotencyKey must be a non-empty string');
  }
}

function entry(accountCode: string, amountKobo: number): LedgerEntryDraft {
  return { accountCode, amountKobo };
}

function draft(
  kind: LedgerTransactionKind,
  idempotencyKey: string,
  entries: LedgerEntryDraft[],
  cycleId?: string,
): LedgerTransactionDraft {
  assertIdempotencyKey(idempotencyKey);
  assertBalancedEntries(entries);
  const transaction: LedgerTransactionDraft = { kind, idempotencyKey, entries };
  if (cycleId !== undefined) {
    transaction.cycleId = cycleId;
  }
  return transaction;
}

/**
 * Asserts that entries form a usable double-entry transaction: at least two
 * non-zero, safe-integer kobo entries with non-empty account codes summing
 * to exactly zero.
 */
export function assertBalancedEntries(entries: readonly LedgerEntryDraft[]): void {
  if (entries.length < 2) {
    throw new LedgerError('a ledger transaction needs at least two entries');
  }

  let total = 0n;
  for (const item of entries) {
    if (typeof item.accountCode !== 'string' || item.accountCode.trim().length === 0) {
      throw new LedgerError('entry accountCode must be a non-empty string');
    }
    assertLedgerKobo(item.amountKobo, `entry ${item.accountCode} amountKobo`);
    if (item.amountKobo === 0) {
      throw new LedgerError(`entry ${item.accountCode} amountKobo must be non-zero`);
    }
    total += BigInt(item.amountKobo);
  }

  if (total !== 0n) {
    throw new LedgerError(`unbalanced ledger entries: sum(amountKobo) = ${total}`);
  }
}

/** Direct debit succeeds: provider clearing balance is debited. */
export function postDirectDebit(input: {
  userId: string;
  totalDebitKobo: number;
  idempotencyKey: string;
  cycleId?: string;
}): LedgerTransactionDraft {
  assertPositiveKobo(input.totalDebitKobo, 'totalDebitKobo');
  return draft(
    'direct_debit',
    input.idempotencyKey,
    [
      entry(PROVIDER_BALANCE_ACCOUNT, input.totalDebitKobo),
      entry(userBankAccountCode(input.userId), -input.totalDebitKobo),
    ],
    input.cycleId,
  );
}

/** Payout succeeds: the destination is debited and the clearing balance credited. */
export function postPayout(input: {
  destinationId: string;
  payoutKobo: number;
  idempotencyKey: string;
  cycleId?: string;
}): LedgerTransactionDraft {
  assertPositiveKobo(input.payoutKobo, 'payoutKobo');
  return draft(
    'payout',
    input.idempotencyKey,
    [
      entry(destinationAccountCode(input.destinationId), input.payoutKobo),
      entry(PROVIDER_BALANCE_ACCOUNT, -input.payoutKobo),
    ],
    input.cycleId,
  );
}

/** Provider fee incurred (payout or debit fee): fee expense is debited. */
export function postProviderFee(input: {
  feeKobo: number;
  idempotencyKey: string;
  cycleId?: string;
}): LedgerTransactionDraft {
  assertPositiveKobo(input.feeKobo, 'feeKobo');
  return draft(
    'provider_fee',
    input.idempotencyKey,
    [entry(PROVIDER_FEES_ACCOUNT, input.feeKobo), entry(PROVIDER_BALANCE_ACCOUNT, -input.feeKobo)],
    input.cycleId,
  );
}

/** Failed payout refunded to the user's bank account. */
export function postPayoutRefund(input: {
  userId: string;
  refundedKobo: number;
  idempotencyKey: string;
  cycleId?: string;
}): LedgerTransactionDraft {
  assertPositiveKobo(input.refundedKobo, 'refundedKobo');
  return draft(
    'payout_refund',
    input.idempotencyKey,
    [
      entry(userBankAccountCode(input.userId), input.refundedKobo),
      entry(PROVIDER_BALANCE_ACCOUNT, -input.refundedKobo),
    ],
    input.cycleId,
  );
}

/**
 * A successful payout was reversed by the provider: the destination memo is
 * credited back and the clearing balance debited, undoing the payout posting.
 */
export function postPayoutReversal(input: {
  destinationId: string;
  payoutKobo: number;
  idempotencyKey: string;
  cycleId?: string;
}): LedgerTransactionDraft {
  assertPositiveKobo(input.payoutKobo, 'payoutKobo');
  return draft(
    'payout_reversal',
    input.idempotencyKey,
    [
      entry(destinationAccountCode(input.destinationId), -input.payoutKobo),
      entry(PROVIDER_BALANCE_ACCOUNT, input.payoutKobo),
    ],
    input.cycleId,
  );
}

/** Salary confirmed in the collection account: provider balance debit, income credit. */
export function postSalaryReceipt(input: {
  amountKobo: number;
  idempotencyKey: string;
  cycleId?: string;
}): LedgerTransactionDraft {
  assertPositiveKobo(input.amountKobo, 'amountKobo');
  return draft(
    'salary_receipt',
    input.idempotencyKey,
    [
      entry(PROVIDER_BALANCE_ACCOUNT, input.amountKobo),
      entry(SALARY_INCOME_ACCOUNT, -input.amountKobo),
    ],
    input.cycleId,
  );
}

/** Salary allocated into an internal wallet: wallet debit, provider balance credit. */
export function postWalletAllocation(input: {
  walletId: string;
  amountKobo: number;
  idempotencyKey: string;
  cycleId?: string;
}): LedgerTransactionDraft {
  assertPositiveKobo(input.amountKobo, 'amountKobo');
  return draft(
    'wallet_allocation',
    input.idempotencyKey,
    [
      entry(walletAccountCode(input.walletId), input.amountKobo),
      entry(PROVIDER_BALANCE_ACCOUNT, -input.amountKobo),
    ],
    input.cycleId,
  );
}

/** Beneficiary transfer succeeded: destination debit, provider balance credit. */
export function postBeneficiaryPayout(input: {
  beneficiaryId: string;
  amountKobo: number;
  idempotencyKey: string;
  cycleId?: string;
}): LedgerTransactionDraft {
  assertPositiveKobo(input.amountKobo, 'amountKobo');
  return draft(
    'beneficiary_payout',
    input.idempotencyKey,
    [
      entry(destinationAccountCode(input.beneficiaryId), input.amountKobo),
      entry(PROVIDER_BALANCE_ACCOUNT, -input.amountKobo),
    ],
    input.cycleId,
  );
}

/** Wallet funds moved back to the salary account: provider debit, wallet credit. */
export function postWalletToSalary(input: {
  walletId: string;
  amountKobo: number;
  idempotencyKey: string;
}): LedgerTransactionDraft {
  assertPositiveKobo(input.amountKobo, 'amountKobo');
  return draft('wallet_to_salary', input.idempotencyKey, [
    entry(PROVIDER_BALANCE_ACCOUNT, input.amountKobo),
    entry(walletAccountCode(input.walletId), -input.amountKobo),
  ]);
}

/** Net signed balance of one account across a set of transactions. */
export function netAccountBalance(
  transactions: readonly LedgerTransactionDraft[],
  accountCode: string,
): number {
  let total = 0n;
  for (const transaction of transactions) {
    for (const item of transaction.entries) {
      if (item.accountCode === accountCode) {
        total += BigInt(item.amountKobo);
      }
    }
  }
  return Number(total);
}

/**
 * Asserts a terminal cycle's ledger is settled: every transaction balances
 * and the provider clearing balance nets to zero (PRD §6.3).
 */
export function assertCycleCleared(transactions: readonly LedgerTransactionDraft[]): void {
  for (const transaction of transactions) {
    assertBalancedEntries(transaction.entries);
  }
  const providerBalance = netAccountBalance(transactions, PROVIDER_BALANCE_ACCOUNT);
  if (providerBalance !== 0) {
    throw new LedgerError(`cycle provider balance is not cleared: ${providerBalance}`);
  }
}
