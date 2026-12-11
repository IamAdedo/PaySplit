'use client';

import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';

import { Button } from '@/components/ui/button';
import { AuthLayout } from '@/features/auth/auth-layout';
import { api, tokenStorage } from '@/lib/api';

export function WelcomePage() {
  const router = useRouter();
  const tokens = tokenStorage.get();
  const me = useQuery({
    queryKey: ['me'],
    queryFn: () => api.me(tokens?.accessToken ?? ''),
    enabled: tokens !== null,
  });

  const firstName = me.data?.data.firstName || me.data?.data.email?.split('@')[0] || 'there';

  return (
    <AuthLayout maxWidth="lg" showCloseButton={false}>
      <div className="flex flex-col items-center pt-2 text-center">
        {/* Radial checkmark badge matching Modal-3.png */}
        <div className="relative flex h-28 w-28 items-center justify-center">
          <div
            aria-hidden="true"
            className="absolute inset-0 scale-125 rounded-full bg-[repeating-conic-gradient(from_0deg,rgba(16,24,40,0.05)_0deg_15deg,transparent_15deg_30deg)]"
          />
          <div className="relative flex h-22 w-22 items-center justify-center rounded-full bg-gradient-to-b from-[#041421] to-[#1D9BF0] shadow-lg">
            <svg
              width="38"
              height="38"
              viewBox="0 0 24 24"
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="3.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <polyline points="20 6 9 17 4 12" />
            </svg>
          </div>
        </div>

        <h1 id="auth-dialog-title" className="mt-4 text-2xl font-semibold tracking-tight text-ink">
          Welcome to PaySplit, {firstName}
        </h1>
        <p className="mt-2 max-w-md text-sm text-ink-secondary">
          Your account and security credentials are confirmed. Let&apos;s personalise your profile
          and set up your salary partitions in under 3 minutes.
        </p>
      </div>

      {/* 2-Step Overview Cards */}
      <div className="mt-6 grid grid-cols-1 gap-3.5 sm:grid-cols-2">
        <div className="rounded-xl border border-border-subtle bg-surface p-4 text-left">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-surface-muted px-2.5 py-1 text-xs font-medium text-ink-muted">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M12 2l2.9 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l7.1-1.01L12 2z" />
            </svg>
            Step 1
          </span>
          <h2 className="mt-3 text-[15px] font-semibold text-ink">
            Profile &amp; Identity Verification
          </h2>
          <p className="mt-1 text-xs text-ink-muted">Biometric liveness</p>
        </div>

        <div className="rounded-xl border border-border-subtle bg-surface p-4 text-left">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-surface-muted px-2.5 py-1 text-xs font-medium text-ink-muted">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M12 2l2.9 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l7.1-1.01L12 2z" />
            </svg>
            Step 2
          </span>
          <h2 className="mt-3 text-[15px] font-semibold text-ink">Setup Checklist</h2>
          <p className="mt-1 text-xs text-ink-muted">Income, vaults &amp; rules</p>
        </div>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-3 border-t border-border-subtle pt-5 sm:grid-cols-2">
        <Button variant="secondary" fullWidth onClick={() => router.push('/dashboard')}>
          Go to Dashboard
        </Button>
        <Button variant="primary" fullWidth onClick={() => router.push('/onboarding')}>
          Continue to KYC
        </Button>
      </div>
    </AuthLayout>
  );
}
