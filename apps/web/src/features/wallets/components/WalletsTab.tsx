'use client';

import { useState, type ReactNode } from 'react';

import { Button } from '@/components/ui/button';
import {
  EmptyState,
  SearchField,
  SegmentedControl,
  Spinner,
  TableCard,
  TablePagination,
} from '@/features/destinations/components/controls';
import { LedgerTable } from '@/features/destinations/components/LedgerTable';
import { PlusIcon } from '@/features/destinations/components/icons';
import {
  SplitRuleFormModal,
  type RuleDestination,
} from '@/features/split-rules/SplitRuleFormModal';
import { useAccessToken } from '@/lib/use-access-token';
import { useDebouncedValue } from '@/lib/use-debounced-value';

import { useWalletActivityQuery, useWalletViewsQuery } from '../wallets.queries';
import type { WalletActivityDirection } from '../wallets.types';
import { WalletCard } from './WalletCard';
import { WalletFormModal } from './WalletFormModal';

const DIRECTION_OPTIONS = [
  { value: 'all', label: 'All' },
  { value: 'in', label: 'Money in' },
  { value: 'out', label: 'Money out' },
] as const;

const PAGE_SIZE = 10;

export function WalletsTab({ tabs }: { tabs?: ReactNode }) {
  const accessToken = useAccessToken();
  const walletsQuery = useWalletViewsQuery(accessToken);
  const [isCreating, setIsCreating] = useState(false);
  const [ruleFor, setRuleFor] = useState<RuleDestination | null>(null);

  const [direction, setDirection] = useState<WalletActivityDirection>('all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const debouncedSearch = useDebouncedValue(search.trim());
  const activityQuery = useWalletActivityQuery(accessToken, {
    page,
    limit: PAGE_SIZE,
    direction,
    search: debouncedSearch,
  });
  const activity = activityQuery.data;

  const wallets = walletsQuery.data ?? [];

  return (
    <>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        {tabs}
        <Button className="h-11 px-5 text-[15px] font-medium" onClick={() => setIsCreating(true)}>
          <PlusIcon size={20} /> Create Wallet
        </Button>
      </div>

      <div className="mt-6">
        {walletsQuery.isPending ? (
          <Spinner />
        ) : walletsQuery.isError ? (
          <EmptyState
            title="We couldn't load your wallets"
            description="Check your connection and try again."
            action={
              <Button
                variant="secondary"
                className="h-10 text-sm"
                onClick={() => walletsQuery.refetch()}
              >
                Retry
              </Button>
            }
          />
        ) : wallets.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-border">
            <EmptyState
              title="No wallets yet"
              description="Create a wallet for a goal (rent, school fees, a trip) and split part of every salary into it."
              action={
                <Button className="h-10 text-sm" onClick={() => setIsCreating(true)}>
                  Create Wallet
                </Button>
              }
            />
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
            {wallets.map((wallet) => (
              <WalletCard key={wallet.id} wallet={wallet} />
            ))}
          </div>
        )}
      </div>

      <div className="mt-8">
        <TableCard
          title="All Wallet Activity"
          actions={
            <>
              <SearchField
                value={search}
                onChange={(value) => {
                  setSearch(value);
                  setPage(1);
                }}
              />
              <SegmentedControl
                ariaLabel="Filter wallet activity"
                value={direction}
                onChange={(value) => {
                  setDirection(value);
                  setPage(1);
                }}
                options={DIRECTION_OPTIONS}
              />
            </>
          }
          footer={
            activity && activity.total > 0 ? (
              <TablePagination
                page={activity.page}
                totalPages={activity.totalPages}
                shown={activity.items.length}
                total={activity.total}
                onPageChange={setPage}
              />
            ) : null
          }
        >
          <LedgerTable
            entries={activity?.items ?? []}
            isLoading={activityQuery.isPending}
            error={activityQuery.error}
            emptyTitle={
              debouncedSearch ? 'No activity matches your search' : 'No wallet activity yet'
            }
            emptyDescription={
              debouncedSearch
                ? undefined
                : 'Salary splits into your wallets and moves back to salary will show here.'
            }
          />
        </TableCard>
      </div>

      {isCreating && (
        <WalletFormModal
          onClose={() => setIsCreating(false)}
          onCreated={(wallet, { createRule }) => {
            setIsCreating(false);
            if (createRule) setRuleFor({ type: 'wallet', id: wallet.id, name: wallet.name });
          }}
        />
      )}
      {ruleFor && <SplitRuleFormModal destination={ruleFor} onClose={() => setRuleFor(null)} />}
    </>
  );
}
