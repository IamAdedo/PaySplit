'use client';

import Link from 'next/link';

import { CornerDialog } from '@/components/ui/corner-dialog';
import { cn } from '@/lib/utils';

import { ArrowRightIcon, CheckIcon } from '../dashboard-icons';
import type { OnboardingView } from './onboarding-view';

const PersonIcon = () => (
  <svg
    width="22"
    height="22"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    aria-hidden="true"
  >
    <circle cx="12" cy="8" r="4" />
    <path d="M4 21a8 8 0 0 1 16 0" />
  </svg>
);

export function OnboardingBanner({ onOpen }: { onOpen: () => void }) {
  return (
    <div className="flex flex-col gap-4 rounded-2xl border border-[#B2DDFF] bg-[linear-gradient(90deg,#F5FAFF_0%,#FFFFFF_100%)] p-4 dark:border-brand/30 dark:bg-[linear-gradient(90deg,rgba(38,164,255,0.14)_0%,var(--color-surface)_100%)] sm:flex-row sm:items-center sm:justify-between sm:px-6">
      <div className="flex items-center gap-4">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#D1E9FF] text-brand-light-hover">
          <PersonIcon />
        </span>
        <div>
          <p className="text-[15px] font-medium text-[#175CD3] dark:text-brand-light">
            Complete Onboarding
          </p>
          <p className="text-sm text-ink-secondary">
            Verify your account to unlock splitting and get a dedicated account number
          </p>
        </div>
      </div>
      <button
        type="button"
        onClick={onOpen}
        className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-brand-light px-5 text-sm font-medium text-white hover:bg-brand-light-hover"
      >
        Complete Onboarding <ArrowRightIcon size={16} />
      </button>
    </div>
  );
}

function ProgressRing({ percent }: { percent: number }) {
  const r = 26;
  const c = 2 * Math.PI * r;
  const clamped = Math.min(100, Math.max(0, percent));
  return (
    <div className="relative h-[72px] w-[72px] shrink-0">
      <svg viewBox="0 0 64 64" className="h-full w-full -rotate-90" aria-hidden="true">
        <circle cx="32" cy="32" r={r} fill="#EFF8FF" stroke="#EFF8FF" strokeWidth="10" />
        <circle
          cx="32"
          cy="32"
          r={r}
          fill="none"
          stroke="#53B1FD"
          strokeWidth="10"
          strokeDasharray={`${(clamped / 100) * c} ${c}`}
        />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center text-sm font-semibold text-ink">
        {clamped}%
      </span>
    </div>
  );
}

interface StepProps {
  title: string;
  description: string;
  done: boolean;
  /** Shown instead of "Start" when the step can't be started yet (e.g. KYC in review). */
  pendingLabel?: string;
  action?: { to: string } | { onClick: () => void };
}

function Step({ title, description, done, pendingLabel, action }: StepProps) {
  const startClass =
    'rounded-lg bg-brand-light px-3 py-1.5 text-xs font-medium text-white hover:bg-brand-light-hover';
  return (
    <li className="flex items-center justify-between gap-3 rounded-xl border border-border-subtle bg-surface px-4 py-3.5">
      <div className="min-w-0">
        <p className="text-sm font-medium text-ink">{title}</p>
        <p className="text-xs text-ink-muted">{description}</p>
      </div>
      {done ? (
        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-surface-muted px-2.5 py-1 text-xs font-medium text-ink-secondary">
          <span className="flex h-3.5 w-3.5 items-center justify-center rounded-full bg-[#12B76A] text-white">
            <CheckIcon size={10} />
          </span>
          Done
        </span>
      ) : pendingLabel ? (
        <span className="shrink-0 rounded-full bg-warning-soft px-2.5 py-1 text-xs font-medium text-warning">
          {pendingLabel}
        </span>
      ) : action && 'to' in action ? (
        <Link href={action.to} className={cn(startClass, 'shrink-0')}>
          Start
        </Link>
      ) : action ? (
        <button type="button" onClick={action.onClick} className={cn(startClass, 'shrink-0')}>
          Start
        </button>
      ) : null}
    </li>
  );
}

const KYC_IN_REVIEW = /pending|review|submitted|processing/i;

interface OnboardingChecklistDialogProps {
  view: OnboardingView;
  onClose: () => void;
  onStartSetup: () => void;
}

export function OnboardingChecklistDialog({
  view,
  onClose,
  onStartSetup,
}: OnboardingChecklistDialogProps) {
  return (
    <CornerDialog label="Complete Onboarding" onClose={onClose} className="bg-surface-subtle">
      <p className="px-5 pb-3 pt-4 text-sm font-medium text-ink-label">Complete Onboarding</p>
      <div className="mx-2 mb-2 rounded-2xl bg-surface">
        <div className="flex items-center justify-between gap-4 px-4 py-4">
          <div>
            <h2 className="text-xl font-semibold leading-tight text-ink">
              Complete your account setup
            </h2>
            <p className="mt-1.5 text-xs text-ink-secondary">
              Verify your account to upgrade to a Tier 2. Unlock splitting and get a dedicated
              account number
            </p>
          </div>
          <ProgressRing percent={view.percent} />
        </div>
        <ul className="space-y-2 border-t border-border-subtle p-3">
          <Step
            title="Signup Account"
            description="Create your Paysplit account"
            done={view.signupDone}
          />
          <Step
            title="Complete KYC"
            description="Verify using a government-issued ID"
            done={view.kycDone}
            pendingLabel={KYC_IN_REVIEW.test(view.kycStatus) ? 'In review' : undefined}
            action={{ to: '/kyc' }}
          />
          <Step
            title="Setup Checklist"
            description="Add salary source and set your first rule."
            done={view.setupDone}
            action={{ onClick: onStartSetup }}
          />
        </ul>
      </div>
    </CornerDialog>
  );
}
