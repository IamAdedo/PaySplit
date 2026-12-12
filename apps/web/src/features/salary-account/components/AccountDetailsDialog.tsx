'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useState } from 'react';

import { Avatar } from '@/components/ui/avatar';
import { CornerDialog } from '@/components/ui/corner-dialog';
import { api } from '@/lib/api';
import { cn } from '@/lib/utils';

import { useSalaryAccountQuery, isSalarySimulationEnabled } from '../salary-account.queries';
import { fundingAccounts } from '../salary-account.view';
import { SimulateCreditForm } from './SimulateCreditForm';

interface AccountDetailsDialogProps {
  accessToken: string;
  onClose: () => void;
  onLogOut: () => void;
}

const STATUS_COPY: Record<string, string> = {
  not_issued: 'Your dedicated salary account number is issued once your identity is verified.',
  pending: "We're creating your dedicated salary account. This usually takes a few minutes.",
  failed: "We couldn't create your salary account yet. Our team has been notified.",
  closed: 'This salary account has been closed. Contact support if you need it reopened.',
};

const statusCopy = (status: string) => STATUS_COPY[status] ?? STATUS_COPY.not_issued ?? '';

export function AccountDetailsDialog({
  accessToken,
  onClose,
  onLogOut,
}: AccountDetailsDialogProps) {
  const me = useQuery({
    queryKey: ['me'],
    queryFn: () => api.me(accessToken),
    enabled: accessToken !== '',
  });
  const accountQuery = useSalaryAccountQuery(accessToken);
  const [selected, setSelected] = useState(0);
  const [copied, setCopied] = useState(false);

  const user = me.data?.data;
  const account = accountQuery.data;
  const accounts = fundingAccounts(account);
  const current =
    accounts.length > 0 ? accounts[Math.min(selected, accounts.length - 1)] : undefined;
  const fullName = [user?.firstName, user?.lastName].filter(Boolean).join(' ') || 'Your account';
  const initials = `${user?.firstName?.[0] ?? ''}${user?.lastName?.[0] ?? ''}`.toUpperCase() || 'U';

  const copy = async () => {
    if (!current) return;
    const text = `${current.accountNumber}\n${account?.accountName ?? current.accountName}\n${current.bankName}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard can be blocked (insecure context); the number is still selectable.
    }
  };

  return (
    <CornerDialog label="Account details" onClose={onClose}>
      <div className="flex items-center justify-between px-5 pb-4 pt-5">
        <div className="flex items-center gap-3">
          {/* Our AuthUser has no profile image field, so the avatar always shows initials. */}
          <Avatar initials={initials} className="h-10 w-10 text-sm" />
          <div>
            <p className="text-[15px] font-semibold text-ink">{fullName}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="rounded-lg p-1.5 text-ink-secondary hover:bg-surface-muted"
        >
          <CloseIcon size={18} />
        </button>
      </div>

      <div className="border-t border-border-subtle px-5 py-5">
        {accountQuery.isLoading ? (
          <div className="space-y-4" aria-busy="true">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-9 animate-pulse rounded-lg bg-surface-muted" />
            ))}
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
          <>
            {accounts.length > 1 && (
              <div role="tablist" aria-label="Funding bank" className="mb-4 flex flex-wrap gap-1.5">
                {accounts.map((a, index) => (
                  <button
                    key={a.accountNumber}
                    type="button"
                    role="tab"
                    aria-selected={index === selected}
                    onClick={() => setSelected(index)}
                    className={cn(
                      'rounded-lg border px-2.5 py-1 text-xs font-medium',
                      index === selected
                        ? 'border-brand bg-brand-soft text-[#175CD3] dark:text-brand-light'
                        : 'border-border-subtle text-ink-secondary hover:bg-surface-subtle',
                    )}
                  >
                    {a.bankName}
                  </button>
                ))}
              </div>
            )}
            <dl className="space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <dt className="text-xs text-ink-muted">Account Number:</dt>
                  <dd className="mt-0.5 text-2xl font-medium tracking-wide text-ink">
                    {current.accountNumber}
                  </dd>
                </div>
                <button
                  type="button"
                  onClick={copy}
                  aria-label={copied ? 'Copied' : 'Copy account details'}
                  className="rounded-lg p-1.5 text-success hover:bg-success-soft"
                >
                  {copied ? <CheckIcon size={20} /> : <CopyIcon size={20} />}
                </button>
              </div>
              <div>
                <dt className="text-xs text-ink-muted">Account Name:</dt>
                <dd className="mt-0.5 text-sm font-medium text-ink">
                  {account.accountName ?? current.accountName}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-ink-muted">Bank Name:</dt>
                <dd className="mt-0.5 text-sm font-medium text-ink">{current.bankName}</dd>
              </div>
            </dl>
            <p className="sr-only" aria-live="polite">
              {copied ? 'Account details copied' : ''}
            </p>
            {isSalarySimulationEnabled && <SimulateCreditForm accessToken={accessToken} />}
          </>
        ) : (
          <div>
            <p className="text-sm text-ink-secondary">
              {account?.actionRequired ?? statusCopy(account?.status ?? 'not_issued')}
            </p>
            {(!account || account.status === 'not_issued') && (
              <Link
                href="/kyc"
                onClick={onClose}
                className="mt-3 inline-block text-sm font-medium text-brand hover:underline"
              >
                Complete KYC
              </Link>
            )}
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3 border-t border-border-subtle px-5 py-4">
        <button
          type="button"
          onClick={onLogOut}
          className="h-11 rounded-xl border border-border bg-surface text-sm font-medium text-ink-label hover:bg-surface-subtle"
        >
          Log Out
        </button>
        <Link
          href="/settings"
          onClick={onClose}
          className="flex h-11 items-center justify-center rounded-xl bg-brand text-sm font-medium text-white hover:bg-brand-hover"
        >
          View Profile
        </Link>
      </div>
    </CornerDialog>
  );
}

type IconProps = { size?: number };

const iconProps = (size = 20) => ({
  width: size,
  height: size,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.8,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
});

const CloseIcon = ({ size }: IconProps) => (
  <svg {...iconProps(size)}>
    <path d="M18 6 6 18M6 6l12 12" />
  </svg>
);

const CopyIcon = ({ size }: IconProps) => (
  <svg {...iconProps(size)}>
    <rect x="9" y="9" width="12" height="12" rx="3" />
    <path d="M5 15V6a3 3 0 0 1 3-3h9" />
  </svg>
);

const CheckIcon = ({ size }: IconProps) => (
  <svg {...iconProps(size)}>
    <path d="m5 12 5 5L20 7" />
  </svg>
);
