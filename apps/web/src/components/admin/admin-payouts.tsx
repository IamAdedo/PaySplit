'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { PAYOUT_STATES } from '@paysplit/shared';
import { useState } from 'react';

import { api } from '@/lib/api';
import { formatKobo } from '@/lib/money';

import {
  AdminSelect,
  AdminTitle,
  Empty,
  formatDate,
  humanizeStatus,
  LoadError,
  Panel,
  StatusPill,
  td,
  th,
} from './admin-ui';
import { useAdminToken } from './use-admin-token';

/** Payouts that POST /admin/payouts/:id/retry accepts (see admin.service.retryPayout). */
const RETRYABLE = new Set(['failed_retryable', 'pending']);

/**
 * Reference payments/ledger screen, mapped onto our payout legs: every provider
 * transfer with its status, plus the manual retry the admin API supports.
 */
export function AdminPayouts() {
  const token = useAdminToken();
  const queryClient = useQueryClient();
  const [status, setStatus] = useState('');
  const [message, setMessage] = useState<string | null>(null);

  const payouts = useQuery({
    queryKey: ['admin', 'payouts', status],
    queryFn: () => api.adminPayouts(token, status || undefined),
    enabled: token !== '',
  });

  const retry = useMutation({
    mutationFn: (id: string) => api.adminRetryPayout(token, id),
    onSuccess: async () => {
      setMessage('Payout queued for retry with its original reference');
      await queryClient.invalidateQueries({ queryKey: ['admin', 'payouts'] });
    },
    onError: (error) => setMessage(error.message),
  });

  const rows = payouts.data?.data ?? [];

  return (
    <div className="pb-6">
      <AdminTitle
        title="Payouts"
        crumbs={[{ label: 'Dashboard', href: '/admin' }, { label: 'Payouts' }]}
      />
      {message ? (
        <p role="status" className="mb-4 px-1 text-sm text-ink-secondary">
          {message}
        </p>
      ) : null}
      <Panel
        title="All payouts"
        right={
          <AdminSelect
            label="Status"
            value={status}
            onChange={(event) => setStatus(event.target.value)}
            className="w-52"
          >
            <option value="">All</option>
            {PAYOUT_STATES.map((state) => (
              <option key={state} value={state}>
                {humanizeStatus(state)}
              </option>
            ))}
          </AdminSelect>
        }
        footer={<span>{rows.length} payouts</span>}
      >
        {payouts.isError ? (
          <div className="p-3">
            <LoadError message={payouts.error.message} retry={() => payouts.refetch()} />
          </div>
        ) : (
          <table className="w-full">
            <thead>
              <tr>
                <th className={th}>Reference</th>
                <th className={th}>Amount</th>
                <th className={th}>Fee</th>
                <th className={th}>Status</th>
                <th className={th}>Attempts</th>
                <th className={th}>Created</th>
                <th className={th}>Action</th>
              </tr>
            </thead>
            <tbody>
              {payouts.isPending ? (
                <tr>
                  <td colSpan={7} className={td}>
                    Loading payouts…
                  </td>
                </tr>
              ) : rows.length ? (
                rows.map((payout) => (
                  <tr key={payout.id}>
                    <td className={td}>
                      <span className="block max-w-[220px] truncate">{payout.reference}</span>
                      <span className="block text-xs text-ink-muted">
                        cycle {payout.cycleId.slice(0, 8)}
                      </span>
                    </td>
                    <td className={td}>{formatKobo(payout.amountKobo)}</td>
                    <td className={td}>{formatKobo(payout.feeKobo)}</td>
                    <td className={td}>
                      <StatusPill status={payout.status} />
                    </td>
                    <td className={td}>{payout.attempts}</td>
                    <td className={td}>{formatDate(payout.createdAt, true)}</td>
                    <td className={td}>
                      {RETRYABLE.has(payout.status) ? (
                        <button
                          type="button"
                          className="text-brand hover:underline disabled:opacity-50"
                          disabled={retry.isPending}
                          onClick={() => retry.mutate(payout.id)}
                        >
                          Retry
                        </button>
                      ) : (
                        <span className="text-ink-faint">—</span>
                      )}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={7} className={td}>
                    <Empty title="No payouts" body="Nothing matches this filter." />
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        )}
      </Panel>
    </div>
  );
}
