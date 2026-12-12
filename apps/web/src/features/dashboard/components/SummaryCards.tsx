'use client';

import Link from 'next/link';
import { useState, type ReactNode } from 'react';

import { formatKoboShort } from '@/lib/money';
import { cn } from '@/lib/utils';

import type { DashboardSummary } from '../dashboard.types';
import { formatDay } from '../dashboard-format';
import { ArrowUpIcon, ChevronRightIcon, EyeIcon, EyeOffIcon } from '../dashboard-icons';

const BALANCE_VISIBILITY_KEY = 'paysplit_hide_balance';

function StatCard({
  title,
  href,
  value,
  children,
}: {
  title: string;
  href: string;
  value: ReactNode;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      className="group flex flex-col rounded-3xl bg-[linear-gradient(180deg,#EAF4FF_0%,#F8FBFF_60%,#FFFFFF_100%)] p-5 transition-shadow hover:shadow-md sm:p-6 dark:border dark:border-border-subtle dark:bg-[linear-gradient(180deg,rgba(38,164,255,0.16)_0%,rgba(38,164,255,0.06)_60%,var(--color-surface)_100%)]"
    >
      <span className="flex items-center justify-between text-[15px] text-ink sm:text-base">
        {title}
        <ChevronRightIcon size={20} className="transition-transform group-hover:translate-x-0.5" />
      </span>
      <span className="mt-6 text-[28px] font-semibold tracking-tight text-ink sm:mt-8 sm:text-[32px]">
        {value}
      </span>
      <span className="mt-1.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-sm text-ink-secondary [&>*]:whitespace-nowrap">
        {children}
      </span>
    </Link>
  );
}

function FundStatusPill({ status }: { status: string }) {
  const available = /^(available|ready|funded)$/i.test(status);
  return (
    <span
      className={cn(
        'rounded-full px-2.5 py-0.5 text-xs font-medium capitalize',
        available ? 'bg-success-soft text-success' : 'bg-danger-soft text-danger-strong',
      )}
    >
      {status.replace(/_/g, ' ')}
    </span>
  );
}

interface SummaryCardsProps {
  summary: DashboardSummary | undefined;
  isLoading: boolean;
  onViewAccount: () => void;
}

export function SummaryCards({ summary, isLoading, onViewAccount }: SummaryCardsProps) {
  const [hidden, setHidden] = useState(
    () =>
      typeof window !== 'undefined' && window.localStorage.getItem(BALANCE_VISIBILITY_KEY) === '1',
  );
  const toggleHidden = () =>
    setHidden((prev) => {
      window.localStorage.setItem(BALANCE_VISIBILITY_KEY, prev ? '0' : '1');
      return !prev;
    });

  if (isLoading || !summary) {
    return (
      <div className="grid gap-4 lg:grid-cols-[1.35fr_1fr_1fr_1fr]" aria-busy="true">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-44 animate-pulse rounded-3xl bg-surface-muted" />
        ))}
      </div>
    );
  }

  const { salaryAccount, splitAllocation, wallets, nextSplitRun } = summary;
  // Our salary-account endpoint returns identity only, so balance is null there.
  const balance = salaryAccount?.balance ?? null;
  const nextRunDate = formatDay(nextSplitRun.date);

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-[1.35fr_1fr_1fr_1fr]">
      <div className="flex flex-col justify-center py-2 sm:col-span-2 lg:col-span-1 lg:pr-4">
        <p className="text-base text-ink">Salary Account Balance</p>
        <div className="mt-3 flex items-center gap-4">
          <p
            className="text-[40px] font-bold leading-none tracking-tight text-ink sm:text-5xl"
            aria-live="polite"
          >
            {balance === null ? '—' : hidden ? '₦ • • • • • •' : formatKoboShort(balance)}
          </p>
          {balance !== null && (
            <button
              type="button"
              onClick={toggleHidden}
              aria-label={hidden ? 'Show balance' : 'Hide balance'}
              aria-pressed={hidden}
              className="rounded-lg p-1 text-ink hover:bg-surface-muted"
            >
              {hidden ? <EyeOffIcon /> : <EyeIcon size={28} />}
            </button>
          )}
        </div>
        <p className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-1 text-[15px] text-ink-secondary">
          {salaryAccount?.maskedAccountNumber ? (
            <span>
              {salaryAccount.maskedAccountNumber} {salaryAccount.accountName}
            </span>
          ) : (
            <span>No salary account yet</span>
          )}
          <button
            type="button"
            onClick={onViewAccount}
            className="font-medium text-brand underline underline-offset-2 hover:text-brand-hover"
          >
            View Account Details
          </button>
        </p>
      </div>

      <StatCard
        title="Split Allocation"
        href="/plan"
        value={formatKoboShort(splitAllocation.amount)}
      >
        <span>
          {splitAllocation.activeRules > 0
            ? `${splitAllocation.activeRules} Split${splitAllocation.activeRules === 1 ? '' : 's'} running`
            : 'No set rule'}
        </span>
        <span className="inline-flex items-center gap-1 text-success">
          <ArrowUpIcon />
          {splitAllocation.percentOfSalary != null
            ? `${splitAllocation.percentOfSalary}% of Salary`
            : '-'}
        </span>
      </StatCard>

      <StatCard title="Total in Wallets" href="/wallet" value={formatKoboShort(wallets.total)}>
        {wallets.activeCount > 0 ? (
          <>
            <span>
              {wallets.activeCount} Active wallet{wallets.activeCount === 1 ? '' : 's'}
            </span>
            <span className="text-ink">
              {wallets.withTargetCount} Target wallet{wallets.withTargetCount === 1 ? '' : 's'}
            </span>
          </>
        ) : (
          <>
            <span>Active wallets</span>
            <span className="text-ink">No wallet created</span>
          </>
        )}
      </StatCard>

      <StatCard title="Expected Next Split Run" href="/plan" value={nextRunDate ?? '-'}>
        <span>Fund Status:</span>
        <FundStatusPill status={nextSplitRun.fundStatus || 'unavailable'} />
      </StatCard>
    </div>
  );
}
