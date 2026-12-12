'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { api } from '@/lib/api';
import { formatKobo, nairaToKobo, parseNaira } from '@/lib/money';

import {
  AdminSelect,
  AdminTitle,
  Empty,
  formatDate,
  LoadError,
  Panel,
  StatusPill,
  td,
  th,
} from './admin-ui';
import { useAdminToken } from './use-admin-token';

/**
 * Reference payments + test pay-in screens, mapped onto our admin salary pay-ins:
 * the queue of sandbox pay-ins and the form that initiates one for a verified user.
 */
export function AdminPayins() {
  const token = useAdminToken();
  const queryClient = useQueryClient();
  const [userId, setUserId] = useState('');
  const [amount, setAmount] = useState('');
  const [message, setMessage] = useState<string | null>(null);

  const users = useQuery({
    queryKey: ['admin', 'users'],
    queryFn: () => api.adminUsers(token),
    enabled: token !== '',
  });
  const payins = useQuery({
    queryKey: ['admin', 'payins'],
    queryFn: () => api.adminSalaryPayins(token),
    enabled: token !== '',
  });

  const initiate = useMutation({
    mutationFn: (body: { userId: string; amountKobo: number }) =>
      api.adminInitiateSalaryPayin(token, body),
    onSuccess: async () => {
      setMessage('Salary pay-in queued for the worker');
      setAmount('');
      await queryClient.invalidateQueries({ queryKey: ['admin', 'payins'] });
    },
    onError: (error) => setMessage(error.message),
  });

  const userRows = users.data?.data ?? [];
  const eligibleUsers = userRows.filter((user) => user.kycStatus === 'verified');
  const payinRows = payins.data?.data ?? [];
  const emailFor = (id: string): string =>
    userRows.find((user) => user.id === id)?.email ?? id.slice(0, 8);
  const amountNaira = parseNaira(amount);
  const amountKobo = amountNaira === null ? null : nairaToKobo(amountNaira);

  return (
    <div className="pb-6">
      <AdminTitle
        title="Salary pay-ins"
        crumbs={[{ label: 'Dashboard', href: '/admin' }, { label: 'Salary pay-ins' }]}
      />
      <Panel title="Initiate a salary pay-in">
        <div className="flex flex-wrap items-end gap-3 p-4">
          <AdminSelect
            label="Verified user"
            value={userId}
            onChange={(event) => setUserId(event.target.value)}
            className="min-w-[260px] flex-1"
          >
            <option value="">Select a verified user</option>
            {eligibleUsers.map((user) => (
              <option key={user.id} value={user.id}>
                {user.email}
              </option>
            ))}
          </AdminSelect>
          <Field
            id="payin-amount"
            label="Amount (NGN)"
            inputMode="decimal"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            className="max-w-[200px]"
          />
          <Button
            onClick={() => {
              if (userId && amountKobo) initiate.mutate({ userId, amountKobo });
            }}
            isLoading={initiate.isPending}
            disabled={!userId || !amountKobo || amountKobo <= 0}
          >
            Queue pay-in
          </Button>
        </div>
      </Panel>
      {message ? (
        <p role="status" className="mb-4 mt-4 px-1 text-sm text-ink-secondary">
          {message}
        </p>
      ) : null}
      <div className="mt-6">
        <Panel title="All salary pay-ins" footer={<span>{payinRows.length} pay-ins</span>}>
          {payins.isError ? (
            <div className="p-3">
              <LoadError message={payins.error.message} retry={() => payins.refetch()} />
            </div>
          ) : (
            <table className="w-full">
              <thead>
                <tr>
                  <th className={th}>Reference</th>
                  <th className={th}>User</th>
                  <th className={th}>Amount</th>
                  <th className={th}>Status</th>
                  <th className={th}>Execution</th>
                  <th className={th}>Created</th>
                </tr>
              </thead>
              <tbody>
                {payins.isPending ? (
                  <tr>
                    <td colSpan={6} className={td}>
                      Loading pay-ins…
                    </td>
                  </tr>
                ) : payinRows.length ? (
                  payinRows.map((payin) => (
                    <tr key={payin.id}>
                      <td className={td}>{payin.reference}</td>
                      <td className={td}>{emailFor(payin.userId)}</td>
                      <td className={td}>{formatKobo(payin.amountKobo)}</td>
                      <td className={td}>
                        <StatusPill status={payin.status} />
                      </td>
                      <td className={td}>
                        {payin.executionId ? payin.executionId.slice(0, 8) : '—'}
                      </td>
                      <td className={td}>{formatDate(payin.createdAt, true)}</td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={6} className={td}>
                      <Empty
                        title="No salary pay-ins yet"
                        body="Queue one above for a verified user to try the split flow."
                      />
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          )}
        </Panel>
      </div>
    </div>
  );
}
