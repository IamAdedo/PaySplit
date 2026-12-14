'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';

import { StepUpPrompt } from '@/components/step-up-prompt';
import { Avatar } from '@/components/ui/avatar';
import { PaySplitLogo } from '@/components/ui/pay-split-logo';
import { ThemeToggleButton } from '@/components/ui/theme-toggle';
import { SignOutDialog } from '@/features/auth/sign-out-dialog';
import { NotificationsMenu } from '@/features/notifications/components/NotificationsMenu';
import { AccountDetailsDialog } from '@/features/salary-account/components/AccountDetailsDialog';
import { api, settleStepUp, STEP_UP_REQUIRED_EVENT, tokenStorage } from '@/lib/api';
import { cn } from '@/lib/utils';

export type AppNavKey = 'dashboard' | 'transactions' | 'wallet' | 'split-rules';

const NAV_ITEMS: Array<{ key: AppNavKey; label: string; href: string }> = [
  { key: 'dashboard', label: 'Dashboard', href: '/dashboard' },
  { key: 'transactions', label: 'Transactions', href: '/transactions' },
  { key: 'wallet', label: 'Destination', href: '/destinations' },
  { key: 'split-rules', label: 'Split Rules', href: '/split-rules' },
];

interface AppShellProps {
  children: ReactNode;
  /** Render children edge to edge (the dashboard's dark hero); pages then handle their own width. */
  fullBleed?: boolean;
  /**
   * The reference derives the active tab from the pathname. We keep the existing
   * `active` prop so feature pages (the KYC page) keep working unchanged.
   */
  active?: AppNavKey;
}

/**
 * Authenticated app shell matching the Figma Navigation (desktop) and the
 * mobile frames' scrollable nav strip on small screens.
 */
export function AppShell({ children, fullBleed = false, active }: AppShellProps) {
  const tokens = tokenStorage.get();
  const accessToken = tokens?.accessToken ?? '';
  const [dialog, setDialog] = useState<'account' | 'sign-out' | null>(null);
  const [stepUpOpen, setStepUpOpen] = useState(false);

  // The API asks for a fresh OTP on sensitive actions; the request layer
  // pauses and this prompt resumes it once verified.
  useEffect(() => {
    const onStepUpRequired = () => setStepUpOpen(true);
    window.addEventListener(STEP_UP_REQUIRED_EVENT, onStepUpRequired);
    return () => window.removeEventListener(STEP_UP_REQUIRED_EVENT, onStepUpRequired);
  }, []);

  const me = useQuery({
    queryKey: ['me'],
    queryFn: () => api.me(accessToken),
    enabled: tokens !== null,
  });

  const user = me.data?.data;
  const initials = `${user?.firstName?.[0] ?? ''}${user?.lastName?.[0] ?? ''}`.toUpperCase() || 'U';
  const iconButton =
    'flex h-10 w-10 items-center justify-center rounded-xl border border-border-subtle bg-surface text-ink hover:bg-surface-subtle transition-colors';

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <a
        href="#main-content"
        className="sr-only z-50 rounded-lg bg-surface px-4 py-2 text-sm font-semibold text-ink shadow-lg focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
      >
        Skip to content
      </a>
      <header className="sticky top-0 z-30 border-b border-border-subtle bg-surface">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:h-[72px] sm:px-6 lg:px-8">
          <Link
            href="/dashboard"
            aria-label="PaySplit dashboard"
            className="flex items-center gap-2.5 rounded-lg"
          >
            <PaySplitLogo showWordmark />
          </Link>

          <nav aria-label="Main" className="hidden md:flex h-full items-center gap-7">
            {NAV_ITEMS.map((item) => {
              const isActive = active === item.key;
              return (
                <Link
                  key={item.key}
                  href={item.href}
                  aria-current={isActive ? 'page' : undefined}
                  className={cn(
                    'relative inline-flex h-full items-center text-sm font-medium transition-colors',
                    isActive ? 'text-ink' : 'text-ink-muted hover:text-ink',
                  )}
                >
                  {item.label}
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute bottom-0 left-0 right-0 h-0.5 animate-fade-in bg-brand rounded-full"
                    />
                  )}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2.5">
            <Link href="/transactions" aria-label="Search transactions" className={iconButton}>
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-3.5-3.5" />
              </svg>
            </Link>

            <ThemeToggleButton />

            <NotificationsMenu />

            <button
              type="button"
              onClick={() => setDialog('account')}
              aria-haspopup="dialog"
              aria-label={`Account: ${user?.firstName ?? 'your account'}`}
              className="flex h-10 items-center gap-2 rounded-xl border border-border-subtle bg-surface pl-1.5 pr-3 text-sm font-medium text-ink hover:bg-surface-subtle transition-colors"
            >
              <Avatar initials={initials} className="h-7 w-7 text-xs" />
              <span className="hidden sm:inline">{user?.firstName ?? 'Account'}</span>
            </button>
          </div>
        </div>

        {/* Below md the centre nav is hidden: show it as a scrollable strip. */}
        <nav
          className="flex gap-6 overflow-x-auto border-t border-border-subtle px-4 md:hidden"
          aria-label="Main mobile"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = active === item.key;
            return (
              <Link
                key={item.key}
                href={item.href}
                aria-current={isActive ? 'page' : undefined}
                className={cn(
                  'shrink-0 border-b-2 py-3 text-sm font-medium',
                  isActive ? 'border-brand text-ink' : 'border-transparent text-ink-muted',
                )}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
      </header>

      {fullBleed ? (
        <main id="main-content" tabIndex={-1} className="animate-page-in outline-none">
          {children}
        </main>
      ) : (
        <main
          id="main-content"
          tabIndex={-1}
          className="mx-auto max-w-7xl animate-page-in px-4 py-6 outline-none sm:px-6 lg:px-8"
        >
          {children}
        </main>
      )}

      {dialog === 'account' && (
        <AccountDetailsDialog
          accessToken={accessToken}
          onClose={() => setDialog(null)}
          onLogOut={() => setDialog('sign-out')}
        />
      )}
      {dialog === 'sign-out' && <SignOutDialog onClose={() => setDialog(null)} />}

      {stepUpOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Confirm this action"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
        >
          <div className="w-full max-w-md rounded-xl bg-surface p-4 shadow-xl">
            <StepUpPrompt
              accessToken={accessToken}
              onVerified={() => {
                setStepUpOpen(false);
                settleStepUp(true);
              }}
              onCancel={() => {
                setStepUpOpen(false);
                settleStepUp(false);
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
