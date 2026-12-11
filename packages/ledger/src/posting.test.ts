import { describe, expect, it } from 'vitest';

import {
  assertBalancedEntries,
  assertCycleCleared,
  LedgerError,
  netAccountBalance,
  postDirectDebit,
  postPayout,
  postPayoutRefund,
  postPayoutReversal,
  postBeneficiaryPayout,
  postProviderFee,
  postSalaryReceipt,
  postWalletAllocation,
  postWalletToSalary,
  PROVIDER_BALANCE_ACCOUNT,
  userBankAccountCode,
} from './index';
import type { LedgerTransactionDraft } from './index';

const debit = (totalDebitKobo = 100_000) =>
  postDirectDebit({ userId: 'user-1', totalDebitKobo, idempotencyKey: 'debit-1' });
const fee = (feeKobo = 5_000) => postProviderFee({ feeKobo, idempotencyKey: 'fee-1' });
const payout = (payoutKobo = 95_000) =>
  postPayout({ destinationId: 'dest-1', payoutKobo, idempotencyKey: 'payout-1' });

describe('posting builders', () => {
  it('posts a successful direct debit as provider balance debit / user bank credit', () => {
    const transaction = postDirectDebit({
      userId: 'user-1',
      totalDebitKobo: 100_000,
      idempotencyKey: 'debit-1',
      cycleId: 'cycle-1',
    });
    expect(transaction).toEqual({
      kind: 'direct_debit',
      idempotencyKey: 'debit-1',
      cycleId: 'cycle-1',
      entries: [
        { accountCode: 'provider:balance', amountKobo: 100_000 },
        { accountCode: 'ext:user_bank:user-1', amountKobo: -100_000 },
      ],
    });
  });

  it('omits cycleId when not provided', () => {
    expect(debit()).not.toHaveProperty('cycleId');
  });

  it('posts a successful payout as destination debit / provider balance credit', () => {
    expect(payout().entries).toEqual([
      { accountCode: 'ext:dest:dest-1', amountKobo: 95_000 },
      { accountCode: 'provider:balance', amountKobo: -95_000 },
    ]);
    expect(payout().kind).toBe('payout');
  });

  it('posts a provider fee as fee expense debit / provider balance credit', () => {
    expect(fee().entries).toEqual([
      { accountCode: 'exp:provider_fees', amountKobo: 5_000 },
      { accountCode: 'provider:balance', amountKobo: -5_000 },
    ]);
    expect(fee().kind).toBe('provider_fee');
  });

  it('posts a failed payout refund as user bank debit / provider balance credit', () => {
    const transaction = postPayoutRefund({
      userId: 'user-1',
      refundedKobo: 20_000,
      idempotencyKey: 'refund-1',
    });
    expect(transaction.entries).toEqual([
      { accountCode: 'ext:user_bank:user-1', amountKobo: 20_000 },
      { accountCode: 'provider:balance', amountKobo: -20_000 },
    ]);
    expect(transaction.kind).toBe('payout_refund');
  });

  it('posts a payout reversal that undoes the payout posting', () => {
    const transaction = postPayoutReversal({
      destinationId: 'dest-1',
      payoutKobo: 95_000,
      idempotencyKey: 'reversal-1',
      cycleId: 'cycle-1',
    });
    expect(transaction.kind).toBe('payout_reversal');
    expect(transaction.entries).toEqual([
      { accountCode: 'ext:dest:dest-1', amountKobo: -95_000 },
      { accountCode: 'provider:balance', amountKobo: 95_000 },
    ]);
    expect(transaction.cycleId).toBe('cycle-1');
  });

  it.each([
    ['zero amount', () => postDirectDebit({ userId: 'u', totalDebitKobo: 0, idempotencyKey: 'k' })],
    [
      'negative amount',
      () => postPayout({ destinationId: 'd', payoutKobo: -1, idempotencyKey: 'k' }),
    ],
    ['fractional amount', () => postProviderFee({ feeKobo: 1.5, idempotencyKey: 'k' })],
    [
      'empty idempotency key',
      () => postPayoutRefund({ userId: 'u', refundedKobo: 1, idempotencyKey: ' ' }),
    ],
    [
      'empty user id',
      () => postDirectDebit({ userId: '', totalDebitKobo: 1, idempotencyKey: 'k' }),
    ],
  ])('rejects %s', (_label, build) => {
    expect(build).toThrow(LedgerError);
  });
});

describe('assertBalancedEntries', () => {
  it('accepts entries summing to zero', () => {
    expect(() =>
      assertBalancedEntries([
        { accountCode: 'a', amountKobo: 10 },
        { accountCode: 'b', amountKobo: -10 },
      ]),
    ).not.toThrow();
  });

  it('rejects unbalanced, empty, zero-amount and invalid entries', () => {
    expect(() =>
      assertBalancedEntries([
        { accountCode: 'a', amountKobo: 10 },
        { accountCode: 'b', amountKobo: -9 },
      ]),
    ).toThrow(/unbalanced/i);
    expect(() => assertBalancedEntries([])).toThrow(LedgerError);
    expect(() =>
      assertBalancedEntries([
        { accountCode: 'a', amountKobo: 0 },
        { accountCode: 'b', amountKobo: 0 },
      ]),
    ).toThrow(LedgerError);
    expect(() =>
      assertBalancedEntries([
        { accountCode: '', amountKobo: 10 },
        { accountCode: 'b', amountKobo: -10 },
      ]),
    ).toThrow(LedgerError);
    expect(() =>
      assertBalancedEntries([
        { accountCode: 'a', amountKobo: 1.5 },
        { accountCode: 'b', amountKobo: -1.5 },
      ]),
    ).toThrow(LedgerError);
  });
});

describe('cycle clearing', () => {
  const clearedCycle = (): LedgerTransactionDraft[] => [debit(), payout(), fee()];

  it('computes the net balance of an account across transactions', () => {
    expect(netAccountBalance(clearedCycle(), PROVIDER_BALANCE_ACCOUNT)).toBe(0);
    expect(netAccountBalance([debit()], userBankAccountCode('user-1'))).toBe(-100_000);
    expect(netAccountBalance([], PROVIDER_BALANCE_ACCOUNT)).toBe(0);
  });

  it('passes when the provider balance nets to zero', () => {
    expect(() => assertCycleCleared(clearedCycle())).not.toThrow();
  });

  it('fails when the provider balance is not cleared', () => {
    expect(() => assertCycleCleared([debit(), payout()])).toThrow(LedgerError);
  });

  it('fails when any transaction is unbalanced', () => {
    const broken: LedgerTransactionDraft = {
      kind: 'payout',
      idempotencyKey: 'broken',
      entries: [
        { accountCode: 'provider:balance', amountKobo: 10 },
        { accountCode: 'ext:dest:x', amountKobo: -9 },
      ],
    };
    expect(() => assertCycleCleared([...clearedCycle(), broken])).toThrow(/unbalanced/i);
  });
});

describe('v2 wallet and salary postings', () => {
  it('posts a salary receipt as provider debit / income credit', () => {
    const transaction = postSalaryReceipt({ amountKobo: 60_000_000, idempotencyKey: 'salary-1' });
    expect(transaction.kind).toBe('salary_receipt');
    expect(transaction.entries).toEqual([
      { accountCode: 'provider:balance', amountKobo: 60_000_000 },
      { accountCode: 'income:salary', amountKobo: -60_000_000 },
    ]);
  });

  it('posts a wallet allocation as wallet debit / provider credit', () => {
    const transaction = postWalletAllocation({
      walletId: 'wallet-1',
      amountKobo: 20_000_000,
      idempotencyKey: 'wallet-1',
      cycleId: 'cycle-1',
    });
    expect(transaction.kind).toBe('wallet_allocation');
    expect(transaction.entries).toEqual([
      { accountCode: 'ext:wallet:wallet-1', amountKobo: 20_000_000 },
      { accountCode: 'provider:balance', amountKobo: -20_000_000 },
    ]);
    expect(transaction.cycleId).toBe('cycle-1');
  });

  it('posts a beneficiary payout as destination debit / provider credit', () => {
    const transaction = postBeneficiaryPayout({
      beneficiaryId: 'ben-1',
      amountKobo: 10_000_000,
      idempotencyKey: 'ben-1',
    });
    expect(transaction.kind).toBe('beneficiary_payout');
    expect(transaction.entries).toEqual([
      { accountCode: 'ext:dest:ben-1', amountKobo: 10_000_000 },
      { accountCode: 'provider:balance', amountKobo: -10_000_000 },
    ]);
  });

  it('posts a wallet-to-salary movement as provider debit / wallet credit', () => {
    const transaction = postWalletToSalary({
      walletId: 'wallet-1',
      amountKobo: 5_000_000,
      idempotencyKey: 'move-1',
    });
    expect(transaction.kind).toBe('wallet_to_salary');
    expect(transaction.entries).toEqual([
      { accountCode: 'provider:balance', amountKobo: 5_000_000 },
      { accountCode: 'ext:wallet:wallet-1', amountKobo: -5_000_000 },
    ]);
  });

  it('rejects non-positive amounts for the new postings', () => {
    expect(() => postSalaryReceipt({ amountKobo: 0, idempotencyKey: 'k' })).toThrow(LedgerError);
    expect(() =>
      postWalletAllocation({ walletId: 'w', amountKobo: -1, idempotencyKey: 'k' }),
    ).toThrow(LedgerError);
    expect(() =>
      postBeneficiaryPayout({ beneficiaryId: 'b', amountKobo: 0, idempotencyKey: 'k' }),
    ).toThrow(LedgerError);
    expect(() =>
      postWalletToSalary({ walletId: 'w', amountKobo: -5, idempotencyKey: 'k' }),
    ).toThrow(LedgerError);
  });
});
