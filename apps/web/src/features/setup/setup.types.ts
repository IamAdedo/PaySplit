export type SetupStepId = 'income' | 'wallet' | 'beneficiary' | 'rule';

/** Salary income source. All amounts are in kobo. */
export interface Income {
  employerName: string;
  monthlyAmount: number;
  paydayDay: number;
}

/** Our API has no /setup/income endpoint; see setup.api.ts for the adaptation. */
export interface UpsertIncomeDto {
  employerName: string;
  /** Kobo: ₦850,000 = 85000000 */
  monthlyAmount: number;
  /** 1-31; 31 falls on the last day of short months. */
  paydayDay: number;
}

/**
 * Shape consumed by the wizard's progress logic. Our API has no /setup/progress
 * endpoint, so setup.queries.ts derives `setupChecklist` from the user's resources.
 */
export interface SetupProgress {
  setupChecklist?: unknown;
  progress?: { percent?: number; [key: string]: unknown };
  [key: string]: unknown;
}
