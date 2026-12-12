'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';

import { FormAlert } from '@/components/ui/form-alert';
import { useDebouncedValue } from '@/lib/use-debounced-value';
import { useAccessToken } from '@/lib/use-access-token';

import {
  PageHeader,
  SearchField,
  SegmentedControl,
  TablePagination,
} from '@/features/destinations/components/controls';

import { ExportStatementButton } from '../components/ExportStatementButton';
import { TransactionDetailsDrawer } from '../components/TransactionDetailsDrawer';
import { TransactionsTable } from '../components/TransactionsTable';
import { useTransactionsQuery } from '../transactions.queries';
import type { TransactionTypeFilter, TransactionView } from '../transaction.types';

const PAGE_SIZE = 10;

const TYPE_TABS: ReadonlyArray<{ value: TransactionTypeFilter; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'wallet', label: 'Wallet' },
  { value: 'beneficiary', label: 'Beneficiary' },
];

const isTypeFilter = (value: string | null): value is TransactionTypeFilter =>
  value === 'all' || value === 'wallet' || value === 'beneficiary' || value === 'salary';

export function TransactionsPage() {
  const accessToken = useAccessToken();
  // The tab lives in the URL so the dashboard can deep-link (?type=wallet) and Back works.
  const router = useRouter();
  const searchParams = useSearchParams();
  const typeParam = searchParams.get('type');
  const type: TransactionTypeFilter = isTypeFilter(typeParam) ? typeParam : 'all';

  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search.trim());
  const [openTx, setOpenTx] = useState<TransactionView | null>(null);

  // The page belongs to one tab + search: changing either goes back to page 1 without an effect.
  const filterKey = `${type}|${debouncedSearch}`;
  const [pageState, setPageState] = useState({ key: filterKey, page: 1 });
  const page = pageState.key === filterKey ? pageState.page : 1;

  const setType = (next: TransactionTypeFilter) => {
    const params = new URLSearchParams(searchParams);
    if (next === 'all') params.delete('type');
    else params.set('type', next);
    const suffix = params.toString();
    router.replace(suffix ? `/transactions?${suffix}` : '/transactions', { scroll: false });
  };

  const filters = { type, search: debouncedSearch || undefined };
  const query = useTransactionsQuery(accessToken, { ...filters, page, limit: PAGE_SIZE });
  const items = query.data?.items ?? [];

  return (
    <>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <PageHeader
          title="Transactions"
          crumbs={[{ label: 'Dashboard', to: '/dashboard' }, { label: 'Transactions' }]}
        />
        <ExportStatementButton filters={filters} />
      </div>

      <section className="rounded-[28px] border border-border-subtle bg-surface p-2 sm:p-3">
        <div className="rounded-3xl border border-border-subtle bg-surface-subtle p-2 sm:p-3">
          <div className="flex flex-col gap-3 px-3 py-2 sm:flex-row sm:items-center sm:justify-between">
            <h2 className="text-lg font-medium text-ink">Transaction &amp; Splits History</h2>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <SearchField value={search} onChange={setSearch} placeholder="Search" />
              <SegmentedControl
                ariaLabel="Transaction type"
                value={type === 'salary' ? 'all' : type}
                onChange={setType}
                options={TYPE_TABS}
                className="max-w-full overflow-x-auto"
              />
            </div>
          </div>

          <div className="mt-2 overflow-hidden rounded-2xl border border-border-subtle bg-surface">
            <TransactionsTable
              transactions={items}
              isLoading={query.isLoading}
              isError={query.isError}
              onRetry={() => query.refetch()}
              onOpen={setOpenTx}
              loadingRows={PAGE_SIZE}
              emptyTitle={debouncedSearch ? 'No matching transactions' : 'No transactions yet'}
              emptyDescription={
                debouncedSearch
                  ? `Nothing matches "${debouncedSearch}". Try a reference, destination or category.`
                  : 'Salary credits, wallet allocations and beneficiary transfers will appear here.'
              }
            />
          </div>

          {query.isError && items.length > 0 && (
            <div className="mt-3">
              <FormAlert
                error={query.error}
                fallback="Couldn't refresh transactions. Showing the last loaded page."
              />
            </div>
          )}

          {query.data && query.data.total > 0 && (
            <TablePagination
              page={query.data.page}
              totalPages={query.data.totalPages}
              shown={items.length}
              total={query.data.total}
              onPageChange={(next) => {
                setPageState({ key: filterKey, page: next });
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            />
          )}
        </div>
      </section>

      {openTx && <TransactionDetailsDrawer transaction={openTx} onClose={() => setOpenTx(null)} />}
    </>
  );
}
