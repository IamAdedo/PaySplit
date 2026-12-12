'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { api } from '@/lib/api';

import { AdminTitle, Empty, formatDate, LoadError, Panel, Pill, td, th } from './admin-ui';
import { useAdminToken } from './use-admin-token';

/**
 * Reconciliation queue from the reference overview's mismatch alert: audit-log
 * entries the admin API exposes, with the resolve action for open mismatches.
 */
export function AdminReconciliation() {
  const token = useAdminToken();
  const queryClient = useQueryClient();
  const [message, setMessage] = useState<string | null>(null);

  const entries = useQuery({
    queryKey: ['admin', 'reconciliation'],
    queryFn: () => api.adminReconciliation(token),
    enabled: token !== '',
  });

  const resolve = useMutation({
    mutationFn: (id: string) => api.adminResolveReconciliation(token, id),
    onSuccess: async () => {
      setMessage('Reconciliation item resolved');
      await queryClient.invalidateQueries({ queryKey: ['admin', 'reconciliation'] });
    },
    onError: (error) => setMessage(error.message),
  });

  const rows = entries.data?.data ?? [];
  const openCount = rows.filter((entry) => entry.action === 'reconciliation.mismatch').length;

  return (
    <div className="pb-6">
      <AdminTitle
        title="Reconciliation"
        crumbs={[{ label: 'Dashboard', href: '/admin' }, { label: 'Reconciliation' }]}
      />
      {message ? (
        <p role="status" className="mb-4 px-1 text-sm text-ink-secondary">
          {message}
        </p>
      ) : null}
      <Panel
        title="Audit trail"
        footer={
          <span>
            {openCount} open mismatch{openCount === 1 ? '' : 'es'} · {rows.length} entries
          </span>
        }
      >
        {entries.isError ? (
          <div className="p-3">
            <LoadError message={entries.error.message} retry={() => entries.refetch()} />
          </div>
        ) : (
          <table className="w-full">
            <thead>
              <tr>
                <th className={th}>Action</th>
                <th className={th}>Entity</th>
                <th className={th}>Details</th>
                <th className={th}>Created</th>
                <th className={th}>Action</th>
              </tr>
            </thead>
            <tbody>
              {entries.isPending ? (
                <tr>
                  <td colSpan={5} className={td}>
                    Loading reconciliation entries…
                  </td>
                </tr>
              ) : rows.length ? (
                rows.map((entry) => (
                  <tr key={entry.id}>
                    <td className={td}>
                      <Pill tone={entry.action === 'reconciliation.mismatch' ? 'warn' : 'ok'}>
                        {entry.action}
                      </Pill>
                    </td>
                    <td className={td}>
                      {entry.entity}
                      {entry.entityId ? (
                        <span className="block text-xs text-ink-muted">
                          {entry.entityId.slice(0, 8)}
                        </span>
                      ) : null}
                    </td>
                    <td className={td}>
                      <span
                        className="block max-w-[280px] truncate text-xs text-ink-muted"
                        title={entry.after ? JSON.stringify(entry.after) : undefined}
                      >
                        {entry.after ? JSON.stringify(entry.after) : '—'}
                      </span>
                    </td>
                    <td className={td}>{formatDate(entry.createdAt, true)}</td>
                    <td className={td}>
                      {entry.action === 'reconciliation.mismatch' ? (
                        <button
                          type="button"
                          className="text-brand hover:underline disabled:opacity-50"
                          disabled={resolve.isPending}
                          onClick={() => resolve.mutate(entry.id)}
                        >
                          Resolve
                        </button>
                      ) : (
                        <span className="text-ink-faint">resolved</span>
                      )}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={5} className={td}>
                    <Empty
                      title="No mismatches recorded"
                      body="Provider settlements agree with the ledger."
                    />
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
