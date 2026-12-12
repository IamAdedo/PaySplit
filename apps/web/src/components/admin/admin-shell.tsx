'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';

import { PaySplitLogo } from '@/components/ui/pay-split-logo';
import { cn } from '@/lib/utils';

/**
 * Admin console shell, adapted from the reference `(console)/layout`: logo left,
 * section links centred, admin chip right, and a scrollable nav on small screens.
 */
export const ADMIN_NAV = [
  { href: '/admin', label: 'Overview' },
  { href: '/admin/users', label: 'Users' },
  { href: '/admin/cycles', label: 'Cycles' },
  { href: '/admin/payouts', label: 'Payouts' },
  { href: '/admin/payins', label: 'Salary pay-ins' },
  { href: '/admin/reconciliation', label: 'Reconciliation' },
  { href: '/admin/settings', label: 'Settings' },
] as const;

function navLinkClass(active: boolean, extra?: string): string {
  return cn(
    'flex items-center whitespace-nowrap border-b-[3px] text-sm transition-colors',
    active
      ? 'border-brand font-semibold text-ink'
      : 'border-transparent text-ink-label hover:text-ink',
    extra,
  );
}

export function AdminShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const isActive = (href: string) =>
    href === '/admin' ? pathname === href : pathname.startsWith(href);

  return (
    <div className="min-h-dvh bg-surface-subtle">
      <header className="sticky top-0 z-30 border-b border-border-subtle bg-surface">
        <div className="flex h-16 items-center gap-4 px-4 md:px-9">
          <Link href="/admin" className="flex items-center gap-2">
            <PaySplitLogo size={28} showWordmark wordmarkClassName="text-base" />
          </Link>
          <nav aria-label="Admin" className="mx-auto hidden h-full md:flex">
            {ADMIN_NAV.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive(item.href) ? 'page' : undefined}
                className={navLinkClass(isActive(item.href), 'px-3')}
              >
                {item.label}
              </Link>
            ))}
          </nav>
          <Link
            href="/admin/settings"
            className="ml-auto flex h-10 items-center gap-2 rounded-[10px] border border-border-subtle px-3 text-sm text-ink md:ml-0"
          >
            <span
              aria-hidden="true"
              className="flex size-6 items-center justify-center rounded-full bg-brand/15 text-xs font-semibold text-brand"
            >
              A
            </span>
            Admin
          </Link>
        </div>
        <nav
          aria-label="Admin mobile"
          className="flex overflow-x-auto border-t border-border-subtle md:hidden"
        >
          {ADMIN_NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              aria-current={isActive(item.href) ? 'page' : undefined}
              className={navLinkClass(isActive(item.href), 'h-11 flex-1 justify-center px-3')}
            >
              {item.label}
            </Link>
          ))}
        </nav>
      </header>
      <main className="mx-auto max-w-7xl px-3 py-6 sm:px-6">{children}</main>
    </div>
  );
}
