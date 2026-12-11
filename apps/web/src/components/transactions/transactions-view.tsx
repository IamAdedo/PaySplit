'use client';

import { useMutation, useQuery } from '@tanstack/react-query';
import { formatKobo } from '@paysplit/shared';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { api, tokenStorage } from '@/lib/api';
import type { AuthTokens, TransactionSummary } from '@/lib/api';

const TYPE_LABELS: Record<string, string> = {
  salary_received: 'Salary received',
  wallet_allocation: 'Wallet allocation',
  beneficiary_transfer: 'Beneficiary transfer',
  wallet_to_salary: 'Wallet → salary',
};

const STATUS_STYLES: Record<string, string> = {
  success: 'bg-[#e8f7ea] text-[#0f9523]',
  pending: 'bg-[#fff4e5] text-[#b25e00]',
  failed: 'bg-[#fdecec] text-[#c4291c]',
  retrying: 'bg-[#eaf6ff] text-[#1462a8]',
};

function downloadText(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

export function TransactionsView() {
  const router = useRouter();
  const [tokens, setTokens] = useState<AuthTokens | null>(null);
  const [type, setType] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [pages, setPages] = useState<TransactionSummary[][]>([]);
  const [receipt, setReceipt] = useState<string | null>(null);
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
  const filters = {
    ...(type ? { type } : {}),
    ...(from ? { from } : {}),
    ...(to ? { to } : {}),
  };

  const firstPage = useQuery({
    queryKey: ['transactions', 'list', filters],
    queryFn: () => api.transactions(accessToken, { ...filters, limit: 20 }),
    enabled: accessToken !== '',
  });
  useEffect(() => {
    setPages(firstPage.data ? [firstPage.data.data.items] : []);
  }, [firstPage.data]);

  const items = pages.flat();
  const nextCursor = pages.length > 0 ? (firstPage.data?.data.nextCursor ?? null) : null;

  const loadMore = useMutation({
    mutationFn: () =>
      api.transactions(accessToken, {
        ...filters,
        limit: 20,
        cursor: nextCursor ?? undefined,
      }),
    onSuccess: (response) => setPages((current) => [...current, response.data.items]),
    onError: (error) => setMessage(error.message),
  });

  const exportCsv = useMutation({
    mutationFn: () => api.exportTransactionsCsv(accessToken, filters),
    onSuccess: (csv) => downloadText('paysplit-transactions.csv', csv, 'text/csv'),
    onError: (error) => setMessage(error.message),
  });

  const loadReceipt = useMutation({
    mutationFn: (id: string) => api.transactionReceipt(accessToken, id),
    onSuccess: (text) => setReceipt(text),
    onError: (error) => setMessage(error.message),
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Transactions</h1>
          <p className="text-sm text-[#475467]">
            Every salary, allocation and transfer in one place.
          </p>
        </div>
        <Button
          variant="secondary"
          onClick={() => exportCsv.mutate()}
          disabled={exportCsv.isPending}
        >
          Export CSV
        </Button>
      </div>

      <div className="flex flex-wrap items-end gap-3 rounded-[12px] border border-[#e4e4e4] bg-white p-4">
        <label className="text-sm">
          Type
          <select
            aria-label="Transaction type"
            className="mt-1 block h-10 rounded-md border border-slate-300 bg-white px-3 text-sm"
            value={type}
            onChange={(event) => setType(event.target.value)}
          >
            <option value="">All</option>
            {Object.entries(TYPE_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          From
          <Input
            aria-label="From date"
            type="date"
            className="mt-1"
            value={from}
            onChange={(event) => setFrom(event.target.value)}
          />
        </label>
        <label className="text-sm">
          To
          <Input
            aria-label="To date"
            type="date"
            className="mt-1"
            value={to}
            onChange={(event) => setTo(event.target.value)}
          />
        </label>
      </div>

      {message ? <p className="text-sm text-red-600">{message}</p> : null}

      {firstPage.isLoading ? <p className="text-sm text-[#475467]">Loading transactions…</p> : null}
      {firstPage.isError ? (
        <p className="text-sm text-red-600">{(firstPage.error as Error).message}</p>
      ) : null}

      {!firstPage.isLoading && items.length === 0 ? (
        <div className="rounded-[20px] border border-[#e4e4e4] bg-white p-10 text-center">
          <p className="text-[16px] text-[#171918]">No transactions yet</p>
          <p className="text-[14px] text-[#555653]">
            Salary receipts, allocations and transfers will appear here.
          </p>
        </div>
      ) : null}

      {items.length > 0 ? (
        <div className="overflow-hidden rounded-[20px] border border-[#e4e4e4] bg-white">
          <table className="w-full text-left text-[14px]">
            <thead className="bg-[#f9f9f9] text-[#555653]">
              <tr>
                <th className="px-4 py-3 font-normal">Transaction</th>
                <th className="px-4 py-3 font-normal">Type</th>
                <th className="px-4 py-3 font-normal">Date</th>
                <th className="px-4 py-3 font-normal">Status</th>
                <th className="px-4 py-3 text-right font-normal">Amount</th>
                <th className="px-4 py-3 text-right font-normal">Receipt</th>
              </tr>
            </thead>
            <tbody>
              {items.map((transaction) => (
                <tr key={transaction.id} className="border-t border-[#f0f0f0]">
                  <td className="px-4 py-3">
                    <p className="font-medium">{transaction.description}</p>
                    <p className="text-[12px] text-[#767676]">
                      {transaction.reference ?? transaction.id.slice(0, 8)}
                    </p>
                  </td>
                  <td className="px-4 py-3">{TYPE_LABELS[transaction.type] ?? transaction.type}</td>
                  <td className="px-4 py-3 text-[#555653]">
                    {new Date(transaction.createdAt).toLocaleDateString('en-NG')}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[12px] capitalize ${
                        STATUS_STYLES[transaction.status] ?? 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {transaction.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right font-medium">
                    {formatKobo(transaction.amountKobo)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      className="text-[#33a7f5] hover:underline"
                      onClick={() => loadReceipt.mutate(transaction.id)}
                    >
                      View
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {nextCursor ? (
            <div className="border-t border-[#f0f0f0] p-3 text-center">
              <button
                type="button"
                className="text-sm text-[#33a7f5] hover:underline"
                onClick={() => loadMore.mutate()}
                disabled={loadMore.isPending}
              >
                {loadMore.isPending ? 'Loading…' : 'Load more'}
              </button>
            </div>
          ) : null}
        </div>
      ) : null}

      {receipt ? (
        <div className="rounded-[20px] border border-[#e4e4e4] bg-white p-4">
          <div className="mb-2 flex items-center justify-between">
            <p className="font-medium">Receipt</p>
            <button
              type="button"
              className="text-sm text-[#555653] hover:underline"
              onClick={() => setReceipt(null)}
            >
              Close
            </button>
          </div>
          <pre className="overflow-x-auto whitespace-pre-wrap rounded-[12px] bg-[#f9f9f9] p-4 text-[13px] text-[#333]">
            {receipt}
          </pre>
          <button
            type="button"
            className="mt-2 text-sm text-[#33a7f5] hover:underline"
            onClick={() => downloadText('paysplit-receipt.txt', receipt, 'text/plain')}
          >
            Download receipt
          </button>
        </div>
      ) : null}
    </div>
  );
}
