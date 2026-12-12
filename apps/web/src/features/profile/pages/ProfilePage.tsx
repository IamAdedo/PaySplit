'use client';

import { PageHeader } from '@/features/destinations/components/controls';
import { useIncomeQuery } from '@/features/setup/setup.queries';
import { useAccessToken } from '@/lib/use-access-token';

import { ThemeSelector } from '@/components/ui/theme-toggle';

import { IncomeSettingsForm } from '../components/IncomeSettingsForm';
import { NotificationSettings } from '../components/NotificationSettings';
import { PersonalDetailsForm } from '../components/PersonalDetailsForm';
import {
  AccountDetailsCard,
  HelpCard,
  ProfileSummaryCard,
  WalletsCard,
} from '../components/ProfileSidebar';
import { SettingsSection } from '../components/profile-ui';
import { useMeQuery, useProfileSettingsQuery } from '../profile.queries';

const FormSkeleton = ({ rows = 2 }: { rows?: number }) => (
  <div className="space-y-3 p-2" aria-busy="true">
    <div className="h-6 w-40 animate-pulse rounded bg-surface-muted" />
    {Array.from({ length: rows }, (_, i) => (
      <div key={i} className="h-24 animate-pulse rounded-2xl bg-surface-muted" />
    ))}
  </div>
);

export function ProfilePage() {
  const accessToken = useAccessToken();
  const settingsQuery = useProfileSettingsQuery(accessToken);
  const meQuery = useMeQuery(accessToken);
  const incomeQuery = useIncomeQuery(accessToken);

  const settings = settingsQuery.data?.data;
  const user = meQuery.data?.data;
  const firstName = user?.firstName ?? '';
  const lastName = user?.lastName ?? '';
  const fullName = [firstName, lastName].filter(Boolean).join(' ') || 'Your account';
  const initials = `${firstName[0] ?? ''}${lastName[0] ?? ''}`.toUpperCase() || 'U';

  return (
    <>
      <PageHeader
        title="Profile & Setting"
        crumbs={[{ label: 'Dashboard', to: '/dashboard' }, { label: 'Profile & Setting' }]}
      />

      <div className="rounded-[28px] border border-border-subtle bg-surface p-3 sm:p-5">
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,540px)_minmax(0,1fr)]">
          <div className="space-y-5">
            <ProfileSummaryCard
              fullName={fullName}
              initials={initials}
              accountId={settings?.profile.id ?? user?.id}
            />
            <div className="rounded-3xl border border-border-subtle bg-surface-subtle pb-2">
              <AccountDetailsCard accessToken={accessToken} />
              <WalletsCard accessToken={accessToken} />
              <HelpCard />
            </div>
          </div>

          <div className="space-y-2 rounded-3xl border border-border-subtle bg-surface-subtle p-2">
            {settingsQuery.isPending ? (
              <FormSkeleton />
            ) : (
              <PersonalDetailsForm
                accessToken={accessToken}
                firstName={firstName}
                lastName={lastName}
                email={settings?.profile.email ?? user?.email ?? ''}
                phoneNumber={settings?.profile.phone ?? user?.phone ?? undefined}
                // Our API has no name-update endpoint: names only change through KYC.
                namesLocked
                // KYC is Nigeria-only in this app; the form falls back to +234.
                countries={[]}
              />
            )}
            {incomeQuery.isPending ? (
              <FormSkeleton />
            ) : (
              <IncomeSettingsForm accessToken={accessToken} income={incomeQuery.data} />
            )}
            <NotificationSettings accessToken={accessToken} initial={settings?.notifications} />
            <SettingsSection title="Appearance">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-base text-ink">Theme</p>
                  <p className="mt-1 text-[15px] text-ink-muted">
                    Choose light, dark, or match your system appearance
                  </p>
                </div>
                <ThemeSelector />
              </div>
            </SettingsSection>
            {/* Security (change password) is left out: this API has no change-password
                endpoint - password changes go through the email reset flow (/forgot-password). */}

            {settingsQuery.isError && (
              <p className="px-5 pb-3 text-sm text-danger-strong">
                Some profile details couldn&apos;t be loaded.{' '}
                <button
                  type="button"
                  onClick={() => settingsQuery.refetch()}
                  className="font-medium underline"
                >
                  Try again
                </button>
              </p>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
