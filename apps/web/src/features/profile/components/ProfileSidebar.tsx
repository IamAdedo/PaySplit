import Link from 'next/link';

import { Avatar } from '@/components/ui/avatar';
import { formatKoboShort } from '@/lib/money';

import { ChevronRightIcon } from '@/features/destinations/components/icons';
import { fundingAccounts } from '@/features/salary-account/salary-account.view';
import { useSalaryAccountQuery } from '@/features/salary-account/salary-account.queries';
import { CategoryIcon } from '@/features/wallets/components/WalletCard';
import { useWalletViewsQuery } from '@/features/wallets/wallets.queries';
import { ACCENT_COLOR_HEX } from '@/features/wallets/wallets.types';

import { formatMonthYear } from '../profile-format';
import { CopyButton, SettingsSection } from './profile-ui';

interface ProfileSummaryCardProps {
  fullName: string;
  initials: string;
  tier?: string;
  accountId?: string;
  memberSince?: string;
}

/**
 * Profile photo upload has no endpoint on our API (only the reference had one), so the
 * card shows the initials avatar from the shell instead of the add/remove photo controls.
 */
export function ProfileSummaryCard({
  fullName,
  initials,
  tier,
  accountId,
  memberSince,
}: ProfileSummaryCardProps) {
  const memberSinceLabel = formatMonthYear(memberSince);

  return (
    <section
      aria-label="Your profile"
      className="rounded-3xl bg-[linear-gradient(180deg,#EAF5FF_0%,#F5FAFF_55%,#FFFFFF00_100%)] p-5 dark:bg-[linear-gradient(180deg,rgba(38,164,255,0.16)_0%,rgba(38,164,255,0.06)_55%,transparent_100%)] sm:p-6"
    >
      <div className="flex items-center gap-5">
        <Avatar
          initials={initials}
          className="h-[88px] w-[88px] border-4 border-white text-2xl shadow-sm"
        />
        <div className="min-w-0">
          <p className="truncate text-2xl font-medium text-ink sm:text-[28px]">{fullName}</p>
          {tier && <p className="mt-1 text-[15px] text-ink-muted">Tier {tier}</p>}
        </div>
      </div>

      <dl className="mt-6 space-y-3 border-t border-border-subtle pt-5 text-[15px]">
        <div className="flex items-center justify-between gap-3">
          <dt className="text-ink-muted">Account ID:</dt>
          <dd className="flex items-center gap-1.5 font-medium text-ink">
            {accountId ?? '—'}
            {accountId && <CopyButton text={accountId} label="Copy account ID" />}
          </dd>
        </div>
        <div className="flex items-center justify-between gap-3">
          <dt className="text-ink-muted">Member since:</dt>
          <dd className="text-ink">{memberSinceLabel ?? '—'}</dd>
        </div>
      </dl>
    </section>
  );
}

export function AccountDetailsCard({ accessToken }: { accessToken: string }) {
  const accountQuery = useSalaryAccountQuery(accessToken);
  const account = accountQuery.data;
  const current = fundingAccounts(account)[0];

  return (
    <SettingsSection
      title="Account Details"
      className="rounded-3xl border border-border-subtle bg-surface-subtle p-2"
    >
      {accountQuery.isPending ? (
        <div className="space-y-3" aria-busy="true">
          <div className="h-12 animate-pulse rounded-lg bg-surface-muted" />
          <div className="h-8 animate-pulse rounded-lg bg-surface-muted" />
        </div>
      ) : accountQuery.isError ? (
        <p className="text-sm text-danger-strong">
          We couldn&apos;t load your account details.{' '}
          <button
            type="button"
            onClick={() => accountQuery.refetch()}
            className="font-medium underline"
          >
            Try again
          </button>
        </p>
      ) : current && account?.status === 'active' ? (
        <dl className="space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <dt className="text-sm text-ink-muted">Account Number:</dt>
              <dd className="mt-1 text-3xl font-medium tracking-wide text-ink sm:text-[44px] sm:leading-tight">
                {current.accountNumber}
              </dd>
            </div>
            <CopyButton
              text={`${current.accountNumber}\n${account.accountName ?? current.accountName}\n${current.bankName}`}
              label="Copy account details"
            />
          </div>
          <div>
            <dt className="text-sm text-ink-muted">Account Name:</dt>
            <dd className="mt-0.5 text-base text-ink">
              {account.accountName ?? current.accountName}
            </dd>
          </div>
          <div>
            <dt className="text-sm text-ink-muted">Bank Name:</dt>
            <dd className="mt-0.5 text-base text-ink">{current.bankName}</dd>
          </div>
        </dl>
      ) : (
        <div className="text-sm text-ink-secondary">
          <p>
            {account?.actionRequired ??
              'Your dedicated salary account number is issued once your identity is verified.'}
          </p>
          {(!account || account.status === 'not_issued') && (
            <Link href="/kyc" className="mt-3 inline-block font-medium text-brand hover:underline">
              Complete KYC
            </Link>
          )}
        </div>
      )}
    </SettingsSection>
  );
}

export function WalletsCard({ accessToken }: { accessToken: string }) {
  const walletsQuery = useWalletViewsQuery(accessToken);
  const wallets = walletsQuery.data ?? [];

  return (
    <section aria-labelledby="profile-wallets" className="px-2">
      <div className="flex items-center justify-between px-3 pb-4 pt-6">
        <h2 id="profile-wallets" className="text-lg font-medium text-ink sm:text-xl">
          Wallets
        </h2>
        {wallets.length > 0 && (
          <Link href="/wallet" className="text-sm font-medium text-brand hover:underline">
            View all
          </Link>
        )}
      </div>
      {walletsQuery.isPending ? (
        <div className="space-y-2" aria-busy="true">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-[76px] animate-pulse rounded-2xl bg-surface-muted" />
          ))}
        </div>
      ) : walletsQuery.isError ? (
        <p className="px-3 text-sm text-danger-strong">
          We couldn&apos;t load your wallets.{' '}
          <button
            type="button"
            onClick={() => walletsQuery.refetch()}
            className="font-medium underline"
          >
            Try again
          </button>
        </p>
      ) : wallets.length === 0 ? (
        <p className="px-3 text-sm text-ink-muted">
          No wallets yet.{' '}
          <Link href="/wallet" className="font-medium text-brand hover:underline">
            Create one
          </Link>
        </p>
      ) : (
        <ul className="space-y-1">
          {wallets.map((wallet) => {
            const accent = ACCENT_COLOR_HEX[wallet.accentColor];
            return (
              <li key={wallet.id}>
                <Link
                  href={`/wallet/${wallet.id}`}
                  className="flex items-center gap-3 rounded-2xl px-4 py-4 transition-[filter] hover:brightness-[0.98]"
                  style={{
                    background: `linear-gradient(180deg, ${accent}1A 0%, ${accent}0D 100%)`,
                  }}
                >
                  <CategoryIcon
                    wallet={wallet}
                    size={26}
                    className="h-[50px] w-[50px] rounded-lg"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-base font-medium text-ink">{wallet.name}</p>
                    <p className="truncate text-sm text-ink-secondary">
                      {wallet.categoryName ?? 'Wallet'}
                    </p>
                  </div>
                  <p className="shrink-0 text-xl text-ink sm:text-2xl">
                    {formatKoboShort(wallet.balance)}
                  </p>
                  <ChevronRightIcon size={20} />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

const SUPPORT_EMAIL: string | undefined = process.env.NEXT_PUBLIC_SUPPORT_EMAIL || undefined;

export function HelpCard() {
  return (
    <SettingsSection title="Here to help" className="p-2">
      <p className="text-[15px] text-ink-muted">
        Questions about your account? Our support team is available around the clock.
      </p>
      {SUPPORT_EMAIL && (
        <a
          href={`mailto:${SUPPORT_EMAIL}`}
          className="mt-5 inline-block text-[15px] font-medium text-brand-light-hover hover:underline"
        >
          Contact support →
        </a>
      )}
    </SettingsSection>
  );
}
