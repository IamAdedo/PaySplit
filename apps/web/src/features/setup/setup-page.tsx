'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

import { Button } from '@/components/ui/button';
import { FormAlert } from '@/components/ui/form-alert';
import {
  useProvisionSalaryAccountMutation,
  useSalaryAccountQuery,
} from '@/features/salary-account/salary-account.queries';
import { AccountDetailsDialog } from '@/features/salary-account/components/AccountDetailsDialog';
import { tokenStorage } from '@/lib/api';

import { SetupWizardPanel } from './components/SetupWizardPanel';

export function SetupPage() {
  const router = useRouter();
  const [accessToken, setAccessToken] = useState('');
  const [accountOpen, setAccountOpen] = useState(false);

  useEffect(() => {
    const stored = tokenStorage.get();
    if (!stored) {
      router.replace('/login');
      return;
    }
    setAccessToken(stored.accessToken);
  }, [router]);

  return (
    <main className="min-h-screen bg-canvas px-4 py-8 sm:px-6">
      <div className="mx-auto flex w-full max-w-[680px] flex-col gap-6">
        {accessToken ? (
          <>
            <SetupWizardPanel
              accessToken={accessToken}
              onComplete={() => router.push('/dashboard')}
            />
            <SalaryAccountSection
              accessToken={accessToken}
              onOpenDetails={() => setAccountOpen(true)}
            />
          </>
        ) : (
          <div className="flex h-72 items-center justify-center">
            <div className="h-7 w-7 animate-spin rounded-full border-3 border-brand border-t-transparent" />
          </div>
        )}
      </div>

      {accountOpen && accessToken ? (
        <AccountDetailsDialog
          accessToken={accessToken}
          onClose={() => setAccountOpen(false)}
          onLogOut={() => {
            tokenStorage.clear();
            router.push('/login');
          }}
        />
      ) : null}
    </main>
  );
}

function SalaryAccountSection({
  accessToken,
  onOpenDetails,
}: {
  accessToken: string;
  onOpenDetails: () => void;
}) {
  const accountQuery = useSalaryAccountQuery(accessToken);
  const provision = useProvisionSalaryAccountMutation(accessToken);
  const account = accountQuery.data;

  return (
    <section className="rounded-2xl border border-border-subtle bg-surface p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-medium text-ink">Salary account</h2>
        <button
          type="button"
          onClick={onOpenDetails}
          className="text-sm font-medium text-brand hover:underline"
        >
          View details
        </button>
      </div>
      <p className="mt-1 text-sm text-ink-secondary">
        Where your employer pays your salary before it is split.
      </p>

      {accountQuery.isLoading ? (
        <p className="mt-3 text-sm text-ink-muted">Loading…</p>
      ) : account && account.status === 'active' ? (
        <p className="mt-3 text-sm text-ink">
          {account.accountName} · {account.bankName} · {account.accountNumber}
        </p>
      ) : (
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <p className="text-sm text-ink-secondary">
            {account?.actionRequired ?? 'No salary account has been provisioned yet.'}
          </p>
          <Button
            variant="secondary"
            className="h-9 px-3 text-sm"
            onClick={() => provision.mutate()}
            isLoading={provision.isPending}
          >
            Set up salary account
          </Button>
        </div>
      )}
      <FormAlert
        className="mt-3"
        error={provision.error ?? accountQuery.error}
        fallback="Unable to set up the salary account. Complete KYC first."
      />
    </section>
  );
}
