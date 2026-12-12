/**
 * The salary account as shown in the app. Our API (GET /salary-account) returns
 * `{ id, accountName, accountNumber, bankName, status }`; the extra fields the
 * reference read from its richer payload are derived or defaulted in
 * salary-account.queries.ts.
 */
export type SalaryAccountStatus = 'not_issued' | 'pending' | 'active' | 'failed' | 'closed';

export interface SalaryAccountFundingAccount {
  bankName: string;
  accountNumber: string;
  accountName: string;
}

export interface SalaryAccount {
  status: SalaryAccountStatus | string;
  accountNumber: string | null;
  maskedAccountNumber: string | null;
  bankName: string | null;
  accountName: string | null;
  accounts: SalaryAccountFundingAccount[];
  actionRequired: string | null;
  /** Kobo. Our salary-account endpoint does not expose a balance yet, so this is 0. */
  balance: number;
  currency: string;
}

/** Kept for the ported form: our closest flow is POST /cycles/run-now. */
export interface SimulateCreditDto {
  /** Kobo (₦850,000 = 85000000). */
  amount: number;
  senderName?: string;
  narration?: string;
}
