import type { TransactionSummary } from '@/lib/api';

export type EntryDirection = 'in' | 'out';

/**
 * One row of "All Wallet Activity", "Wallet Transaction History" or a beneficiary's
 * "Transfer History". Amount is in kobo and always positive; `direction` gives the sign.
 */
export interface LedgerEntry {
  id: string;
  reference: string;
  /** "Dec Trip Fund Wallet", "Split from Salary", "Transfer from Talent Nation"... */
  title: string;
  category?: string;
  occurredAt?: string;
  status: string;
  amount: number;
  direction: EntryDirection;
  narration?: string;
  raw: Record<string, unknown>;
}

/** Money leaving the user: beneficiary payouts and moves back to the salary account. */
const OUT_TYPES = new Set(['beneficiary_transfer', 'wallet_to_salary']);

function toDirection(transaction: TransactionSummary, fallback: EntryDirection): EntryDirection {
  if (OUT_TYPES.has(transaction.type)) return 'out';
  if (transaction.type === 'wallet_allocation' || transaction.type === 'salary_received')
    return 'in';
  return fallback;
}

/** `fallbackDirection`: beneficiary transfers are always money out. */
export function toLedgerEntry(
  transaction: TransactionSummary,
  fallbackDirection: EntryDirection = 'in',
): LedgerEntry {
  return {
    id: transaction.id,
    reference: transaction.reference ?? transaction.id,
    title: transaction.destinationName ?? transaction.description,
    occurredAt: transaction.createdAt,
    status: transaction.status.toLowerCase(),
    amount: Math.abs(transaction.amountKobo),
    direction: toDirection(transaction, fallbackDirection),
    narration: transaction.description,
    raw: transaction as unknown as Record<string, unknown>,
  };
}

const dateFormatter = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
});
const timeFormatter = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' });

const parseDate = (iso?: string) => {
  if (!iso) return null;
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? null : date;
};

/** "Nov 21, 2025 | 12:00PM" */
export function formatEntryDate(iso?: string): string {
  const date = parseDate(iso);
  if (!date) return '—';
  return `${dateFormatter.format(date)} | ${timeFormatter.format(date).replace(' ', '')}`;
}

/** "Dec 23 2026" */
export function formatShortDate(iso?: string): string {
  const date = parseDate(iso);
  return date ? dateFormatter.format(date).replace(',', '') : '—';
}

/** "Nov, 21 2025" (the "Last Modified" format in the design). */
export function formatModifiedDate(iso?: string): string {
  const date = parseDate(iso);
  if (!date) return '—';
  const month = date.toLocaleString('en-US', { month: 'short' });
  return `${month}, ${date.getDate()} ${date.getFullYear()}`;
}
