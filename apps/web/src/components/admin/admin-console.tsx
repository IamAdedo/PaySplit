'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { formatKobo } from '@paysplit/shared';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { adminTokenStorage, api } from '@/lib/api';

export function AdminConsole() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [token, setToken] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [payinUserId, setPayinUserId] = useState('');
  const [payinAmount, setPayinAmount] = useState('');

  useEffect(() => {
    const stored = adminTokenStorage.get();
    if (!stored) {
      router.replace('/admin/login');
      return;
    }
    setToken(stored);
  }, [router]);

  const adminToken = token ?? '';
  const enabled = adminToken !== '';
  const users = useQuery({
    queryKey: ['admin', 'users'],
    queryFn: () => api.adminUsers(adminToken),
    enabled,
  });
  const cycles = useQuery({
    queryKey: ['admin', 'cycles'],
    queryFn: () => api.adminCycles(adminToken),
    enabled,
  });
  const payouts = useQuery({
    queryKey: ['admin', 'payouts'],
    queryFn: () => api.adminPayouts(adminToken),
    enabled,
  });
  const payins = useQuery({
    queryKey: ['admin', 'payins'],
    queryFn: () => api.adminSalaryPayins(adminToken),
    enabled,
  });
  const reconciliation = useQuery({
    queryKey: ['admin', 'reconciliation'],
    queryFn: () => api.adminReconciliation(adminToken),
    enabled,
  });
  const killSwitch = useQuery({
    queryKey: ['admin', 'kill-switch'],
    queryFn: () => api.adminKillSwitch(adminToken),
    enabled,
  });

  const refresh = (): Promise<void> => queryClient.invalidateQueries();
  const onError = (error: Error): void => setMessage(error.message);

  const toggleKillSwitch = useMutation({
    mutationFn: (nextEnabled: boolean) => api.adminSetKillSwitch(adminToken, nextEnabled),
    onSuccess: async (response) => {
      setMessage(
        `Kill switch ${response.data.enabled ? 'enabled' : 'disabled'} (${response.data.pausedCycles} cycles paused)`,
      );
      await refresh();
    },
    onError,
  });
  const retryPayout = useMutation({
    mutationFn: (id: string) => api.adminRetryPayout(adminToken, id),
    onSuccess: async () => {
      setMessage('Payout queued for retry with its original reference');
      await refresh();
    },
    onError,
  });
  const resumeCycle = useMutation({
    mutationFn: (id: string) => api.adminResumeCycle(adminToken, id),
    onSuccess: async (response) => {
      setMessage(`Cycle ${response.data.status}`);
      await refresh();
    },
    onError,
  });
  const resolveReconciliation = useMutation({
    mutationFn: (id: string) => api.adminResolveReconciliation(adminToken, id),
    onSuccess: async () => {
      setMessage('Reconciliation item resolved');
      await refresh();
    },
    onError,
  });
  const initiatePayin = useMutation({
    mutationFn: () =>
      api.adminInitiateSalaryPayin(adminToken, {
        userId: payinUserId,
        amountKobo: Math.round(Number(payinAmount) * 100),
      }),
    onSuccess: async () => {
      setMessage('Salary pay-in queued for the worker');
      setPayinAmount('');
      await refresh();
    },
    onError,
  });

  const signOut = (): void => {
    adminTokenStorage.clear();
    router.push('/admin/login');
  };

  const eligibleUsers = (users.data?.data ?? []).filter((user) => user.kycStatus === 'verified');
  const killSwitchEnabled = killSwitch.data?.data.enabled ?? false;

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Admin console</h1>
          <p className="text-sm text-[#475467]">
            Users, salary pay-ins, cycles, payouts and reconciliation.
          </p>
        </div>
        <Button variant="secondary" onClick={signOut}>
          Sign out
        </Button>
      </div>

      {message ? <p className="text-sm text-[#475467]">{message}</p> : null}

      <Card className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-[18px] font-medium">Global kill switch</p>
          <p className="text-sm text-[#475467]">
            Pauses every non-terminal cycle immediately. Currently{' '}
            <span className={killSwitchEnabled ? 'font-medium text-red-600' : 'font-medium'}>
              {killSwitchEnabled ? 'enabled' : 'disabled'}
            </span>
            .
          </p>
        </div>
        <Button
          variant={killSwitchEnabled ? 'secondary' : 'primary'}
          onClick={() => toggleKillSwitch.mutate(!killSwitchEnabled)}
          disabled={toggleKillSwitch.isPending || !enabled}
        >
          {killSwitchEnabled ? 'Disable' : 'Enable kill switch'}
        </Button>
      </Card>

      <div className="grid gap-4 md:grid-cols-4">
        {[
          ['Users', users.data?.data.length ?? 0],
          ['Cycles', cycles.data?.data.length ?? 0],
          ['Payouts', payouts.data?.data.length ?? 0],
          ['Salary pay-ins', payins.data?.data.length ?? 0],
        ].map(([label, value]) => (
          <Card key={String(label)} className="space-y-1">
            <p className="text-sm text-[#555653]">{label}</p>
            <p className="text-[24px] font-medium">{value}</p>
          </Card>
        ))}
      </div>

      <Card className="space-y-3">
        <h2 className="text-[18px] font-medium">Initiate a salary pay-in</h2>
        <div className="flex flex-wrap items-end gap-3">
          <label className="text-sm">
            Verified user
            <select
              aria-label="Pay-in user"
              className="mt-1 block h-10 min-w-[260px] rounded-md border border-slate-300 bg-white px-3 text-sm"
              value={payinUserId}
              onChange={(event) => setPayinUserId(event.target.value)}
            >
              <option value="">Select a verified user</option>
              {eligibleUsers.map((user) => (
                <option key={user.id} value={user.id}>
                  {user.email}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            Amount (NGN)
            <Input
              aria-label="Pay-in amount"
              className="mt-1"
              inputMode="decimal"
              value={payinAmount}
              onChange={(event) => setPayinAmount(event.target.value)}
            />
          </label>
          <Button
            onClick={() => initiatePayin.mutate()}
            disabled={
              initiatePayin.isPending || !payinUserId || !payinAmount || Number(payinAmount) <= 0
            }
          >
            Queue pay-in
          </Button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-[#555653]">
              <tr>
                <th className="py-2 font-normal">Reference</th>
                <th className="py-2 font-normal">Amount</th>
                <th className="py-2 font-normal">Status</th>
                <th className="py-2 font-normal">Execution</th>
              </tr>
            </thead>
            <tbody>
              {(payins.data?.data ?? []).slice(0, 8).map((payin) => (
                <tr key={payin.id} className="border-t border-[#f0f0f0]">
                  <td className="py-2">{payin.reference}</td>
                  <td className="py-2">{formatKobo(payin.amountKobo)}</td>
                  <td className="py-2 capitalize">{payin.status}</td>
                  <td className="py-2 text-[#767676]">
                    {payin.executionId ? payin.executionId.slice(0, 8) : '–'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card className="space-y-3">
        <h2 className="text-[18px] font-medium">Cycles</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-[#555653]">
              <tr>
                <th className="py-2 font-normal">User</th>
                <th className="py-2 font-normal">Period</th>
                <th className="py-2 font-normal">Status</th>
                <th className="py-2 font-normal">Debit</th>
                <th className="py-2 font-normal">Action</th>
              </tr>
            </thead>
            <tbody>
              {(cycles.data?.data ?? []).slice(0, 10).map((cycle) => (
                <tr key={cycle.id} className="border-t border-[#f0f0f0]">
                  <td className="py-2">{cycle.userEmail}</td>
                  <td className="py-2">{cycle.period}</td>
                  <td className="py-2">{cycle.status}</td>
                  <td className="py-2">{formatKobo(cycle.totalDebitKobo)}</td>
                  <td className="py-2">
                    {cycle.status === 'paused_by_admin' ? (
                      <button
                        type="button"
                        className="text-[#33a7f5] hover:underline"
                        onClick={() => resumeCycle.mutate(cycle.id)}
                      >
                        Resume
                      </button>
                    ) : (
                      <span className="text-[#b3b3b3]">–</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        <Card className="space-y-3">
          <h2 className="text-[18px] font-medium">Payouts</h2>
          <div className="max-h-[320px] overflow-y-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-[#555653]">
                <tr>
                  <th className="py-2 font-normal">Reference</th>
                  <th className="py-2 font-normal">Status</th>
                  <th className="py-2 font-normal">Amount</th>
                  <th className="py-2 font-normal">Action</th>
                </tr>
              </thead>
              <tbody>
                {(payouts.data?.data ?? []).slice(0, 12).map((payout) => (
                  <tr key={payout.id} className="border-t border-[#f0f0f0]">
                    <td className="py-2">{payout.reference.slice(0, 14)}</td>
                    <td className="py-2">{payout.status}</td>
                    <td className="py-2">{formatKobo(payout.amountKobo)}</td>
                    <td className="py-2">
                      {['failed_retryable', 'pending'].includes(payout.status) ? (
                        <button
                          type="button"
                          className="text-[#33a7f5] hover:underline"
                          onClick={() => retryPayout.mutate(payout.id)}
                        >
                          Retry
                        </button>
                      ) : (
                        <span className="text-[#b3b3b3]">–</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <Card className="space-y-3">
          <h2 className="text-[18px] font-medium">Reconciliation</h2>
          {(reconciliation.data?.data ?? []).length === 0 ? (
            <p className="text-sm text-[#555653]">No mismatches recorded.</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {(reconciliation.data?.data ?? []).slice(0, 12).map((entry) => (
                <li
                  key={entry.id}
                  className="flex items-center justify-between gap-2 border-t border-[#f0f0f0] pt-2"
                >
                  <span>
                    <span className="font-medium">{entry.action}</span>
                    <span className="text-[#767676]">
                      {' '}
                      · {entry.entity} {entry.entityId?.slice(0, 8) ?? ''}
                    </span>
                  </span>
                  {entry.action === 'reconciliation.mismatch' ? (
                    <button
                      type="button"
                      className="text-[#33a7f5] hover:underline"
                      onClick={() => resolveReconciliation.mutate(entry.id)}
                    >
                      Resolve
                    </button>
                  ) : (
                    <span className="text-[#b3b3b3]">resolved</span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card className="space-y-3">
        <h2 className="text-[18px] font-medium">Users</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-[#555653]">
              <tr>
                <th className="py-2 font-normal">Email</th>
                <th className="py-2 font-normal">Status</th>
                <th className="py-2 font-normal">KYC</th>
                <th className="py-2 font-normal">Joined</th>
              </tr>
            </thead>
            <tbody>
              {(users.data?.data ?? []).slice(0, 12).map((user) => (
                <tr key={user.id} className="border-t border-[#f0f0f0]">
                  <td className="py-2">{user.email}</td>
                  <td className="py-2">{user.status}</td>
                  <td className="py-2">{user.kycStatus}</td>
                  <td className="py-2 text-[#767676]">
                    {new Date(user.createdAt).toLocaleDateString('en-NG')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
