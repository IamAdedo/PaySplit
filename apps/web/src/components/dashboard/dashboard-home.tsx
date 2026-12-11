'use client';

import { useQuery } from '@tanstack/react-query';
import { formatKobo } from '@paysplit/shared';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';

import { Button } from '@/components/ui/button';
import { api, tokenStorage } from '@/lib/api';
import type { AuthTokens, TransactionSummary, WalletSummary } from '@/lib/api';

const BLUE = '#33a7f5';
const INK = '#171918';
const MUTED = '#555653';

function greetingFor(date: Date): string {
  const hour = date.getHours();
  if (hour < 12) return 'Good Morning';
  if (hour < 17) return 'Good Afternoon';
  return 'Good Evening';
}

function formatDay(date: Date): string {
  return date.toLocaleDateString('en-NG', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
}

type SeriesPoint = { label: string; wallets: number; beneficiaries: number };

function CashFlowChart({ points }: { points: SeriesPoint[] }) {
  const width = 820;
  const height = 260;
  const padding = 24;
  const max = Math.max(1, ...points.flatMap((point) => [point.wallets, point.beneficiaries]));
  const x = (index: number): number =>
    padding + (index * (width - padding * 2)) / Math.max(1, points.length - 1);
  const y = (value: number): number => height - padding - (value / max) * (height - padding * 2);
  const line = (key: 'wallets' | 'beneficiaries'): string =>
    points
      .map((point, index) => `${index === 0 ? 'M' : 'L'}${x(index)},${y(point[key])}`)
      .join(' ');

  return (
    <div className="w-full">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full"
        role="img"
        aria-label="Monthly cash flow for wallet allocations and beneficiary transfers"
      >
        {[0.25, 0.5, 0.75].map((ratio) => (
          <line
            key={ratio}
            x1={padding}
            x2={width - padding}
            y1={height * ratio}
            y2={height * ratio}
            stroke="#e4e4e4"
            strokeDasharray="4 6"
          />
        ))}
        <line
          x1={padding}
          x2={width - padding}
          y1={height - padding}
          y2={height - padding}
          stroke="#cfd3ce"
        />
        {points.length > 1 ? (
          <>
            <path
              d={line('wallets')}
              fill="none"
              stroke={BLUE}
              strokeWidth="2.5"
              strokeLinejoin="round"
            />
            <path
              d={line('beneficiaries')}
              fill="none"
              stroke={INK}
              strokeWidth="2.5"
              strokeLinejoin="round"
            />
          </>
        ) : null}
        {points.map((point, index) => (
          <text
            key={point.label}
            x={x(index)}
            y={height - 6}
            textAnchor="middle"
            fontSize="10"
            fill={MUTED}
          >
            {point.label}
          </text>
        ))}
        {points.length <= 1 ? (
          <text x={width / 2} y={height / 2} textAnchor="middle" fontSize="12" fill={MUTED}>
            No cash flow yet
          </text>
        ) : null}
      </svg>
    </div>
  );
}

export function DashboardHome() {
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
  const me = useQuery({
    queryKey: ['me'],
    queryFn: () => api.me(accessToken),
    enabled: accessToken !== '',
  });
  const wallets = useQuery({
    queryKey: ['wallets'],
    queryFn: () => api.wallets(accessToken),
    enabled: accessToken !== '',
  });
  const transactions = useQuery({
    queryKey: ['transactions', 'dashboard'],
    queryFn: () => api.transactions(accessToken, { limit: 100 }),
    enabled: accessToken !== '',
  });

  const today = useMemo(() => new Date(), []);
  const walletList: WalletSummary[] = wallets.data?.data ?? [];
  const transactionList: TransactionSummary[] = transactions.data?.data.items ?? [];

  const walletTotal = walletList.reduce((total, wallet) => total + wallet.balanceKobo, 0);
  const allocatedThisMonth = transactionList
    .filter((transaction) => transaction.status === 'success')
    .reduce((total, transaction) => total + transaction.amountKobo, 0);

  const series = useMemo<SeriesPoint[]>(() => {
    const byMonth = new Map<string, { wallets: number; beneficiaries: number }>();
    for (const transaction of transactionList) {
      if (transaction.status !== 'success') continue;
      const key = transaction.createdAt.slice(0, 7);
      const bucket = byMonth.get(key) ?? { wallets: 0, beneficiaries: 0 };
      if (transaction.type === 'beneficiary_transfer') {
        bucket.beneficiaries += transaction.amountKobo;
      } else if (transaction.type === 'wallet_allocation') {
        bucket.wallets += transaction.amountKobo;
      }
      byMonth.set(key, bucket);
    }
    return [...byMonth.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-8)
      .map(([key, value]) => ({
        label: new Date(`${key}-01T00:00:00Z`).toLocaleDateString('en-NG', {
          month: 'short',
          year: '2-digit',
          timeZone: 'UTC',
        }),
        ...value,
      }));
  }, [transactionList]);

  const signOut = (): void => {
    tokenStorage.clear();
    router.push('/login');
  };

  const kycVerified = me.data?.data.kycStatus === 'verified';
  const name = me.data?.data.email?.split('@')[0] ?? '';

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-3">
          <h1 className="text-[38px] leading-tight text-[#171918]">
            {greetingFor(today)}
            {name ? `, ${name}` : ''}!
          </h1>
          <p className="text-[16px] text-[#555653]">
            <span className="font-medium text-[#171918]">
              {today.toLocaleDateString('en-NG', { weekday: 'long' })},
            </span>{' '}
            {formatDay(today)}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Button variant="secondary" onClick={signOut}>
            Sign out
          </Button>
          <Link href="/wallet">
            <Button>Create Wallet</Button>
          </Link>
        </div>
      </div>

      {!kycVerified ? (
        <Link
          href="/onboarding"
          className="flex items-center justify-between gap-4 rounded-[20px] border border-[#b8e0ff] bg-[#eaf6ff] px-6 py-4 hover:border-[#33a7f5]"
        >
          <div>
            <p className="text-[16px] font-medium text-[#171918]">Complete Onboarding</p>
            <p className="text-[14px] text-[#475467]">
              Verify your account to unlock splitting and get a dedicated account number
            </p>
          </div>
          <span className="text-[#33a7f5]" aria-hidden="true">
            →
          </span>
        </Link>
      ) : null}

      <div className="rounded-[32px] border border-[#e4e4e4] bg-white px-4 pb-5 pt-4">
        <div className="grid gap-4 xl:grid-cols-[1.6fr_1fr]">
          <section className="rounded-[20px] border border-[#e4e4e4] bg-white p-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-2">
                <p className="text-[16px] text-[#171918]">
                  Salary Allocation &amp; Split Cash Flow
                </p>
                <div className="flex items-baseline gap-2">
                  <p className="text-[32px] font-medium text-[#171918]">
                    {formatKobo(allocatedThisMonth)}
                  </p>
                  <p className="text-[12px] text-[#555653]">allocated this month</p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-4">
                <Link href="/analytics" className="text-[14px] text-[#33a7f5] hover:underline">
                  View analytics
                </Link>
                <div className="flex gap-4 text-[14px]">
                  <span className="flex items-center gap-2">
                    <span className="size-[7px] rounded-full bg-[#33a7f5]" /> Wallets
                  </span>
                  <span className="flex items-center gap-2">
                    <span className="size-[7px] rounded-full bg-[#171918]" /> Beneficiaries
                  </span>
                </div>
                <span className="rounded-[12px] border border-[#e4e4e4] bg-[#faf9f6] px-4 py-2 text-[14px] text-[#171918]">
                  {today.toLocaleDateString('en-NG', { month: 'short' })} 01 -{' '}
                  {today.toLocaleDateString('en-NG', { month: 'short', day: '2-digit' })}
                </span>
              </div>
            </div>
            <div className="mt-4">
              <CashFlowChart points={series} />
            </div>
          </section>

          <section className="flex flex-col gap-4 rounded-[24px] border border-[#e4e4e4] bg-[#f9f9f9] p-2">
            <div className="flex items-center justify-between px-5 pt-3">
              <p className="text-[18px] text-[#171918]">Salary Partition</p>
              <Link href="/plan" className="flex items-center gap-1 text-[16px] text-[#33a7f5]">
                See rules <span aria-hidden="true">→</span>
              </Link>
            </div>
            <div className="flex flex-1 flex-col items-center justify-center gap-4 rounded-[20px] border border-[#e4e4e4] bg-white p-5">
              <div className="relative flex size-[200px] items-center justify-center rounded-full border-[14px] border-[#eaf6ff]">
                <div className="absolute inset-0 rounded-full border-[14px] border-transparent border-t-[#33a7f5] border-r-[#33a7f5]" />
                <div className="text-center">
                  <p className="text-[12px] text-[#555653]">Wallet balance</p>
                  <p className="text-[22px] font-medium text-[#171918]">
                    {formatKobo(walletTotal)}
                  </p>
                </div>
              </div>
              <div className="grid w-full grid-cols-2 gap-2 text-center text-[12px] text-[#555653]">
                <div>
                  <p className="text-[16px] font-medium text-[#171918]">{walletList.length}</p>
                  Wallets
                </div>
                <div>
                  <p className="text-[16px] font-medium text-[#171918]">
                    {walletList.filter((wallet) => wallet.targetKobo !== null).length}
                  </p>
                  With targets
                </div>
              </div>
            </div>
          </section>
        </div>

        <div className="grid gap-4 xl:grid-cols-[1.6fr_1fr]">
          <section className="rounded-[20px] border border-[#e4e4e4] bg-white p-5">
            <div className="flex items-center justify-between">
              <p className="text-[18px] text-[#171918]">Recent transactions</p>
              <Link href="/cycles" className="text-[14px] text-[#33a7f5]">
                View all
              </Link>
            </div>
            {transactionList.length === 0 ? (
              <div className="flex flex-col items-center gap-1 py-12 text-center">
                <p className="text-[16px] text-[#171918]">No activity yet</p>
                <p className="text-[14px] text-[#555653]">Activities will be displayed here.</p>
              </div>
            ) : (
              <table className="mt-4 w-full text-left text-[14px]">
                <thead className="text-[#555653]">
                  <tr>
                    <th className="py-2 font-normal">Transaction</th>
                    <th className="py-2 font-normal">Date</th>
                    <th className="py-2 text-right font-normal">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {transactionList.slice(0, 6).map((transaction) => (
                    <tr key={transaction.id} className="border-t border-[#f0f0f0]">
                      <td className="py-3">{transaction.description}</td>
                      <td className="py-3 text-[#555653]">
                        {new Date(transaction.createdAt).toLocaleDateString('en-NG')}
                      </td>
                      <td className="py-3 text-right font-medium">
                        {formatKobo(transaction.amountKobo)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>

          <section className="rounded-[20px] border border-[#e4e4e4] bg-white p-5">
            <div className="flex items-center justify-between">
              <p className="text-[18px] text-[#171918]">Wallets</p>
              <Link href="/wallet" className="text-[14px] text-[#33a7f5]">
                Manage
              </Link>
            </div>
            {walletList.length === 0 ? (
              <div className="flex flex-col items-center gap-1 py-12 text-center">
                <p className="text-[16px] text-[#171918]">No wallet yet</p>
                <p className="text-[14px] text-[#555653]">
                  You have no wallet to display yet. Create a wallet
                </p>
              </div>
            ) : (
              <ul className="mt-4 space-y-3">
                {walletList.slice(0, 5).map((wallet) => (
                  <li key={wallet.id} className="rounded-[12px] border border-[#e4e4e4] p-3">
                    <div className="flex items-center justify-between">
                      <span className="text-[14px] font-medium">{wallet.name}</span>
                      <span className="text-[14px]">{formatKobo(wallet.balanceKobo)}</span>
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[12px] capitalize text-[#555653]">
                      <span>{wallet.category}</span>
                      {wallet.targetProgressBps !== null ? (
                        <span>{Math.floor(wallet.targetProgressBps / 100)}% of target</span>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
