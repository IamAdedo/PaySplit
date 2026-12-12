/**
 * The dashboard summary is composed from existing API resources (settings, wallets,
 * beneficiaries, split rules, cycles, salary account) because this API has no
 * /dashboard/summary endpoint. Amounts are in kobo.
 */
export interface DashboardSalaryAccount {
  accountName: string | null;
  maskedAccountNumber: string | null;
  status: string;
  /** Null: the salary-account endpoint returns identity only, not a balance. */
  balance: number | null;
}

export interface DashboardSummary {
  firstName: string | null;
  /** Drives the onboarding checklist ("verified"/"approved" counts as done). */
  kycStatus: string;
  salaryAccount: DashboardSalaryAccount | null;
  splitAllocation: {
    amount: number;
    activeRules: number;
    percentOfSalary: number | null;
  };
  wallets: {
    total: number;
    activeCount: number;
    withTargetCount: number;
  };
  nextSplitRun: {
    /** YYYY-MM-DD, or null when no salary day is configured. */
    date: string | null;
    /** "unavailable" while the API exposes no funding status for the next run. */
    fundStatus: string;
  };
  partition: {
    baselineSalary: number;
    toWallets: number;
    toBeneficiaries: number;
    remaining: number;
    remainingPercent: number | null;
  };
}

/** One bar of the cash-flow chart, derived from the transaction ledger. */
export interface CashFlowBucket {
  /** "2026-04" (monthly) or "2026-12-01" (daily). */
  period: string;
  inflow: number;
  toWallets: number;
  toBeneficiaries: number;
  movedBack: number;
}

export interface CashFlow {
  from: string;
  to: string;
  granularity: 'month' | 'day';
  buckets: CashFlowBucket[];
  monthOverMonth: {
    current: number;
    previous: number;
    changePercent: number | null;
  };
}

export interface CashFlowParams {
  from?: string;
  to?: string;
}
