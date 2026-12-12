import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { formatKoboShort } from '@/lib/money';
import { cn } from '@/lib/utils';

import { formatEntryDate, type LedgerEntry } from '../types/ledger-entry';
import { CategoryPill, EmptyState, LoadingRows, StatusBadge } from './controls';
import { ChevronRightIcon, MoveMoneyIcon, ShareIcon } from './icons';
import { Modal } from './Modal';

/**
 * wallet: money in is green, money out (moved back) is blue with a minus.
 * beneficiary: every row is a transfer out, in red.
 */
export type LedgerTone = 'wallet' | 'beneficiary';

function amountClass(entry: LedgerEntry, tone: LedgerTone) {
  if (tone === 'beneficiary') return 'text-danger';
  return entry.direction === 'in' ? 'text-success' : 'text-brand';
}

const signedAmount = (entry: LedgerEntry) =>
  `${entry.direction === 'out' ? '-' : ''}${formatKoboShort(entry.amount)}`;

function EntryIcon({ entry, tone }: { entry: LedgerEntry; tone: LedgerTone }) {
  const color =
    tone === 'beneficiary'
      ? 'bg-danger-soft text-danger'
      : entry.direction === 'in'
        ? 'bg-success-soft text-success'
        : 'bg-brand-soft text-brand';
  return (
    <span className={cn('flex h-7 w-7 shrink-0 items-center justify-center rounded-lg', color)}>
      <MoveMoneyIcon size={16} />
    </span>
  );
}

interface LedgerTableProps {
  entries: LedgerEntry[];
  tone?: LedgerTone;
  isLoading: boolean;
  error?: unknown;
  emptyTitle: string;
  emptyDescription?: string;
  /** Narrow layout for the beneficiary page, where the table shares the row with a side panel. */
  compact?: boolean;
}

export function LedgerTable({
  entries,
  tone = 'wallet',
  isLoading,
  error,
  emptyTitle,
  emptyDescription,
  compact = false,
}: LedgerTableProps) {
  const [openEntry, setOpenEntry] = useState<LedgerEntry | null>(null);
  const cell = compact ? 'px-3 py-4' : 'px-4 py-5';

  if (!isLoading && error) {
    return (
      <EmptyState
        title="We couldn't load this history"
        description="Check your connection and try again."
      />
    );
  }
  if (!isLoading && entries.length === 0) {
    return <EmptyState title={emptyTitle} description={emptyDescription} />;
  }

  return (
    <>
      {/* Phones: one tappable card per entry instead of an 860px-wide table. */}
      <ul className="divide-y divide-border-subtle sm:hidden" aria-busy={isLoading}>
        {isLoading
          ? Array.from({ length: 4 }, (_, i) => (
              <li key={i} className="flex items-center gap-3 px-4 py-4" aria-hidden="true">
                <span className="h-7 w-7 shrink-0 animate-pulse rounded-lg bg-surface-muted" />
                <span className="flex-1 space-y-2">
                  <span className="block h-3 w-2/3 animate-pulse rounded bg-surface-muted" />
                  <span className="block h-3 w-1/3 animate-pulse rounded bg-surface-muted" />
                </span>
              </li>
            ))
          : entries.map((entry) => (
              <li key={entry.id}>
                <button
                  type="button"
                  onClick={() => setOpenEntry(entry)}
                  className="flex w-full items-center gap-3 px-4 py-4 text-left hover:bg-surface-subtle"
                >
                  <EntryIcon entry={entry} tone={tone} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-ink">
                      {entry.title}
                    </span>
                    <span className="mt-0.5 block text-xs text-ink-muted">
                      {formatEntryDate(entry.occurredAt)}
                    </span>
                  </span>
                  <span className="flex shrink-0 flex-col items-end gap-1">
                    <span className={cn('text-sm font-medium', amountClass(entry, tone))}>
                      {signedAmount(entry)}
                    </span>
                    <StatusBadge status={entry.status} />
                  </span>
                </button>
              </li>
            ))}
      </ul>

      <div className="hidden overflow-x-auto sm:block">
        <table className="w-full min-w-[860px] text-left text-[15px]">
          <thead>
            <tr className="text-sm text-ink-secondary">
              <th scope="col" className={cn(cell, 'font-normal')}>
                Reference
              </th>
              <th scope="col" className={cn(cell, 'font-normal')}>
                Destination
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
          <tbody>
            {isLoading ? (
              <LoadingRows columns={7} />
            ) : (
              entries.map((entry) => (
                <tr
                  key={entry.id}
                  onClick={() => setOpenEntry(entry)}
                  className="cursor-pointer border-t border-border-subtle text-ink hover:bg-surface-subtle"
                >
                  <td className={cn(cell, 'whitespace-nowrap')}>{entry.reference}</td>
                  <td className={cell}>
                    <span className="flex items-center gap-3">
                      <EntryIcon entry={entry} tone={tone} />
                      <span
                        className={cn('truncate', compact ? 'max-w-40' : 'max-w-64')}
                        title={entry.title}
                      >
                        {entry.title}
                      </span>
                    </span>
                  </td>
                  <td className={cell}>
                    {entry.category ? <CategoryPill>{entry.category}</CategoryPill> : '—'}
                  </td>
                  <td className={cn(cell, 'whitespace-nowrap')}>
                    {formatEntryDate(entry.occurredAt)}
                  </td>
                  <td className={cell}>
                    <StatusBadge status={entry.status} />
                  </td>
                  <td
                    className={cn(cell, 'whitespace-nowrap font-medium', amountClass(entry, tone))}
                  >
                    {signedAmount(entry)}
                  </td>
                  <td className={cn(cell, 'text-right')}>
                    <button
                      type="button"
                      aria-label={`View ${entry.reference}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        setOpenEntry(entry);
                      }}
                      className="flex h-10 w-10 items-center justify-center rounded-lg text-ink hover:bg-surface-muted"
                    >
                      {tone === 'beneficiary' ? (
                        <ShareIcon size={20} />
                      ) : (
                        <ChevronRightIcon size={20} />
                      )}
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      {openEntry && (
        <EntryDetailModal entry={openEntry} tone={tone} onClose={() => setOpenEntry(null)} />
      )}
    </>
  );
}

function EntryDetailModal({
  entry,
  tone,
  onClose,
}: {
  entry: LedgerEntry;
  tone: LedgerTone;
  onClose: () => void;
}) {
  const rows: Array<[string, string | undefined]> = [
    ['Reference', entry.reference],
    ['Destination', entry.title],
    ['Category', entry.category],
    ['Date', formatEntryDate(entry.occurredAt)],
    ['Narration', entry.narration],
  ];

  return (
    <Modal
      title="Transaction Details"
      onClose={onClose}
      className="max-w-[520px]"
      footer={
        <>
          <Button variant="secondary" fullWidth onClick={() => window.print()}>
            Print receipt
          </Button>
          <Button fullWidth onClick={onClose}>
            Done
          </Button>
        </>
      }
    >
      <div className="text-center">
        <p className={cn('text-3xl font-semibold', amountClass(entry, tone))}>
          {signedAmount(entry)}
        </p>
        <div className="mt-2 flex justify-center">
          <StatusBadge status={entry.status} />
        </div>
      </div>
      <dl className="mt-6 divide-y divide-border-subtle rounded-2xl border border-border-subtle">
        {rows
          .filter(([, value]) => value)
          .map(([label, value]) => (
            <div key={label} className="flex items-start justify-between gap-4 px-4 py-3 text-sm">
              <dt className="text-ink-muted">{label}</dt>
              <dd className="text-right font-medium text-ink break-all">{value}</dd>
            </div>
          ))}
      </dl>
    </Modal>
  );
}
