import { LedgerError } from './errors';

/** Clearing balance held at the payment provider. */
export const PROVIDER_BALANCE_ACCOUNT = 'provider:balance';
/** Expense account for all provider fees (payout and debit fees). */
export const PROVIDER_FEES_ACCOUNT = 'exp:provider_fees';
/** Income account credited when salary lands in the collection account. */
export const SALARY_INCOME_ACCOUNT = 'income:salary';

function assertIdentifier(value: string, label: string): void {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new LedgerError(`${label} must be a non-empty string`);
  }
}

/** Memo account for the user's external bank account. */
export function userBankAccountCode(userId: string): string {
  assertIdentifier(userId, 'userId');
  return `ext:user_bank:${userId}`;
}

/** Memo account for an external payout destination. */
export function destinationAccountCode(destinationId: string): string {
  assertIdentifier(destinationId, 'destinationId');
  return `ext:dest:${destinationId}`;
}

/** Memo account holding one wallet's allocated funds. */
export function walletAccountCode(walletId: string): string {
  assertIdentifier(walletId, 'walletId');
  return `ext:wallet:${walletId}`;
}
