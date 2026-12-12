'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CYCLE_STATES } from '@paysplit/shared';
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

/**
 * Reference "Split runs" board (apps/web/app/admin/(console)/runs), mapped onto
 * our cycles: the same status filter and paginated list, plus the resume action
 * for cycles the kill switch paused.
 */
export function AdminCycles() {
  const token = useAdminToken();
  const queryClient = useQueryClient();
  const [status, setStatus] = useState('');
  const [message, setMessage] = useState<string | null>(null);

  const cycles = useQuery({
    queryKey: ['admin', 'cycles', status],
    queryFn: () => api.adminCycles(token, status || undefined),
    enabled: token !== '',
  });

  const resume = useMutation({
    mutationFn: (id: string) => api.adminResumeCycle(token, id),
    onSuccess: async (response) => {
      setMessage(`Cycle ${response.data.status.replace(/_/g, ' ')}`);
      await queryClient.invalidateQueries({ queryKey: ['admin', 'cycles'] });
    },
    onError: (error) => setMessage(error.message),
  });

  const rows = cycles.data?.data ?? [];

  return (
    <div className="pb-6">
      <AdminTitle
        title="Split runs"
        crumbs={[{ label: 'Dashboard', href: '/admin' }, { label: 'Cycles' }]}
      />
      {message ? (
        <p role="status" className="mb-4 px-1 text-sm text-ink-secondary">
          {message}
        </p>
      ) : null}
      <Panel
        title="All cycles"
        right={
          <AdminSelect
            label="Status"
            value={status}
            onChange={(event) => setStatus(event.target.value)}
            className="w-52"
          >
            <option value="">All</option>
            {CYCLE_STATES.map((state) => (
              <option key={state} value={state}>
                {humanizeStatus(state)}
              </option>
            ))}
          </AdminSelect>
        }
        footer={<span>{rows.length} cycles</span>}
      >
        {cycles.isError ? (
          <div className="p-3">
            <LoadError message={cycles.error.message} retry={() => cycles.refetch()} />
          </div>
        ) : (
          <table className="w-full">
            <thead>
              <tr>
                <th className={th}>User</th>
                <th className={th}>Period</th>
                <th className={th}>Status</th>
                <th className={th}>Income</th>
                <th className={th}>Debit</th>
                <th className={th}>Payouts</th>
                <th className={th}>Created</th>
                <th className={th}>Action</th>
              </tr>
            </thead>
            <tbody>
              {cycles.isPending ? (
                <tr>
                  <td colSpan={8} className={td}>
                    Loading cycles…
                  </td>
                </tr>
              ) : rows.length ? (
                rows.map((cycle) => {
                  const settled = cycle.payouts.filter((payout) => payout === 'success').length;
                  return (
                    <tr key={cycle.id}>
                      <td className={td}>{cycle.userEmail}</td>
                      <td className={td}>{cycle.period}</td>
                      <td className={td}>
                        <StatusPill status={cycle.status} />
                      </td>
                      <td className={td}>{formatKobo(cycle.incomeKobo)}</td>
                      <td className={td}>{formatKobo(cycle.totalDebitKobo)}</td>
                      <td className={td}>
                        {settled}/{cycle.payouts.length || 0} settled
                      </td>
                      <td className={td}>{formatDate(cycle.createdAt, true)}</td>
                      <td className={td}>
                        {cycle.status === 'paused_by_admin' ? (
                          <button
                            type="button"
                            className="text-brand hover:underline disabled:opacity-50"
                            disabled={resume.isPending}
                            onClick={() => resume.mutate(cycle.id)}
                          >
                            Resume
                          </button>
                        ) : (
                          <span className="text-ink-faint">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={8} className={td}>
                    <Empty title="No cycles" body="Nothing matches this filter." />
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
