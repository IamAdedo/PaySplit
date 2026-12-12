import { cn } from '@/lib/utils';

import {
  CategoryPill,
  EmptyState,
  LoadingRows,
  StatusBadge,
} from '@/features/destinations/components/controls';
import { ChevronRightIcon } from '@/features/destinations/components/icons';

import type { TransactionView } from '../transaction.types';
import { TransactionKindIcon } from './icons';
import { amountTone, formatTxDate, formatTxDateTime, signedAmount } from './transaction-display';

interface TransactionsTableProps {
  transactions: TransactionView[];
  isLoading: boolean;
  isError?: boolean;
  onRetry?: () => void;
  onOpen: (tx: TransactionView) => void;
  /** Full history: reference column and date with time. Compact: "Destination / Rule" first, date only. */
  variant?: 'full' | 'compact';
  loadingRows?: number;
  emptyTitle?: string;
  emptyDescription?: string;
}

export function TransactionsTable({
  transactions,
  isLoading,
  isError = false,
  onRetry,
  onOpen,
  variant = 'full',
  loadingRows = 5,
  emptyTitle = 'No activity yet',
  emptyDescription = 'Activities will be displayed here.',
}: TransactionsTableProps) {
  const full = variant === 'full';
  const columns = full ? 7 : 6;
  const cell = full ? 'px-4 py-3.5' : 'px-4 py-3';

  const header = (
    <thead>
      <tr className="border-b border-border-subtle text-left text-sm text-ink-secondary">
        {full && (
          <th scope="col" className={cn(cell, 'font-normal')}>
            Reference
          </th>
        )}
        <th scope="col" className={cn(cell, 'font-normal')}>
          {full ? 'Destination' : 'Destination / Rule'}
        </th>
        <th scope="col" className={cn(cell, 'font-normal')}>
          Category
        </th>
        <th scope="col" className={cn(cell, 'font-normal')}>
          Date
        </th>
        <th scope="col" className={cn(cell, 'font-normal')}>
          Status
        </th>
        <th scope="col" className={cn(cell, 'font-normal')}>
          Amount
        </th>
        <th scope="col" className={cell}>
          <span className="sr-only">Details</span>
        </th>
      </tr>
    </thead>
  );

  if (!isLoading && (isError || transactions.length === 0)) {
    return (
      <div className="overflow-x-auto">
        <table className={cn('hidden w-full sm:table', full ? 'min-w-[860px]' : 'min-w-[640px]')}>
          {header}
        </table>
        {isError ? (
          <EmptyState
            title="We couldn't load your activity"
            description="Check your connection and try again."
            action={
              onRetry && (
                <button
                  type="button"
                  onClick={onRetry}
                  className="text-sm font-medium text-brand hover:underline"
                >
                  Try again
                </button>
              )
            }
          />
        ) : (
          <EmptyState title={emptyTitle} description={emptyDescription} />
        )}
      </div>
    );
  }

  return (
    <>
      {/* Phones: one tappable card per transaction instead of a wide, sideways-scrolling table. */}
      <ul className="divide-y divide-border-subtle sm:hidden" aria-busy={isLoading}>
        {isLoading
          ? Array.from({ length: loadingRows }, (_, i) => (
              <li key={i} className="flex items-center gap-3 px-4 py-3.5" aria-hidden="true">
                <span className="h-9 w-9 shrink-0 animate-pulse rounded-full bg-surface-muted" />
                <span className="flex-1 space-y-2">
                  <span className="block h-3 w-2/3 animate-pulse rounded bg-surface-muted" />
                  <span className="block h-3 w-1/3 animate-pulse rounded bg-surface-muted" />
                </span>
              </li>
            ))
          : transactions.map((tx) => (
              <li key={tx.id}>
                <button
                  type="button"
                  onClick={() => onOpen(tx)}
                  className="flex w-full items-center gap-3 px-4 py-3.5 text-left hover:bg-surface-subtle"
                >
                  <TransactionKindIcon tx={tx} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-ink">{tx.title}</span>
                    <span className="mt-0.5 block text-xs text-ink-muted">
                      {full ? formatTxDateTime(tx.occurredAt) : formatTxDate(tx.occurredAt)}
                    </span>
                  </span>
                  <span className="flex shrink-0 flex-col items-end gap-1">
                    <span className={cn('text-sm font-medium', amountTone(tx))}>
                      {signedAmount(tx)}
                    </span>
                    <StatusBadge status={tx.status} />
                  </span>
                </button>
              </li>
            ))}
      </ul>

      <div className="hidden overflow-x-auto sm:block">
        <table className={cn('w-full text-left text-sm', full ? 'min-w-[860px]' : 'min-w-[640px]')}>
          {header}
          <tbody>
            {isLoading ? (
              <LoadingRows rows={loadingRows} columns={columns} />
            ) : (
              transactions.map((tx) => (
                <tr
                  key={tx.id}
                  onClick={() => onOpen(tx)}
                  className="cursor-pointer border-t border-border-subtle text-ink first:border-t-0 hover:bg-surface-subtle"
                >
                  {full && (
                    <td className={cn(cell, 'whitespace-nowrap font-medium')}>{tx.reference}</td>
                  )}
                  <td className={cell}>
                    <span className="flex items-center gap-3">
                      <TransactionKindIcon tx={tx} />
                      <span className="max-w-60 truncate" title={tx.title}>
                        {tx.title}
                      </span>
                    </span>
                  </td>
                  <td className={cell}>
                    {tx.category ? <CategoryPill>{tx.category}</CategoryPill> : '—'}
                  </td>
                  <td className={cn(cell, 'whitespace-nowrap')}>
                    {full ? formatTxDateTime(tx.occurredAt) : formatTxDate(tx.occurredAt)}
                  </td>
                  <td className={cell}>
                    <StatusBadge status={tx.status} />
                  </td>
                  <td className={cn(cell, 'whitespace-nowrap font-medium', amountTone(tx))}>
                    {signedAmount(tx)}
                  </td>
                  <td className={cn(cell, 'text-right')}>
                    <button
                      type="button"
                      aria-label={`View transaction ${tx.reference}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpen(tx);
                      }}
                      className="rounded-lg p-1 text-ink hover:bg-surface-muted"
                    >
                      <ChevronRightIcon size={18} />
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}
