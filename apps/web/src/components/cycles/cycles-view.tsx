'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { formatKobo } from '@paysplit/shared';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { api, tokenStorage } from '@/lib/api';
import type { AuthTokens } from '@/lib/api';

function downloadCsv(csv: string): void {
  const blob = new Blob([csv], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = 'paysplit-ledger.csv';
  anchor.click();
  URL.revokeObjectURL(url);
}

export function CyclesView() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [tokens, setTokens] = useState<AuthTokens | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    const stored = tokenStorage.get();
    if (!stored) {
      router.replace('/login');
      return;
    }
    setTokens(stored);
  }, [router]);

  const accessToken = tokens?.accessToken ?? '';
  const cycles = useQuery({
    queryKey: ['cycles'],
    queryFn: () => api.cycles(accessToken),
    enabled: accessToken !== '',
  });
  const refresh = (): Promise<void> =>
    queryClient.invalidateQueries({ queryKey: ['cycles'] }).then(() => undefined);

  const onError = (error: Error): void => setMessage(error.message);

  const runNow = useMutation({
    mutationFn: () => api.runNow(accessToken),
    onSuccess: async (response) => {
      setMessage(response.data.created ? 'Cycle created' : 'Cycle already exists for this period');
      await refresh();
    },
    onError,
  });
  const skipCycle = useMutation({
    mutationFn: () => api.skipCycle(accessToken),
    onSuccess: async (response) => {
      setMessage(`Cycle ${response.data.status}`);
      await refresh();
    },
    onError,
  });
  const cancelCycle = useMutation({
    mutationFn: (id: string) => api.cancelCycle(accessToken, id),
    onSuccess: async (response) => {
      setMessage(`Cycle ${response.data.status}`);
      await refresh();
    },
    onError,
  });
  const exportCsv = useMutation({
    mutationFn: () => api.exportCsv(accessToken),
    onSuccess: (csv) => downloadCsv(csv),
    onError,
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={() => runNow.mutate()} disabled={runNow.isPending}>
          Run now
        </Button>
        <Button
          variant="secondary"
          onClick={() => skipCycle.mutate()}
          disabled={skipCycle.isPending}
        >
          Skip cycle
        </Button>
        <Button
          variant="secondary"
          onClick={() => exportCsv.mutate()}
          disabled={exportCsv.isPending}
        >
          Export CSV
        </Button>
      </div>
      {message ? <p className="text-sm text-slate-700">{message}</p> : null}

      <Card>
        {cycles.data?.data.length === 0 ? (
          <p className="text-sm text-slate-600">No cycles yet.</p>
        ) : null}
        <ul className="divide-y divide-slate-100">
          {(cycles.data?.data ?? []).map((cycle) => (
            <li key={cycle.id} className="flex flex-wrap items-center gap-3 py-3 text-sm">
              <Link href={`/cycles/${cycle.id}`} className="font-medium hover:underline">
                {cycle.period}
              </Link>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs">{cycle.status}</span>
              <span className="text-slate-600">
                debit {formatKobo(cycle.totalDebitKobo)} · income {formatKobo(cycle.incomeKobo)}
              </span>
              {cycle.status === 'cancel_window' ? (
                <Button
                  variant="ghost"
                  className="ml-auto"
                  onClick={() => cancelCycle.mutate(cycle.id)}
                  disabled={cancelCycle.isPending}
                >
                  Cancel
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
