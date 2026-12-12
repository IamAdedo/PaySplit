'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

import { FormAlert } from '@/components/ui/form-alert';
import { SignOutDialog } from '@/features/auth/sign-out-dialog';
import { AccountDetailsDialog } from '@/features/salary-account/components/AccountDetailsDialog';
import { getCompletedSetupSteps, useSetupProgressQuery } from '@/features/setup/setup.queries';
import { api, tokenStorage } from '@/lib/api';
import { formatKoboShort } from '@/lib/money';

import { CashFlowChart } from './components/CashFlowChart';
import { DashboardHero } from './components/DashboardHero';
import { DashboardWalletsCard } from './components/DashboardWalletsCard';
import { OnboardingBanner, OnboardingChecklistDialog } from './components/Onboarding';
import { isOnboardingComplete, toOnboardingView } from './components/onboarding-view';
import { RecentActivityCard } from './components/RecentActivityCard';
import { SalaryPartitionCard } from './components/SalaryPartitionCard';
import { SummaryCards } from './components/SummaryCards';
import { useDashboardSummaryQuery, useRecentTransactionsQuery } from './dashboard.queries';

type Dialog = 'account' | 'sign-out' | 'onboarding' | null;

function downloadCsv(csv: string): void {
  const blob = new Blob([csv], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = 'paysplit-statement.csv';
  anchor.click();
  URL.revokeObjectURL(url);
}

export function DashboardPage() {
  const router = useRouter();
  const [accessToken, setAccessToken] = useState('');
  const [dialog, setDialog] = useState<Dialog>(null);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<unknown>(null);

  useEffect(() => {
    const stored = tokenStorage.get();
    if (!stored) {
      router.replace('/login');
      return;
    }
    setAccessToken(stored.accessToken);
  }, [router]);

  const summaryQuery = useDashboardSummaryQuery(accessToken);
  const setupProgress = useSetupProgressQuery(accessToken);
  const recent = useRecentTransactionsQuery(accessToken);

  const completedSteps = getCompletedSetupSteps(setupProgress.data);
  const onboarding = toOnboardingView({
    kycStatus: summaryQuery.data.kycStatus,
    completedSetupSteps: completedSteps.size,
    totalSetupSteps: 4,
  });
  // Wait for real data before nagging, so the banner doesn't flash for finished accounts.
  const showOnboarding =
    accessToken !== '' &&
    !summaryQuery.isLoading &&
    !summaryQuery.isError &&
    !isOnboardingComplete(onboarding);
  const firstName = summaryQuery.data.firstName ?? 'there';
  const fallbackMessage = showOnboarding
    ? 'Welcome to Paysplit! Your next step is to complete onboarding and get your dedicated salary account.'
    : 'Welcome back to Paysplit. Your split rules run automatically when your salary arrives.';

  // The API has no in-app notifications controller (only the delivery service), so the
  // hero's stack is derived from the newest ledger entries instead.
  const notifications = (recent.data?.data.items ?? []).slice(0, 3).map((transaction) => ({
    id: transaction.id,
    text: `${transaction.description} · ${formatKoboShort(transaction.amountKobo)}`,
    href: '/transactions',
  }));

  const exportStatement = async () => {
    if (!accessToken) return;
    setExportError(null);
    setExporting(true);
    try {
      downloadCsv(await api.exportTransactionsCsv(accessToken));
    } catch (error) {
      setExportError(error);
    } finally {
      setExporting(false);
    }
  };

  if (!accessToken) {
    return (
      <div className="flex h-72 items-center justify-center">
        <div className="h-7 w-7 animate-spin rounded-full border-[3px] border-brand border-t-transparent" />
      </div>
    );
  }

  return (
    <>
      <DashboardHero
        firstName={firstName}
        fallbackMessage={fallbackMessage}
        notifications={notifications}
        onCreateWallet={() => router.push('/wallet')}
        onExport={exportStatement}
        exporting={exporting}
      />

      <div className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
        {showOnboarding && <OnboardingBanner onOpen={() => setDialog('onboarding')} />}

        {summaryQuery.isError && (
          <FormAlert
            error={summaryQuery.error}
            fallback="We couldn't load your dashboard summary. Please refresh to try again."
          />
        )}

        <FormAlert
          error={exportError}
          fallback="Couldn't export your statement. Please try again."
        />

        <SummaryCards
          summary={summaryQuery.data}
          isLoading={summaryQuery.isLoading}
          onViewAccount={() => setDialog('account')}
        />

        <div className="grid gap-4 rounded-[32px] border border-border-subtle bg-surface p-3 sm:p-4 xl:grid-cols-[minmax(0,1fr)_400px]">
          <div className="min-w-0 space-y-4">
            <CashFlowChart accessToken={accessToken} />
            <RecentActivityCard accessToken={accessToken} />
          </div>
          <div className="space-y-4">
            <SalaryPartitionCard summary={summaryQuery.data} isLoading={summaryQuery.isLoading} />
            <DashboardWalletsCard
              accessToken={accessToken}
              onCreateWallet={() => router.push('/wallet')}
            />
          </div>
        </div>
      </div>

      {dialog === 'account' && (
        <AccountDetailsDialog
          accessToken={accessToken}
          onClose={() => setDialog(null)}
          onLogOut={() => setDialog('sign-out')}
        />
      )}
      {dialog === 'sign-out' && <SignOutDialog onClose={() => setDialog(null)} />}
      {dialog === 'onboarding' && (
        <OnboardingChecklistDialog
          view={onboarding}
          onClose={() => setDialog(null)}
          onStartSetup={() => {
            setDialog(null);
            router.push('/setup');
          }}
        />
      )}
    </>
  );
}
