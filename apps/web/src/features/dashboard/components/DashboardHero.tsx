'use client';

import { useRouter } from 'next/navigation';

import { ApiError } from '@/lib/api';

import { greeting, heroDate } from '../dashboard-format';
import { ExportIcon, PlusIcon } from '../dashboard-icons';
import { NotificationStack, type NotificationSlide } from './NotificationStack';

const MAX_SLIDES = 3;

function exportErrorMessage(error: unknown): string {
  if (error instanceof ApiError && error.status === 429) {
    return 'You can export 5 statements a minute. Try again shortly.';
  }
  // Blob responses carry no readable message, so keep this generic.
  return "Couldn't export your statement. Please try again.";
}

/** The reference reads these from /notifications; this API has no such controller. */
export interface DashboardNotification {
  id: string;
  text: string;
  href?: string;
}

interface DashboardHeroProps {
  firstName: string;
  /** Shown when there are no notifications yet. */
  fallbackMessage: string;
  notifications: DashboardNotification[];
  onCreateWallet: () => void;
  onExport: () => void;
  exporting?: boolean;
  exportError?: unknown;
}

export function DashboardHero({
  firstName,
  fallbackMessage,
  notifications,
  onCreateWallet,
  onExport,
  exporting = false,
  exportError,
}: DashboardHeroProps) {
  const router = useRouter();
  const [weekday, date] = heroDate();

  const slides: NotificationSlide[] =
    notifications.length > 0
      ? notifications.slice(0, MAX_SLIDES).map((notification) => {
          const href = notification.href;
          return {
            id: notification.id,
            text: notification.text,
            onView: href ? () => router.push(href) : undefined,
          };
        })
      : [{ id: 'welcome', text: fallbackMessage }];

  return (
    <section className="relative overflow-hidden bg-surface-dark text-white">
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-[radial-gradient(60%_90%_at_10%_100%,#0B2440_0%,transparent_70%),radial-gradient(50%_80%_at_55%_40%,#0A1C33_0%,transparent_70%),linear-gradient(180deg,#000_0%,#071322_100%)]"
      />
      <div className="relative mx-auto grid max-w-7xl gap-8 px-4 pb-8 pt-10 sm:px-6 lg:grid-cols-[minmax(0,1.25fr)_auto_minmax(0,1fr)] lg:items-end lg:px-8 lg:pb-7 lg:pt-24">
        <div className="order-2 lg:order-1">
          <h1 className="text-3xl font-normal tracking-tight sm:text-[40px] sm:leading-tight lg:text-[32px] xl:text-[36px]">
            {greeting()}, {firstName}!
          </h1>
          <p className="mt-1 text-[15px] text-white/70">
            <span className="font-semibold text-white">{weekday},</span> {date}
          </p>
        </div>

        {/*
          Notification carousel. The cards behind peek out ~30% to the right and ~55% below the
          front card; the margins keep that space clear (the hero's overflow-hidden crops the bottom).
        */}
        <div className="order-1 mb-28 w-full max-w-[340px] sm:mr-24 lg:order-2 lg:mb-0 lg:w-[340px]">
          <NotificationStack slides={slides} />
        </div>

        <div className="order-3 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-end">
          <div className="flex flex-col items-stretch gap-1.5 sm:items-end">
            <button
              type="button"
              onClick={onExport}
              disabled={exporting}
              className="inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-white/25 bg-white/5 px-6 text-[15px] font-medium text-white backdrop-blur-sm transition-colors hover:bg-white/10 disabled:cursor-wait disabled:opacity-70"
            >
              {exporting ? 'Preparing…' : 'Export'}
              <ExportIcon size={18} />
            </button>
            {exportError ? (
              <p role="alert" className="text-xs text-[#FDA29B]">
                {exportErrorMessage(exportError)}
              </p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onCreateWallet}
            className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-brand-light px-6 text-[15px] font-medium text-white hover:bg-brand-light-hover"
          >
            <PlusIcon size={18} /> Create Wallet
          </button>
        </div>
      </div>
    </section>
  );
}
