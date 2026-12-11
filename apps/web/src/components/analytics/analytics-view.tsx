'use client';

import { useQuery } from '@tanstack/react-query';
import { formatKobo } from '@paysplit/shared';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';

import { Card } from '@/components/ui/card';
import { api, tokenStorage } from '@/lib/api';
import type { AuthTokens, TransactionSummary, WalletSummary } from '@/lib/api';

type MonthBucket = { label: string; allocated: number; salary: number };

function MonthlyBars({ months }: { months: MonthBucket[] }) {
  const max = Math.max(1, ...months.flatMap((month) => [month.allocated, month.salary]));
  return (
    <div className="flex h-[220px] items-end gap-4">
      {months.length === 0 ? (
        <p className="self-center text-sm text-[#555653]">No data yet.</p>
      ) : (
        months.map((month) => (
          <div key={month.label} className="flex flex-1 flex-col items-center gap-2">
            <div className="flex h-[180px] w-full items-end justify-center gap-1">
              <div
                className="w-1/3 rounded-t-[4px] bg-[#33a7f5]"
                style={{ height: `${Math.max((month.salary / max) * 100, 1)}%` }}
                title={`Salary: ${formatKobo(month.salary)}`}
              />
              <div
                className="w-1/3 rounded-t-[4px] bg-[#171918]"
                style={{ height: `${Math.max((month.allocated / max) * 100, 1)}%` }}
                title={`Allocated: ${formatKobo(month.allocated)}`}
              />
            </div>
            <span className="text-[11px] text-[#555653]">{month.label}</span>
          </div>
        ))
      )}
    </div>
  );
}

export function AnalyticsView() {
  const router = useRouter();
  const [tokens, setTokens] = useState<AuthTokens | null>(null);

  useEffect(() => {
    const stored = tokenStorage.get();
    if (!stored) {
      router.replace('/login');
      return;
    }
    setTokens(stored);
  }, [router]);

  const accessToken = tokens?.accessToken ?? '';
  const transactions = useQuery({
    queryKey: ['transactions', 'analytics'],
    queryFn: () => api.transactions(accessToken, { limit: 100 }),
    enabled: accessToken !== '',
  });
  const wallets = useQuery({
    queryKey: ['wallets'],
    queryFn: () => api.wallets(accessToken),
    enabled: accessToken !== '',
  });

  const items: TransactionSummary[] = transactions.data?.data.items ?? [];
  const walletList: WalletSummary[] = wallets.data?.data ?? [];

  const totals = useMemo(() => {
    let salary = 0;
    let walletAllocations = 0;
    let beneficiaryTransfers = 0;
    for (const transaction of items) {
      if (transaction.status !== 'success') continue;
      if (transaction.type === 'salary_received') salary += transaction.amountKobo;
      if (transaction.type === 'wallet_allocation') walletAllocations += transaction.amountKobo;
      if (transaction.type === 'beneficiary_transfer')
        beneficiaryTransfers += transaction.amountKobo;
    }
    const allocated = walletAllocations + beneficiaryTransfers;
    return {
      salary,
      allocated,
      remaining: Math.max(salary - allocated, 0),
      walletAllocations,
      beneficiaryTransfers,
    };
  }, [items]);

  const months = useMemo<MonthBucket[]>(() => {
    const buckets = new Map<string, MonthBucket>();
    for (const transaction of items) {
      if (transaction.status !== 'success') continue;
      const key = transaction.createdAt.slice(0, 7);
      const bucket = buckets.get(key) ?? {
        label: new Date(`${key}-01T00:00:00Z`).toLocaleDateString('en-NG', {
          month: 'short',
          timeZone: 'UTC',
        }),
        allocated: 0,
        salary: 0,
      };
      if (transaction.type === 'salary_received') bucket.salary += transaction.amountKobo;
      if (transaction.type === 'wallet_allocation' || transaction.type === 'beneficiary_transfer') {
        bucket.allocated += transaction.amountKobo;
      }
      buckets.set(key, bucket);
    }
    return [...buckets.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-8)
      .map(([, value]) => value);
  }, [items]);

  const allocationTotal = Math.max(totals.walletAllocations + totals.beneficiaryTransfers, 1);

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <div>
        <h1 className="text-2xl font-semibold">Analytics</h1>
        <p className="text-sm text-[#475467]">How your salary has been partitioned.</p>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        {[
          ['Salary received', totals.salary],
          ['Allocated', totals.allocated],
          ['Unallocated', totals.remaining],
        ].map(([label, amount]) => (
          <Card key={String(label)} className="space-y-1">
            <p className="text-sm text-[#555653]">{label}</p>
            <p className="text-[24px] font-medium">{formatKobo(Number(amount))}</p>
          </Card>
        ))}
      </div>

      <Card className="space-y-2">
        <div className="flex items-center justify-between">
          <h2 className="text-[18px] font-medium">Monthly salary vs allocation</h2>
          <div className="flex gap-4 text-[12px] text-[#555653]">
            <span className="flex items-center gap-1">
              <span className="size-[7px] rounded-full bg-[#33a7f5]" /> Salary
            </span>
            <span className="flex items-center gap-1">
              <span className="size-[7px] rounded-full bg-[#171918]" /> Allocated
            </span>
          </div>
        </div>
        <MonthlyBars months={months} />
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        <Card className="space-y-3">
          <h2 className="text-[18px] font-medium">Allocation by type</h2>
          {[
            ['Wallets', totals.walletAllocations, '#33a7f5'],
            ['Beneficiaries', totals.beneficiaryTransfers, '#171918'],
          ].map(([label, amount, color]) => (
            <div key={String(label)} className="space-y-1">
              <div className="flex justify-between text-sm">
                <span>{label}</span>
                <span className="font-medium">{formatKobo(Number(amount))}</span>
              </div>
              <div className="h-2 rounded-full bg-[#ececec]">
                <div
                  className="h-2 rounded-full"
                  style={{
                    width: `${(Number(amount) / allocationTotal) * 100}%`,
                    backgroundColor: String(color),
                  }}
                />
              </div>
            </div>
          ))}
        </Card>

        <Card className="space-y-3">
          <h2 className="text-[18px] font-medium">Wallet distribution</h2>
          {walletList.length === 0 ? (
            <p className="text-sm text-[#555653]">No wallets yet.</p>
          ) : (
            walletList.map((wallet) => (
              <div key={wallet.id} className="flex items-center justify-between text-sm">
                <span className="capitalize">{wallet.name}</span>
                <span className="font-medium">{formatKobo(wallet.balanceKobo)}</span>
              </div>
            ))
          )}
        </Card>
      </div>
    </div>
  );
}
