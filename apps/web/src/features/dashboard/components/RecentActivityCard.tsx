'use client';

import Link from 'next/link';
import { useState } from 'react';

import { formatKoboShort } from '@/lib/money';
import { cn } from '@/lib/utils';

import { useRecentTransactionsQuery } from '../dashboard.queries';
import {
  ArrowRightIcon,
  ChevronRightIcon,
  PlusIcon,
  SearchIcon,
  WalletIcon,
} from '../dashboard-icons';

const RECENT_LIMIT = 5;

type ActivityTab = 'all' | 'wallet' | 'beneficiary';

const TABS: ReadonlyArray<{ value: ActivityTab; label: string }> = [
  { value: 'all', label: 'All Transactions' },
  { value: 'wallet', label: 'Wallets' },
  { value: 'beneficiary', label: 'Beneficiaries' },
];

const TYPE_LABEL: Record<string, string> = {
  salary_received: 'Salary',
  wallet_allocation: 'Wallet',
  beneficiary_transfer: 'Beneficiary',
  wallet_to_salary: 'Wallet',
};

const STATUS_STYLES: Record<string, string> = {
  success: 'bg-success-soft text-success',
  successful: 'bg-success-soft text-success',
  completed: 'bg-success-soft text-success',
  active: 'bg-success-soft text-success',
  pending: 'bg-warning-soft text-warning',
  processing: 'bg-warning-soft text-warning',
  retrying: 'bg-warning-soft text-warning',
  paused: 'bg-surface-muted text-ink-secondary',
  failed: 'bg-danger-soft text-danger',
  reversed: 'bg-danger-soft text-danger',
};

function StatusBadge({ status }: { status: string }) {
  const key = status.toLowerCase();
  return (
    <span
      className={cn(
        'inline-flex rounded-lg px-2 py-1 text-xs font-medium capitalize',
        STATUS_STYLES[key] ?? STATUS_STYLES.paused,
      )}
    >
      {key}
    </span>
  );
}

function SearchField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <label className="relative block w-full sm:w-52">
      <span className="sr-only">Search</span>
      <SearchIcon
        size={20}
        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted"
      />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Search"
        className="h-10 w-full rounded-xl border border-border-subtle bg-surface pl-10 pr-3 text-[15px] text-ink outline-none placeholder:text-ink-muted focus:border-brand focus:ring-3 focus:ring-brand/15"
      />
    </label>
  );
}

function SegmentedControl({
  value,
  onChange,
}: {
  value: ActivityTab;
  onChange: (value: ActivityTab) => void;
}) {
  return (
    <div
      role="tablist"
      aria-label="Activity type"
      className="inline-flex max-w-full overflow-x-auto rounded-xl border border-border-subtle bg-surface-muted/70 p-1"
    >
      {TABS.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(option.value)}
            className={cn(
              'whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium transition-colors sm:text-[15px]',
              active ? 'bg-surface text-ink shadow-xs' : 'text-ink-label hover:text-ink',
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

function KindIcon({ type }: { type: string }) {
  const Icon =
    type === 'beneficiary_transfer'
      ? ArrowRightIcon
      : type === 'salary_received'
        ? PlusIcon
        : WalletIcon;
  return (
    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-soft text-brand">
      <Icon size={18} />
    </span>
  );
}

const isOutflow = (type: string) => type === 'wallet_allocation' || type === 'beneficiary_transfer';

const signedAmount = (amountKobo: number, type: string) =>
  `${isOutflow(type) ? '-' : '+'}${formatKoboShort(amountKobo)}`;

const formatTxDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-US', {
    month: 'short',
    day: '2-digit',
    year: 'numeric',
  });

/** "Recent Activity & Splits": the ledger's latest entries with the same tabs and search. */
export function RecentActivityCard({ accessToken }: { accessToken: string }) {
  const [tab, setTab] = useState<ActivityTab>('all');
  const [search, setSearch] = useState('');
  const query = useRecentTransactionsQuery(accessToken);

  const term = search.trim().toLowerCase();
  const filtered = (query.data?.data.items ?? []).filter((transaction) => {
    if (tab === 'wallet' && transaction.type !== 'wallet_allocation') return false;
    if (tab === 'beneficiary' && transaction.type !== 'beneficiary_transfer') return false;
    if (!term) return true;
    return `${transaction.description} ${transaction.destinationName ?? ''} ${transaction.reference ?? ''}`
      .toLowerCase()
      .includes(term);
  });
  const items = filtered.slice(0, RECENT_LIMIT);
  const ledgerLink = tab === 'all' ? '/transactions' : `/transactions?type=${tab}`;

  const cell = 'px-4 py-3';
  const header = (
    <thead>
      <tr className="border-b border-border-subtle text-left text-sm text-ink-secondary">
        <th scope="col" className={cn(cell, 'font-normal')}>
          Destination / Rule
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

  const emptyTitle = term ? 'No matching activity' : 'No activity yet';
  const emptyDescription = term ? 'Try a different search.' : 'Activities will be displayed here.';

  const emptyState = (
    <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
      <p className="text-base font-medium text-ink">
        {query.isError ? "We couldn't load your activity" : emptyTitle}
      </p>
      <p className="mt-1 max-w-sm text-sm text-ink-muted">
        {query.isError ? 'Check your connection and try again.' : emptyDescription}
      </p>
      {query.isError && (
        <button
          type="button"
          onClick={() => query.refetch()}
          className="mt-4 text-sm font-medium text-brand hover:underline"
        >
          Try again
        </button>
      )}
    </div>
  );

  return (
    <section className="rounded-3xl border border-border-subtle bg-surface-subtle p-2 sm:p-3">
      <div className="flex flex-wrap items-center justify-between gap-3 px-3 py-2">
        <h2 className="whitespace-nowrap text-lg text-ink sm:text-xl">
          Recent Activity &amp; Splits
        </h2>
        <div className="flex min-w-0 max-w-full flex-col gap-2 sm:flex-row sm:items-center">
          <SearchField value={search} onChange={setSearch} />
          <SegmentedControl value={tab} onChange={setTab} />
        </div>
      </div>

      <div className="mt-2 overflow-hidden rounded-2xl border border-border-subtle bg-surface">
        {!query.isLoading && (query.isError || items.length === 0) ? (
          <>
            <div className="overflow-x-auto">
              <table className="hidden w-full min-w-[640px] sm:table">{header}</table>
            </div>
            {emptyState}
          </>
        ) : (
          <>
            {/* Phones: one tappable card per transaction instead of a wide table. */}
            <ul className="divide-y divide-border-subtle sm:hidden" aria-busy={query.isLoading}>
              {query.isLoading
                ? Array.from({ length: 3 }, (_, i) => (
                    <li key={i} className="flex items-center gap-3 px-4 py-3.5" aria-hidden="true">
                      <span className="h-9 w-9 shrink-0 animate-pulse rounded-full bg-surface-muted" />
                      <span className="flex-1 space-y-2">
                        <span className="block h-3 w-2/3 animate-pulse rounded bg-surface-muted" />
                        <span className="block h-3 w-1/3 animate-pulse rounded bg-surface-muted" />
                      </span>
                    </li>
                  ))
                : items.map((tx) => (
                    <li key={tx.id}>
                      <Link
                        href="/transactions"
                        className="flex w-full items-center gap-3 px-4 py-3.5 text-left hover:bg-surface-subtle"
                      >
                        <KindIcon type={tx.type} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium text-ink">
                            {tx.destinationName ?? tx.description}
                          </span>
                          <span className="mt-0.5 block text-xs text-ink-muted">
                            {formatTxDate(tx.createdAt)}
                          </span>
                        </span>
                        <span className="flex shrink-0 flex-col items-end gap-1">
                          <span
                            className={cn(
                              'text-sm font-medium',
                              isOutflow(tx.type) ? 'text-ink' : 'text-success',
                            )}
                          >
                            {signedAmount(tx.amountKobo, tx.type)}
                          </span>
                          <StatusBadge status={tx.status} />
                        </span>
                      </Link>
                    </li>
                  ))}
            </ul>

            <div className="hidden overflow-x-auto sm:block">
              <table className="w-full min-w-[640px] text-left text-sm">
                {header}
                <tbody>
                  {query.isLoading
                    ? Array.from({ length: 3 }, (_, r) => (
                        <tr key={r} className="border-t border-border-subtle first:border-t-0">
                          {Array.from({ length: 6 }, (_, c) => (
                            <td key={c} className="px-4 py-5">
                              <div className="h-4 w-full max-w-36 animate-pulse rounded bg-surface-muted" />
                            </td>
                          ))}
                        </tr>
                      ))
                    : items.map((tx) => (
                        <tr
                          key={tx.id}
                          className="border-t border-border-subtle text-ink first:border-t-0 hover:bg-surface-subtle"
                        >
                          <td className={cell}>
                            <span className="flex items-center gap-3">
                              <KindIcon type={tx.type} />
                              <span
                                className="max-w-60 truncate"
                                title={tx.destinationName ?? tx.description}
                              >
                                {tx.destinationName ?? tx.description}
                              </span>
                            </span>
                          </td>
                          <td className={cell}>{TYPE_LABEL[tx.type] ?? tx.type}</td>
                          <td className={cn(cell, 'whitespace-nowrap')}>
                            {formatTxDate(tx.createdAt)}
                          </td>
                          <td className={cell}>
                            <StatusBadge status={tx.status} />
                          </td>
                          <td
                            className={cn(
                              cell,
                              'whitespace-nowrap font-medium',
                              isOutflow(tx.type) ? 'text-ink' : 'text-success',
                            )}
                          >
                            {signedAmount(tx.amountKobo, tx.type)}
                          </td>
                          <td className={cn(cell, 'text-right')}>
                            <Link
                              href="/transactions"
                              aria-label={`View transaction ${tx.reference ?? tx.id}`}
                              className="inline-flex rounded-lg p-1 text-ink hover:bg-surface-muted"
                            >
                              <ChevronRightIcon size={18} />
                            </Link>
                          </td>
                        </tr>
                      ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {filtered.length > 0 && (
        <div className="flex items-center justify-between px-3 pb-1 pt-4 text-sm">
          <p className="text-ink-muted">
            Showing {items.length} of {filtered.length.toLocaleString()} activity entries
          </p>
          <Link
            href={ledgerLink}
            className="inline-flex items-center gap-1 font-medium text-brand hover:underline"
          >
            View Full Ledger <ChevronRightIcon size={16} />
          </Link>
        </div>
      )}
    </section>
  );
}
