import Link from 'next/link';

import { formatKoboShort } from '@/lib/money';
import { cn } from '@/lib/utils';

import { GoalProgressBar } from '@/features/destinations/components/GoalProgressBar';
import {
  ArrowRightIcon,
  BookIcon,
  HomeIcon,
  PlaneIcon,
  PocketIcon,
  PulseIcon,
  WalletIcon,
} from '@/features/destinations/components/icons';
import { formatShortDate } from '@/features/destinations/types/ledger-entry';

import { ACCENT_COLOR_HEX } from '../wallets.types';
import type { WalletView } from '../wallets.types';

const CATEGORY_ICONS: Array<[RegExp, typeof WalletIcon]> = [
  [/vacation|travel|trip|holiday/i, PlaneIcon],
  [/emergenc|health|medical/i, PulseIcon],
  [/invest|wealth|saving/i, PocketIcon],
  [/rent|house|home|housing/i, HomeIcon],
  [/school|educat|fees/i, BookIcon],
];

export function CategoryIcon({
  wallet,
  size = 36,
  className,
}: {
  wallet: WalletView;
  size?: number;
  className?: string;
}) {
  const key = `${wallet.category} ${wallet.categoryName} ${wallet.name}`;
  const Icon = CATEGORY_ICONS.find(([pattern]) => pattern.test(key))?.[1] ?? WalletIcon;
  return (
    <span
      className={cn(
        'flex h-[60px] w-[60px] shrink-0 items-center justify-center rounded-xl text-white',
        className,
      )}
      style={{ backgroundColor: ACCENT_COLOR_HEX[wallet.accentColor] }}
    >
      <Icon size={size} />
    </span>
  );
}

export function WalletCard({ wallet }: { wallet: WalletView }) {
  const accent = ACCENT_COLOR_HEX[wallet.accentColor];
  return (
    <article
      className="flex flex-col rounded-3xl p-5 sm:p-7"
      style={{
        background: `linear-gradient(180deg, ${accent}1F 0%, ${accent}0A 55%, #ffffff00 100%)`,
      }}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <CategoryIcon wallet={wallet} />
          <div className="min-w-0">
            <h3 className="truncate text-lg font-medium text-ink">{wallet.name}</h3>
            <p className="truncate text-sm text-ink-secondary">{wallet.categoryName}</p>
          </div>
        </div>
        <p className="shrink-0 text-2xl font-medium tracking-tight text-ink sm:text-[28px]">
          {formatKoboShort(wallet.balance)}
        </p>
      </div>

      <div className="mt-10 min-h-[68px]">
        {wallet.targetAmount !== null && wallet.progressPercent !== null ? (
          <GoalProgressBar percent={wallet.progressPercent} targetAmount={wallet.targetAmount} />
        ) : (
          <p className="pt-2 text-sm text-ink-muted">
            No target set — this wallet collects without a goal.
          </p>
        )}
      </div>

      <div className="mt-8 flex items-center justify-between border-t border-dashed border-border pt-5 text-[15px]">
        <p className="text-ink-muted">
          Created: <span className="ml-1.5">{formatShortDate(wallet.createdAt)}</span>
        </p>
        <Link
          href={`/wallet/${wallet.id}`}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-ink hover:underline"
        >
          View wallet <ArrowRightIcon size={16} />
        </Link>
      </div>
    </article>
  );
}
