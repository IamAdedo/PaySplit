'use client';

import { useQuery } from '@tanstack/react-query';
import { CYCLE_TERMINAL_STATES } from '@paysplit/shared';
import Link from 'next/link';
import { useState } from 'react';

import { api } from '@/lib/api';
import { formatKobo } from '@/lib/money';

import {
  Empty,
  formatDate,
  KycText,
  LoadError,
  Panel,
  StatCard,
  StatusPill,
  td,
  th,
} from './admin-ui';
import { useAdminToken } from './use-admin-token';

const TERMINAL_CYCLES = new Set<string>(CYCLE_TERMINAL_STATES);
const RETRYABLE_PAYOUTS = new Set(['failed_retryable', 'pending']);
const TZ = 'Africa/Lagos';

/**
 * Reference admin Overview board (apps/web/app/admin/(console)/page), adapted to
 * the flat lists our admin API returns: counters, an attention banner, recent
 * users and recent salary pay-ins.
 */
export function AdminOverview() {
  const token = useAdminToken();
  const enabled = token !== '';
  const [userSearch, setUserSearch] = useState('');
  const [payinSearch, setPayinSearch] = useState('');

  const users = useQuery({
    queryKey: ['admin', 'users'],
    queryFn: () => api.adminUsers(token),
    enabled,
  });
  const cycles = useQuery({
    queryKey: ['admin', 'cycles'],
    queryFn: () => api.adminCycles(token),
    enabled,
  });
  const payouts = useQuery({
    queryKey: ['admin', 'payouts'],
    queryFn: () => api.adminPayouts(token),
    enabled,
  });
  const payins = useQuery({
    queryKey: ['admin', 'payins'],
    queryFn: () => api.adminSalaryPayins(token),
    enabled,
  });

  const userRows = users.data?.data ?? [];
  const cycleRows = cycles.data?.data ?? [];
  const payoutRows = payouts.data?.data ?? [];
  const payinRows = payins.data?.data ?? [];

  const verified = userRows.filter((user) => user.kycStatus === 'verified').length;
  const verificationRate = userRows.length ? Math.round((verified / userRows.length) * 100) : 0;
  const activeCycles = cycleRows.filter((cycle) => !TERMINAL_CYCLES.has(cycle.status)).length;
  const pausedCycles = cycleRows.filter((cycle) => cycle.status === 'paused_by_admin').length;
  const retryablePayouts = payoutRows.filter((payout) =>
    RETRYABLE_PAYOUTS.has(payout.status),
  ).length;

  const today = new Intl.DateTimeFormat('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: TZ,
  }).format(new Date());

  const userTerm = userSearch.trim().toLowerCase();
  const recentUsers = userRows
    .filter((user) => userTerm === '' || user.email.toLowerCase().includes(userTerm))
    .slice(0, 7);
  const payinTerm = payinSearch.trim().toLowerCase();
  const recentPayins = payinRows
    .filter((payin) => payinTerm === '' || payin.reference.toLowerCase().includes(payinTerm))
    .slice(0, 7);

  const loadError = users.error ?? cycles.error ?? payouts.error ?? payins.error;

  return (
    <div className="pb-6">
      <div className="px-1 py-5">
        <h1 className="text-2xl font-medium text-ink md:text-3xl">Admin overview</h1>
        <p className="mt-1 text-sm text-ink-secondary">{today}</p>
      </div>

      {loadError ? (
        <div className="mb-4 px-1">
          <LoadError
            message={loadError.message}
            retry={() => {
              void users.refetch();
              void cycles.refetch();
              void payouts.refetch();
              void payins.refetch();
            }}
          />
        </div>
      ) : (
        <div className="grid gap-4 px-1 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            label="Total Users"
            value={userRows.length}
            sub="Enrolled employees"
            href="/admin/users"
          />
          <StatCard
            label="Verified Users"
            value={verified}
            sub={`${verificationRate}% verification rate`}
            href="/admin/users"
          />
          <StatCard
            label="Active Cycles"
            value={activeCycles}
            sub="Not yet terminal"
            href="/admin/cycles"
          />
          <StatCard
            label="Payouts to Retry"
            value={retryablePayouts}
            sub="Failed or pending"
            href="/admin/payouts"
          />
        </div>
      )}

      {(pausedCycles > 0 || retryablePayouts > 0) && (
        <p
          role="status"
          className="mx-1 mt-4 rounded-xl border border-danger-border bg-danger-soft px-3.5 py-2.5 text-sm text-danger-strong"
        >
          {pausedCycles > 0 && (
            <Link href="/admin/cycles" className="underline">
              {pausedCycles} cycle{pausedCycles === 1 ? '' : 's'} needs attention.
            </Link>
          )}{' '}
          {retryablePayouts > 0 && (
            <Link href="/admin/payouts" className="underline">
              {retryablePayouts} payout{retryablePayouts === 1 ? '' : 's'} waiting for retry.
            </Link>
          )}
        </p>
      )}

      <div className="mt-6 grid gap-4 rounded-3xl border border-border-subtle bg-surface p-2 md:p-4 xl:grid-cols-2">
        <Panel
          title="Recent Users"
          search={userSearch}
          onSearch={setUserSearch}
          footer={
            <>
              <span>
                Showing {recentUsers.length} of {userRows.length} users
              </span>
              <Link href="/admin/users" className="text-brand">
                View full list
              </Link>
            </>
          }
        >
          <table className="w-full">
            <thead>
              <tr>
                <th className={th}>Employee</th>
                <th className={th}>Joined</th>
                <th className={th}>Verification</th>
                <th className={th}>Status</th>
              </tr>
            </thead>
            <tbody>
              {users.isPending ? (
                <tr>
                  <td colSpan={4} className={td}>
                    Loading users…
                  </td>
                </tr>
              ) : recentUsers.length ? (
                recentUsers.map((user) => (
                  <tr key={user.id}>
                    <td className={td}>
                      <span className="block max-w-[220px] truncate">{user.email}</span>
                    </td>
                    <td className={td}>{formatDate(user.createdAt)}</td>
                    <td className={td}>
                      <KycText status={user.kycStatus} />
                    </td>
                    <td className={td}>
                      <StatusPill status={user.status} />
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={4} className={td}>
                    <Empty title="No users match." />
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </Panel>

        <Panel
          title="Recent Salary payment"
          search={payinSearch}
          onSearch={setPayinSearch}
          footer={
            <>
              <span>
                Showing {recentPayins.length} of {payinRows.length} pay-ins
              </span>
              <Link href="/admin/payins" className="text-brand">
                View full ledger
              </Link>
            </>
          }
        >
          <table className="w-full">
            <thead>
              <tr>
                <th className={th}>Reference</th>
                <th className={th}>Received</th>
                <th className={th}>Status</th>
                <th className={th}>Amount</th>
              </tr>
            </thead>
            <tbody>
              {payins.isPending ? (
                <tr>
                  <td colSpan={4} className={td}>
                    Loading pay-ins…
                  </td>
                </tr>
              ) : recentPayins.length ? (
                recentPayins.map((payin) => (
                  <tr key={payin.id}>
                    <td className={td}>{payin.reference}</td>
                    <td className={td}>{formatDate(payin.createdAt)}</td>
                    <td className={td}>
                      <StatusPill status={payin.status} />
                    </td>
                    <td className={`${td} tabular-nums`}>{formatKobo(payin.amountKobo)}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={4} className={td}>
                    <Empty title="No salary pay-ins yet." />
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </Panel>
      </div>
    </div>
  );
}
