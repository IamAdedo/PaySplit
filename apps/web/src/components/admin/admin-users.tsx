'use client';

import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';

import { api } from '@/lib/api';
import { paginate } from '@/lib/paginate';

import {
  AdminTitle,
  Empty,
  formatDate,
  KycText,
  LoadError,
  Panel,
  Pagination,
  Segment,
  StatCard,
  StatusPill,
  td,
  th,
} from './admin-ui';
import { useAdminToken } from './use-admin-token';

const PAGE_SIZE = 10;
type KycFilter = 'all' | 'verified' | 'unverified';

/**
 * Reference "Manage Users" board (apps/web/app/admin/(console)/users).
 *
 * Our admin API only exposes GET /admin/users (a flat list), so this screen keeps
 * the reference's search, KYC filter and stat cards, and drops the per-user detail
 * page: there is no GET /admin/users/:id, KYC decision or disable/enable endpoint.
 */
export function AdminUsers() {
  const token = useAdminToken();
  const [search, setSearch] = useState('');
  const [kyc, setKyc] = useState<KycFilter>('all');
  const [page, setPage] = useState(1);

  const users = useQuery({
    queryKey: ['admin', 'users'],
    queryFn: () => api.adminUsers(token),
    enabled: token !== '',
  });

  const rows = users.data?.data ?? [];
  const verified = rows.filter((user) => user.kycStatus === 'verified').length;
  const term = search.trim().toLowerCase();
  const filtered = rows.filter((user) => {
    const matchesKyc =
      kyc === 'all' ||
      (kyc === 'verified' ? user.kycStatus === 'verified' : user.kycStatus !== 'verified');
    const matchesSearch =
      term === '' || `${user.email} ${user.phone ?? ''}`.toLowerCase().includes(term);
    return matchesKyc && matchesSearch;
  });
  const paged = paginate(filtered, page, PAGE_SIZE);

  return (
    <div className="pb-6">
      <AdminTitle
        title="Users"
        crumbs={[{ label: 'Dashboard', href: '/admin' }, { label: 'Manage Users' }]}
      />
      <div className="grid gap-5 px-1 sm:grid-cols-3">
        <StatCard label="Total Users" value={rows.length} sub="Enrolled employees" />
        <StatCard label="Verified Users" value={verified} sub="KYC approved" />
        <StatCard
          label="Pending Verification"
          value={rows.length - verified}
          sub="Unverified or under review"
        />
      </div>
      <div className="mt-6">
        <Panel
          title="All Employee"
          search={search}
          onSearch={(value) => {
            setSearch(value);
            setPage(1);
          }}
          right={
            <Segment
              label="KYC verification"
              value={kyc}
              options={[
                ['all', 'All'],
                ['verified', 'Verified'],
                ['unverified', 'Unverified'],
              ]}
              onChange={(value) => {
                setKyc(value);
                setPage(1);
              }}
            />
          }
          footer={
            <Pagination
              page={paged.page}
              totalPages={paged.totalPages}
              total={paged.total}
              noun="users"
              onPage={setPage}
            />
          }
        >
          {users.isError ? (
            <div className="p-3">
              <LoadError message={users.error.message} retry={() => users.refetch()} />
            </div>
          ) : (
            <table className="w-full">
              <thead>
                <tr>
                  <th className={th}>Employee</th>
                  <th className={th}>Phone</th>
                  <th className={th}>KYC Verification</th>
                  <th className={th}>Status</th>
                  <th className={th}>Date Joined</th>
                </tr>
              </thead>
              <tbody>
                {users.isPending ? (
                  <tr>
                    <td colSpan={5} className={td}>
                      Loading users…
                    </td>
                  </tr>
                ) : paged.items.length ? (
                  paged.items.map((user) => (
                    <tr key={user.id}>
                      <td className={td}>
                        <span className="block max-w-[240px] truncate">{user.email}</span>
                        <span className="block text-xs text-ink-muted">{user.id}</span>
                      </td>
                      <td className={td}>{user.phone || '—'}</td>
                      <td className={td}>
                        <KycText status={user.kycStatus} />
                      </td>
                      <td className={td}>
                        <StatusPill status={user.status} />
                      </td>
                      <td className={td}>{formatDate(user.createdAt, true)}</td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={5} className={td}>
                      <Empty title="No users match" body="Try another search term or KYC filter." />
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
