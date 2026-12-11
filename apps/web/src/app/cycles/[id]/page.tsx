'use client';

import { useQuery } from '@tanstack/react-query';
import { formatKobo } from '@paysplit/shared';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

import { AppShell } from '@/components/app-shell';
import { Card } from '@/components/ui/card';
import { api, tokenStorage } from '@/lib/api';
import type { AuthTokens } from '@/lib/api';

export default function CycleDetailPage() {
  const router = useRouter();
  const params = useParams<{ id: string }>();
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
  const cycle = useQuery({
    queryKey: ['cycle', params.id],
    queryFn: () => api.cycle(accessToken, params.id),
    enabled: accessToken !== '',
  });

  const detail = cycle.data?.data;

  return (
    <AppShell active="transactions">
      <div className="mx-auto max-w-3xl space-y-4">
        <h1 className="text-2xl font-semibold">Cycle receipt</h1>
        {cycle.isError ? (
          <p className="text-sm text-red-600">{(cycle.error as Error).message}</p>
        ) : null}

        {detail ? (
          <>
            <Card className="space-y-1 text-sm">
              <p className="text-lg font-medium">{detail.period}</p>
              <p>
                Status: <span className="font-medium">{detail.status}</span>
              </p>
              <p>Income: {formatKobo(detail.incomeKobo)}</p>
              <p>Total debit: {formatKobo(detail.totalDebitKobo)}</p>
              {detail.completedAt ? (
                <p className="text-slate-600">
                  Completed: {new Date(detail.completedAt).toLocaleString()}
                </p>
              ) : null}
            </Card>

            <Card className="space-y-2 text-sm">
              <h2 className="font-medium">Split lines</h2>
              {detail.lines.map((line) => (
                <div
                  key={line.id}
                  className="flex flex-wrap justify-between gap-2 border-b border-slate-100 pb-1"
                >
                  <span>
                    {line.destinationId.slice(0, 8)}…{' '}
                    <span className="text-slate-500">({line.status})</span>
                  </span>
                  <span>
                    desired {formatKobo(line.desiredKobo)} · paid {formatKobo(line.payoutKobo)} ·
                    fee {formatKobo(line.feeKobo)}
                  </span>
                </div>
              ))}
            </Card>

            <Card className="space-y-2 text-sm">
              <h2 className="font-medium">Debit</h2>
              {detail.debits.length === 0 ? <p className="text-slate-600">No debit yet.</p> : null}
              {detail.debits.map((debit) => (
                <p key={debit.id}>
                  {debit.reference} · {formatKobo(debit.amountKobo)} · {debit.status}
                </p>
              ))}
            </Card>

            <Card className="space-y-2 text-sm">
              <h2 className="font-medium">Payouts</h2>
              {detail.payouts.length === 0 ? (
                <p className="text-slate-600">No payouts yet.</p>
              ) : null}
              {detail.payouts.map((payout) => (
                <p key={payout.id}>
                  {payout.reference} · {formatKobo(payout.amountKobo)} · {payout.status}
                </p>
              ))}
            </Card>
          </>
        ) : null}
      </div>
    </AppShell>
  );
}
