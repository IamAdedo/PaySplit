import type { TransactionSummary } from '@/lib/api';

/** Tabs: All / Wallet / Beneficiary (salary = incoming credits only). */
export type TransactionTypeFilter = 'all' | 'wallet' | 'beneficiary' | 'salary';
export type TransactionDirectionFilter = 'all' | 'in' | 'out';
export type TransactionStatusFilter = 'pending' | 'success' | 'failed' | 'reversed';

/** Query params shared by GET /transactions and GET /transactions/export.csv. Dates: YYYY-MM-DD. */
export interface TransactionFilters {
  type?: TransactionTypeFilter;
  direction?: TransactionDirectionFilter;
  status?: TransactionStatusFilter;
  search?: string;
  from?: string;
  to?: string;
}

export interface TransactionListParams extends TransactionFilters {
  page?: number;
  /** 1-100 */
  limit?: number;
}

/** Which bucket a transaction belongs to; drives the icon and amount colour. */
export type TransactionKind = 'salary' | 'wallet' | 'beneficiary' | 'other';

/**
 * What the tables and the details drawer render. Amounts in kobo.
 * Our API returns { id, type, reference, amountKobo, status, description,
 * destinationName, createdAt }; everything else is derived here.
 */
export interface TransactionView {
  id: string;
  reference: string;
  kind: TransactionKind;
  /** Raw `type` from the API, e.g. "salary_received", "wallet_allocation". */
  type?: string;
  /** "Allocated to Trip Fund", "Transfer to Funke Adebayo", "Salary received" */
  title: string;
  destinationName?: string;
  /** "Wallet", "Beneficiary", "Salary account" */
  destinationType?: string;
  category?: string;
  occurredAt?: string;
  status: string;
  /** Always positive. */
  amount: number;
  direction: 'in' | 'out';
  /** Not returned by our API; kept for the shared receipt layout. */
  fee?: number;
  narration?: string;
  providerReference?: string;
  failureReason?: string;
  raw: TransactionSummary;
}

const CATEGORY_LABELS: Record<string, string> = {
  salary_received: 'Salary',
  wallet_allocation: 'Wallet allocation',
  beneficiary_transfer: 'Beneficiary transfer',
  wallet_to_salary: 'Wallet transfer',
};

function toKind(type: string): TransactionKind {
  if (type === 'salary_received') return 'salary';
  if (type === 'beneficiary_transfer') return 'beneficiary';
  if (type === 'wallet_allocation' || type === 'wallet_to_salary') return 'wallet';
  return 'other';
}

/**
 * Our API's TransactionSummary → the reference's TransactionView.
 * Wallet movements carry both directions in one type, so the description decides:
 * "Moved from X to salary account" is money in, "Allocated to X" is money out.
 */
export function toTransactionView(transaction: TransactionSummary): TransactionView {
  const kind = toKind(transaction.type);
  const direction: 'in' | 'out' =
    kind === 'salary' || (kind === 'wallet' && transaction.description.startsWith('Moved from'))
      ? 'in'
      : 'out';
  return {
    id: transaction.id,
    reference: transaction.reference ?? transaction.id,
    kind,
    type: transaction.type,
    title: transaction.description,
    destinationName:
      transaction.destinationName ?? (kind === 'salary' ? 'Salary account' : undefined),
    destinationType:
      kind === 'salary'
        ? 'Salary account'
        : kind === 'wallet'
          ? 'Wallet'
          : kind === 'beneficiary'
            ? 'Beneficiary'
            : undefined,
    category: CATEGORY_LABELS[transaction.type],
    occurredAt: transaction.createdAt,
    status: transaction.status.toLowerCase(),
    amount: transaction.amountKobo,
    direction,
    raw: transaction,
  };
}

/**
 * UI tab → the one type GET /transactions accepts. Wallet moves (wallet_to_salary)
 * share the wallet tab in the list but the API takes a single type per request.
 */
export function toApiTransactionType(type?: TransactionTypeFilter): string | undefined {
  if (type === 'wallet') return 'wallet_allocation';
  if (type === 'beneficiary') return 'beneficiary_transfer';
  if (type === 'salary') return 'salary_received';
  return undefined;
}
