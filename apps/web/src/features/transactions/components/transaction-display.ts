import { formatKoboShort } from '@/lib/money';

import type { TransactionKind, TransactionView } from '../transaction.types';

/** Salary in = green, wallet allocations = blue, beneficiary transfers = red (as in the design). */
export const KIND_TONE: Record<TransactionKind, { text: string; chip: string }> = {
  salary: { text: 'text-success', chip: 'bg-success-soft text-success' },
  wallet: { text: 'text-brand', chip: 'bg-brand-soft text-brand' },
  beneficiary: {
    text: 'text-danger dark:text-danger-strong',
    chip: 'bg-danger-soft text-danger dark:text-danger-strong',
  },
  other: { text: 'text-ink', chip: 'bg-surface-muted text-ink-secondary' },
};

export function amountTone(tx: TransactionView): string {
  // Money moved back into the salary account is still a wallet movement, shown blue.
  if (tx.kind === 'other')
    return tx.direction === 'in' ? KIND_TONE.salary.text : KIND_TONE.other.text;
  return KIND_TONE[tx.kind].text;
}

/** "-₦850,000" for money leaving the salary account, "₦850,000" for money coming in. */
export const signedAmount = (tx: TransactionView) =>
  `${tx.direction === 'out' ? '-' : ''}${formatKoboShort(tx.amount)}`;

const parseDate = (iso?: string) => {
  if (!iso) return null;
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? null : date;
};

/** "Nov 21, 2025" */
export function formatTxDate(iso?: string): string {
  const date = parseDate(iso);
  return date
    ? date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
    : '—';
}

/** "Nov 21, 2025 | 12:00PM" */
export function formatTxDateTime(iso?: string): string {
  const date = parseDate(iso);
  if (!date) return '—';
  const time = date
    .toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
    .replace(' ', '');
  return `${formatTxDate(iso)} | ${time}`;
}

/** "Oct 25, 2026 at 09:00 AM" */
export function formatTxTimestamp(iso?: string): string {
  const date = parseDate(iso);
  if (!date) return '—';
  const time = date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
  return `${formatTxDate(iso)} at ${time}`;
}
