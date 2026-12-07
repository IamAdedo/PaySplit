import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import {
  assertBalancedEntries,
  assertCycleCleared,
  netAccountBalance,
  postDirectDebit,
  postPayout,
  postPayoutRefund,
  postProviderFee,
  PROVIDER_BALANCE_ACCOUNT,
} from './index';
import type { LedgerTransactionDraft } from './index';

const positiveKoboArb = fc.integer({ min: 1, max: 1_000_000_000 });

describe('ledger posting properties', () => {
  it('every posting builder produces a balanced two-entry transaction', () => {
    fc.assert(
      fc.property(positiveKoboArb, (amount) => {
        const transactions = [
          postDirectDebit({ userId: 'u', totalDebitKobo: amount, idempotencyKey: 'd' }),
          postPayout({ destinationId: 'x', payoutKobo: amount, idempotencyKey: 'p' }),
          postProviderFee({ feeKobo: amount, idempotencyKey: 'f' }),
          postPayoutRefund({ userId: 'u', refundedKobo: amount, idempotencyKey: 'r' }),
        ];
        for (const transaction of transactions) {
          expect(transaction.entries).toHaveLength(2);
          expect(() => assertBalancedEntries(transaction.entries)).not.toThrow();
          expect(transaction.entries.reduce((total, entry) => total + entry.amountKobo, 0)).toBe(0);
        }
      }),
    );
  });

  it('a debit split across payouts and fees clears the provider balance', () => {
    fc.assert(
      fc.property(positiveKoboArb, fc.nat(), fc.nat(), (totalDebitKobo, rawPayout, rawFee) => {
        const feeKobo = rawFee % (totalDebitKobo + 1);
        const payoutKobo = rawPayout % (totalDebitKobo - feeKobo + 1);
        const transactions: LedgerTransactionDraft[] = [debit(totalDebitKobo)];
        if (payoutKobo > 0) transactions.push(payout(payoutKobo));
        if (feeKobo > 0) transactions.push(fee(feeKobo));

        expect(netAccountBalance(transactions, PROVIDER_BALANCE_ACCOUNT)).toBe(
          totalDebitKobo - payoutKobo - feeKobo,
        );
      }),
    );
  });

  it('a debit followed by payouts, fees and a refund that sum to it clears the provider balance', () => {
    fc.assert(
      fc.property(positiveKoboArb, fc.nat(), fc.nat(), (totalDebitKobo, rawPayout, rawFee) => {
        const feeKobo = rawFee % (totalDebitKobo + 1);
        const payoutKobo = rawPayout % (totalDebitKobo - feeKobo + 1);
        const refundedKobo = totalDebitKobo - payoutKobo - feeKobo;

        const transactions: LedgerTransactionDraft[] = [debit(totalDebitKobo)];
        if (payoutKobo > 0) transactions.push(payout(payoutKobo));
        if (feeKobo > 0) transactions.push(fee(feeKobo));
        if (refundedKobo > 0) {
          transactions.push(
            postPayoutRefund({ userId: 'u', refundedKobo, idempotencyKey: 'refund' }),
          );
        }

        expect(() => assertCycleCleared(transactions)).not.toThrow();
      }),
    );
  });

  it('reversing every entry of a transaction yields a balanced opposite', () => {
    fc.assert(
      fc.property(positiveKoboArb, (amount) => {
        const original = postDirectDebit({
          userId: 'u',
          totalDebitKobo: amount,
          idempotencyKey: 'd',
        });
        const reversed = {
          ...original,
          idempotencyKey: 'd-reversed',
          entries: original.entries.map((entry) => ({
            accountCode: entry.accountCode,
            amountKobo: -entry.amountKobo,
          })),
        };
        expect(() => assertBalancedEntries(reversed.entries)).not.toThrow();
        expect(netAccountBalance([original, reversed], PROVIDER_BALANCE_ACCOUNT)).toBe(0);
      }),
    );
  });

  it('never accepts a transaction whose entries do not sum to zero', () => {
    fc.assert(
      fc.property(
        fc.array(fc.integer({ min: -1_000_000, max: 1_000_000 }), { minLength: 1, maxLength: 10 }),
        (amounts) => {
          const entries = amounts
            .filter((amount) => amount !== 0)
            .map((amount, index) => ({ accountCode: `acct-${index}`, amountKobo: amount }));
          const sumsToZero = entries.reduce((total, entry) => total + entry.amountKobo, 0) === 0;
          if (entries.length < 2 || !sumsToZero) {
            expect(() => assertBalancedEntries(entries)).toThrow();
          } else {
            expect(() => assertBalancedEntries(entries)).not.toThrow();
          }
        },
      ),
    );
  });
});

function debit(totalDebitKobo: number): LedgerTransactionDraft {
  return postDirectDebit({ userId: 'u', totalDebitKobo, idempotencyKey: 'd' });
}

function payout(payoutKobo: number): LedgerTransactionDraft {
  return postPayout({ destinationId: 'x', payoutKobo, idempotencyKey: 'p' });
}

function fee(feeKobo: number): LedgerTransactionDraft {
  return postProviderFee({ feeKobo, idempotencyKey: 'f' });
}
