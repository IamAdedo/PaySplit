'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import type { ReactNode } from 'react';

import { BrandMark } from '@/components/brand-mark';
import { api, tokenStorage } from '@/lib/api';

export type AppNavKey = 'dashboard' | 'transactions' | 'wallet' | 'split-rules';

const NAV_ITEMS: Array<{ key: AppNavKey; label: string; href: string }> = [
  { key: 'dashboard', label: 'Dashboard', href: '/dashboard' },
  { key: 'transactions', label: 'Transactions', href: '/transactions' },
  { key: 'wallet', label: 'My Wallet', href: '/wallet' },
  { key: 'split-rules', label: 'Split Rules', href: '/plan' },
];

function BellIcon({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" className={className} fill="none" aria-hidden="true">
      <path
        d="M10 2.5a4.5 4.5 0 0 0-4.5 4.5v3l-1.2 2.4a.6.6 0 0 0 .54.87h10.32a.6.6 0 0 0 .54-.87l-1.2-2.4v-3A4.5 4.5 0 0 0 10 2.5Z"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path
        d="M8 15.5a2 2 0 0 0 4 0"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

function SearchIcon({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" className={className} fill="none" aria-hidden="true">
      <circle cx="9" cy="9" r="5.5" stroke="currentColor" strokeWidth="1.5" />
      <path d="m13.5 13.5 3 3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

/**
 * Authenticated app shell matching the Figma Navigation: brand, centered
 * primary tabs with the active 4px blue underline, and the utility cluster.
 */
export function AppShell({ active, children }: { active: AppNavKey; children: ReactNode }) {
  const tokens = tokenStorage.get();
  const me = useQuery({
    queryKey: ['me'],
    queryFn: () => api.me(tokens?.accessToken ?? ''),
    enabled: tokens !== null,
  });
  const name = me.data?.data.email?.split('@')[0] ?? 'Account';
  const initials = name.slice(0, 1).toUpperCase();

  return (
    <div className="min-h-screen bg-[#f7f8f9] text-[#171918]">
      <header className="sticky top-0 z-20 flex h-[62px] items-center justify-between border-b border-[#e4e4e4] bg-white px-[36px]">
        <Link href="/dashboard" className="flex w-[216px] items-center gap-[9px]">
          <BrandMark className="size-[30px] text-[#171918]" />
          <span className="text-[16px] font-medium">Paysplit</span>
        </Link>

        <nav className="flex h-[62px] items-end" aria-label="Primary">
          {NAV_ITEMS.map((item) =>
            active === item.key ? (
              <span
                key={item.key}
                className="flex items-start border-b-4 border-[#33a7f5] px-[12px] py-[23px] text-[14px] font-semibold"
                aria-current="page"
              >
                {item.label}
              </span>
            ) : (
              <Link
                key={item.key}
                href={item.href}
                className="flex items-start px-[12px] py-[14px] text-[14px] hover:text-[#33a7f5]"
              >
                {item.label}
              </Link>
            ),
          )}
        </nav>

        <div className="flex w-[216px] items-center justify-end gap-[12px]">
          <button
            type="button"
            aria-label="Notifications"
            className="flex size-[40px] items-center justify-center rounded-[12px] border border-[#e4e4e4] text-[#171918] hover:bg-[#f7f8f9]"
          >
            <BellIcon className="size-5" />
          </button>
          <button
            type="button"
            aria-label="Search"
            className="flex size-[40px] items-center justify-center rounded-[12px] border border-[#e4e4e4] text-[#171918] hover:bg-[#f7f8f9]"
          >
            <SearchIcon className="size-5" />
          </button>
          <Link
            href="/settings"
            className="flex h-[40px] items-center gap-[8px] rounded-[12px] border border-[#e4e4e4] px-[12px] hover:bg-[#f7f8f9]"
          >
            <span className="flex size-[23px] items-center justify-center rounded-full bg-[#33a7f5] text-[11px] font-semibold text-white">
              {initials}
            </span>
            <span className="max-w-[100px] truncate text-[14px]">{name}</span>
          </Link>
        </div>
      </header>

      <main className="px-[36px] py-[24px]">{children}</main>
    </div>
  );
}
