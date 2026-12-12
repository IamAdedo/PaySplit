'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';

import { api } from '@/lib/api';
import { formatKoboShort } from '@/lib/money';

import {
  BookIcon,
  ChevronRightIcon,
  HomeIcon,
  PlaneIcon,
  PocketIcon,
  PulseIcon,
  WalletIcon,
} from '../dashboard-icons';

const CATEGORY_ICONS: Array<[RegExp, typeof WalletIcon]> = [
  [/vacation|travel|trip|holiday/i, PlaneIcon],
  [/emergenc|health|medical/i, PulseIcon],
  [/invest|wealth|saving/i, PocketIcon],
  [/rent|house|home|housing/i, HomeIcon],
  [/school|educat|fees/i, BookIcon],
];

/** The reference uses a wallet accent colour + category slug; this API returns a category string. */
function CategoryIcon({
  category,
  name,
  size = 24,
}: {
  category: string;
  name: string;
  size?: number;
}) {
  const key = `${category} ${name}`;
  const Icon = CATEGORY_ICONS.find(([pattern]) => pattern.test(key))?.[1] ?? WalletIcon;
  return (
    <span className="flex h-[60px] w-[60px] shrink-0 items-center justify-center rounded-xl bg-brand-light text-white">
      <Icon size={size} />
    </span>
  );
}

export function DashboardWalletsCard({
  accessToken,
  onCreateWallet,
}: {
  accessToken: string;
  onCreateWallet: () => void;
}) {
  const query = useQuery({
    queryKey: ['wallets'],
    queryFn: () => api.wallets(accessToken),
    enabled: accessToken !== '',
  });
  const wallets = query.data?.data ?? [];

  return (
    <section className="rounded-3xl border border-border-subtle bg-surface-subtle p-2">
      <Link href="/wallet" className="group flex items-center justify-between px-4 py-3">
        <h2 className="text-lg text-ink sm:text-xl">Wallets</h2>
        <ChevronRightIcon
          size={20}
          className="text-ink transition-transform group-hover:translate-x-0.5"
        />
      </Link>

      <div className="rounded-2xl border border-border-subtle bg-surface p-2">
        {query.isLoading ? (
          <div className="space-y-2" aria-busy="true">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-[72px] animate-pulse rounded-xl bg-surface-muted" />
            ))}
          </div>
        ) : query.isError ? (
          <div className="px-4 py-10 text-center text-sm text-ink-muted">
            We couldn&apos;t load your wallets.
            <button
              type="button"
              onClick={() => query.refetch()}
              className="mt-2 block w-full font-medium text-brand hover:underline"
            >
              Try again
            </button>
          </div>
        ) : wallets.length === 0 ? (
          <div className="flex flex-col items-center px-4 py-10 text-center">
            <p className="text-base font-semibold text-ink">No wallet yet</p>
            <p className="mt-1 text-sm text-ink-secondary">
              You have no wallet to display yet.
              <br />
              Create a wallet
            </p>
            <button
              type="button"
              onClick={onCreateWallet}
              className="mt-3 rounded-lg bg-brand-light px-4 py-1.5 text-sm font-medium text-white hover:bg-brand-light-hover"
            >
              Create Wallet
            </button>
          </div>
        ) : (
          <ul className="max-h-[420px] space-y-2 overflow-y-auto">
            {wallets.map((wallet) => (
              <li key={wallet.id}>
                <Link
                  href="/wallet"
                  className="flex items-center justify-between gap-3 rounded-xl bg-[linear-gradient(90deg,#26A4FF24_0%,#26A4FF12_100%)] px-3 py-3 transition-[filter] hover:brightness-[0.98]"
                >
                  <span className="flex min-w-0 items-center gap-3">
                    {/* CategoryIcon is 60px on the wallet cards; shrink it for this list. */}
                    <span className="shrink-0 [&>span]:h-11 [&>span]:w-11 [&>span]:rounded-lg">
                      <CategoryIcon category={wallet.category} name={wallet.name} />
                    </span>
                    <span className="block min-w-0">
                      <span className="block truncate text-[15px] font-medium text-ink">
                        {wallet.name}
                      </span>
                      <span className="block truncate text-sm capitalize text-ink-secondary">
                        {wallet.category || 'Wallet'}
                      </span>
                    </span>
                  </span>
                  <span className="shrink-0 text-lg font-medium text-ink sm:text-xl">
                    {formatKoboShort(wallet.balanceKobo)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
