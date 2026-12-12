'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/features/destinations/components/ConfirmDialog';
import {
  EmptyState,
  PageHeader,
  Panel,
  Spinner,
  StatusBadge,
  TablePagination,
} from '@/features/destinations/components/controls';
import { LinkedRuleCard, StatCard } from '@/features/destinations/components/DetailBlocks';
import { ArrowLeftIcon, PencilIcon, TrashIcon } from '@/features/destinations/components/icons';
import { LedgerTable } from '@/features/destinations/components/LedgerTable';
import { SplitRuleFormModal } from '@/features/split-rules/SplitRuleFormModal';
import { ApiError } from '@/lib/api';
import { formatKoboShort } from '@/lib/money';
import { useAccessToken } from '@/lib/use-access-token';

import {
  useBeneficiaryQuery,
  useBeneficiaryTotalsQuery,
  useBeneficiaryTransactionsQuery,
  useDeleteBeneficiaryMutation,
} from '../beneficiaries.queries';
import { BeneficiaryFormModal } from '../components/BeneficiaryFormModal';

const PAGE_SIZE = 10;

type OpenModal = 'edit' | 'rule' | 'delete' | null;

export function BeneficiaryDetailPage() {
  const { id = '' } = useParams<{ id: string }>();
  const router = useRouter();
  const accessToken = useAccessToken();
  const beneficiaryQuery = useBeneficiaryQuery(accessToken, id);
  const beneficiary = beneficiaryQuery.data;
  const totals = useBeneficiaryTotalsQuery(accessToken, beneficiary);
  const deleteBeneficiary = useDeleteBeneficiaryMutation(accessToken);
  const [openModal, setOpenModal] = useState<OpenModal>(null);
  const [page, setPage] = useState(1);
  const historyQuery = useBeneficiaryTransactionsQuery(accessToken, beneficiary, {
    page,
    limit: PAGE_SIZE,
  });
  const history = historyQuery.data;

  const crumbs = [
    { label: 'Dashboard', to: '/dashboard' },
    { label: 'Destinations', to: '/beneficiaries' },
    { label: beneficiary?.accountName ?? 'Beneficiary' },
  ];

  if (beneficiaryQuery.isPending) {
    return (
      <>
        <PageHeader title="Destinations" crumbs={crumbs} />
        <Panel>
          <Spinner />
        </Panel>
      </>
    );
  }

  if (beneficiaryQuery.isError || !beneficiary) {
    const notFound =
      beneficiaryQuery.error instanceof ApiError && beneficiaryQuery.error.status === 404;
    return (
      <>
        <PageHeader title="Destinations" crumbs={crumbs} />
        <Panel>
          <EmptyState
            title={notFound ? 'Beneficiary not found' : "We couldn't load this beneficiary"}
            description={
              notFound ? 'They may have been removed.' : 'Check your connection and try again.'
            }
            action={
              <Link href="/beneficiaries">
                <Button variant="secondary" className="h-10 text-sm">
                  Back to Beneficiaries
                </Button>
              </Link>
            }
          />
        </Panel>
      </>
    );
  }

  return (
    <>
      <PageHeader title="Destinations" crumbs={crumbs} />
      <Panel>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <Link
              href="/beneficiaries"
              aria-label="Back to Beneficiaries"
              className="rounded-lg p-1.5 text-ink hover:bg-surface-muted"
            >
              <ArrowLeftIcon size={24} />
            </Link>
            <h2 className="truncate text-2xl font-medium text-ink">{beneficiary.accountName}</h2>
            {beneficiary.status === 'paused' && <StatusBadge status="paused" />}
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              className="h-11 px-4 text-[15px] font-medium text-ink"
              onClick={() => setOpenModal('edit')}
            >
              <PencilIcon size={20} /> Edit
            </Button>
            <Button
              variant="ghost"
              className="h-11 px-4 text-[15px] font-medium text-danger hover:bg-danger-soft"
              onClick={() => setOpenModal('delete')}
            >
              <TrashIcon size={20} /> Remove
            </Button>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(300px,380px)_1fr]">
          <aside className="space-y-4 rounded-3xl border border-border-subtle bg-surface-subtle p-3">
            <StatCard
              label="Total Allocated"
              value={totals.data ? formatKoboShort(totals.data.allocated) : '—'}
              caption="Cumulative salary split"
            />

            <h3 className="px-3 pt-2 text-xl text-ink">Linked Rule</h3>
            <LinkedRuleCard
              layout="stacked"
              rule={beneficiary.linkedRule}
              onReconfigure={() => setOpenModal('rule')}
              onCreate={() => setOpenModal('rule')}
            />

            <AccountDetails
              maskedAccountNumber={beneficiary.maskedAccountNumber}
              rows={[
                ['Account Name', beneficiary.accountName],
                ['Bank Name', beneficiary.bankName],
                ['Category', beneficiary.categoryName],
                ['Narration', beneficiary.narration ?? undefined],
              ]}
            />
          </aside>

          <section className="min-w-0 rounded-3xl border border-border-subtle bg-surface-subtle p-2 sm:p-3">
            <h3 className="px-3 py-3 text-xl text-ink">Transfer History</h3>
            <div className="overflow-hidden rounded-2xl border border-border-subtle bg-surface">
              <LedgerTable
                compact
                tone="beneficiary"
                entries={history?.items ?? []}
                isLoading={historyQuery.isPending}
                error={historyQuery.error}
                emptyTitle="No transfers yet"
                emptyDescription="Salary split transfers to this beneficiary will show here."
              />
            </div>
            {history && history.total > 0 && (
              <TablePagination
                page={history.page}
                totalPages={history.totalPages}
                shown={history.items.length}
                total={history.total}
                noun="transfers"
                onPageChange={setPage}
              />
            )}
          </section>
        </div>
      </Panel>

      {openModal === 'edit' && (
        <BeneficiaryFormModal beneficiary={beneficiary} onClose={() => setOpenModal(null)} />
      )}
      {openModal === 'rule' && (
        <SplitRuleFormModal
          destination={{
            type: 'beneficiary',
            id: beneficiary.id,
            name: beneficiary.accountName,
            detail: [beneficiary.bankName, beneficiary.maskedAccountNumber]
              .filter(Boolean)
              .join(' · '),
          }}
          rule={beneficiary.linkedRule}
          onClose={() => setOpenModal(null)}
        />
      )}
      {openModal === 'delete' && (
        <ConfirmDialog
          title={`Remove ${beneficiary.accountName}?`}
          description="Their split rule must be deleted first. Past transfers stay in your transaction history."
          confirmLabel="Remove"
          destructive
          isLoading={deleteBeneficiary.isPending}
          error={deleteBeneficiary.error}
          onCancel={() => {
            setOpenModal(null);
            deleteBeneficiary.reset();
          }}
          onConfirm={() =>
            deleteBeneficiary.mutate(beneficiary.id, {
              onSuccess: () => router.replace('/beneficiaries'),
            })
          }
        />
      )}
    </>
  );
}

function AccountDetails({
  maskedAccountNumber,
  rows,
}: {
  maskedAccountNumber: string;
  rows: Array<[string, string | undefined]>;
}) {
  // Our API only returns the masked number, so there is nothing to reveal or copy.
  return (
    <div className="rounded-3xl border border-border-subtle bg-surface p-5">
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm text-ink-muted">Account Number:</p>
      </div>
      <p className="mt-1 break-all text-4xl font-medium tracking-tight text-ink tabular-nums">
        {maskedAccountNumber}
      </p>
      <dl className="mt-5 space-y-3">
        {rows
          .filter(([, value]) => value)
          .map(([label, value]) => (
            <div key={label}>
              <dt className="text-sm text-ink-muted">{label}:</dt>
              <dd className="mt-0.5 text-lg text-ink">{value}</dd>
            </div>
          ))}
      </dl>
    </div>
  );
}
