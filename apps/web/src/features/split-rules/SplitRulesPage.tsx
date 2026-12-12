'use client';

import { useMemo, useState } from 'react';

import { FormAlert } from '@/components/ui/form-alert';
import { paginate } from '@/lib/paginate';
import { useAccessToken } from '@/lib/use-access-token';
import { useDebouncedValue } from '@/lib/use-debounced-value';

import { ConfirmDialog } from '@/features/destinations/components/ConfirmDialog';
import {
  PageHeader,
  SearchField,
  SegmentedControl,
  TablePagination,
} from '@/features/destinations/components/controls';
import { PlusIcon } from '@/features/destinations/components/icons';

import { AllocationSummary } from './AllocationSummary';
import { SplitRuleFormModal } from './SplitRuleFormModal';
import { SplitRulesTable } from './SplitRulesTable';
import {
  useDeleteSplitRuleMutation,
  useSalaryBaselineQuery,
  useSetSplitRuleStatusMutation,
  useSplitRulesQuery,
} from './split-rules.queries';
import {
  toSplitRuleView,
  toSplitRulesSummary,
  type SplitRuleStatusFilter,
  type SplitRuleView,
} from './split-rule.types';

const PAGE_SIZE = 10;

const STATUS_TABS: ReadonlyArray<{ value: SplitRuleStatusFilter; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'active', label: 'Active' },
  { value: 'paused', label: 'Paused' },
];

type ModalState =
  | { kind: 'create' }
  | { kind: 'edit'; rule: SplitRuleView }
  | { kind: 'delete'; rule: SplitRuleView }
  | null;

export function SplitRulesPage() {
  const accessToken = useAccessToken();
  const [status, setStatus] = useState<SplitRuleStatusFilter>('all');
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search.trim());
  const [modal, setModal] = useState<ModalState>(null);

  // The page belongs to one tab + search: changing either goes back to page 1.
  const filterKey = `${status}|${debouncedSearch}`;
  const [pageState, setPageState] = useState({ key: filterKey, page: 1 });
  const page = pageState.key === filterKey ? pageState.page : 1;

  const rulesQuery = useSplitRulesQuery(accessToken);
  const baselineQuery = useSalaryBaselineQuery(accessToken);
  const setStatusMutation = useSetSplitRuleStatusMutation(accessToken);
  const deleteRule = useDeleteSplitRuleMutation(accessToken);

  const views = useMemo(
    () => (rulesQuery.data?.data ?? []).map(toSplitRuleView),
    [rulesQuery.data],
  );
  const summary = useMemo(
    () => toSplitRulesSummary(views, baselineQuery.data ?? 0),
    [views, baselineQuery.data],
  );

  const searchText = debouncedSearch.toLowerCase();
  const filtered = views.filter((rule) => {
    if (status !== 'all' && rule.status !== status) return false;
    if (!searchText) return true;
    return [rule.name, rule.destinationLabel].join(' ').toLowerCase().includes(searchText);
  });
  const pageData = paginate(filtered, page, PAGE_SIZE);

  // Several rows can be toggled at once; track each one rather than the mutation's single state.
  const [busyIds, setBusyIds] = useState<ReadonlySet<string>>(new Set());
  const [toggleError, setToggleError] = useState<unknown>(null);

  const toggleStatus = (rule: SplitRuleView) => {
    setToggleError(null);
    setBusyIds((prev) => new Set(prev).add(rule.id));
    setStatusMutation.mutate(
      { id: rule.id, status: rule.status === 'active' ? 'paused' : 'active' },
      {
        onError: setToggleError,
        onSettled: () =>
          setBusyIds((prev) => {
            const next = new Set(prev);
            next.delete(rule.id);
            return next;
          }),
      },
    );
  };

  const hasFilters = Boolean(debouncedSearch) || status !== 'all';

  return (
    <>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <PageHeader
          title="Split Rules"
          crumbs={[{ label: 'Dashboard', to: '/dashboard' }, { label: 'Split Rules' }]}
        />
        <button
          type="button"
          onClick={() => setModal({ kind: 'create' })}
          className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-brand-light px-5 text-[15px] font-medium text-white shadow-xs hover:bg-brand-light-hover"
        >
          <PlusIcon size={18} /> Add New Rule
        </button>
      </div>

      <section className="space-y-4 rounded-[28px] border border-border-subtle bg-surface p-3 sm:p-4">
        <AllocationSummary
          summary={summary}
          isLoading={rulesQuery.isLoading || baselineQuery.isLoading}
          isError={rulesQuery.isError || baselineQuery.isError}
          onRetry={() => {
            void rulesQuery.refetch();
            void baselineQuery.refetch();
          }}
        />

        <div className="rounded-3xl border border-border-subtle bg-surface-subtle p-2 sm:p-3">
          <div className="flex flex-wrap items-center justify-between gap-3 px-3 py-2">
            <h2 className="whitespace-nowrap text-lg font-medium text-ink sm:text-xl">
              All Salary Rules
            </h2>
            <div className="flex min-w-0 max-w-full flex-col gap-2 sm:flex-row sm:items-center">
              <SearchField value={search} onChange={setSearch} />
              <SegmentedControl
                ariaLabel="Rule status"
                value={status}
                onChange={setStatus}
                options={STATUS_TABS}
                className="max-w-full overflow-x-auto"
              />
            </div>
          </div>

          {toggleError !== null && (
            <div className="px-1 pb-2">
              <FormAlert
                error={toggleError}
                fallback="Couldn't update the rule. Please try again."
              />
            </div>
          )}

          <div className="mt-2 overflow-hidden rounded-2xl border border-border-subtle bg-surface">
            <SplitRulesTable
              rules={pageData.items}
              isLoading={rulesQuery.isLoading}
              isError={rulesQuery.isError && views.length === 0}
              onRetry={() => rulesQuery.refetch()}
              emptyTitle={hasFilters ? 'No matching rules' : 'No split rules yet'}
              emptyDescription={
                hasFilters
                  ? 'Try another search or tab.'
                  : 'Add a rule to send part of every salary to a wallet or beneficiary automatically.'
              }
              busyIds={busyIds}
              onToggleStatus={toggleStatus}
              onEdit={(rule) => setModal({ kind: 'edit', rule })}
              onDelete={(rule) => {
                deleteRule.reset();
                setModal({ kind: 'delete', rule });
              }}
            />
          </div>

          {pageData.total > 0 && (
            <TablePagination
              page={pageData.page}
              totalPages={pageData.totalPages}
              shown={pageData.items.length}
              total={pageData.total}
              noun={pageData.total === 1 ? 'rule' : 'rules'}
              onPageChange={(next) => setPageState({ key: filterKey, page: next })}
            />
          )}
        </div>
      </section>

      {modal?.kind === 'create' && <SplitRuleFormModal onClose={() => setModal(null)} />}
      {modal?.kind === 'edit' && (
        <SplitRuleFormModal
          rule={modal.rule.linkedRule}
          destination={{
            type: modal.rule.destinationType,
            id: modal.rule.destinationId,
            name: modal.rule.destinationName,
            detail: modal.rule.destinationType === 'wallet' ? 'Wallet' : undefined,
          }}
          onClose={() => setModal(null)}
        />
      )}
      {modal?.kind === 'delete' && (
        <ConfirmDialog
          title={`Delete "${modal.rule.name}"?`}
          description={`Future salaries won't be split to ${modal.rule.destinationName}. Past splits and transactions stay in your history.`}
          confirmLabel="Delete rule"
          destructive
          isLoading={deleteRule.isPending}
          error={deleteRule.error}
          onCancel={() => setModal(null)}
          onConfirm={() => deleteRule.mutate(modal.rule.id, { onSuccess: () => setModal(null) })}
        />
      )}
    </>
  );
}
