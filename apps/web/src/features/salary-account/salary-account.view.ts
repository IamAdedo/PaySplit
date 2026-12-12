import type { SalaryAccount, SalaryAccountFundingAccount } from './salary-account.types';

/** The account numbers the employer pays into. Falls back to the top-level fields. */
export function fundingAccounts(account: SalaryAccount | undefined): SalaryAccountFundingAccount[] {
  if (!account) return [];
  if (account.accounts.length) return account.accounts;
  if (account.accountNumber) {
    return [
      {
        accountNumber: account.accountNumber,
        bankName: account.bankName ?? '',
        accountName: account.accountName ?? '',
      },
    ];
  }
  return [];
}
