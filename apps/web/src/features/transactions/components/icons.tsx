import { cn } from '@/lib/utils';

import { MoveMoneyIcon } from '@/features/destinations/components/icons';

import type { TransactionView } from '../transaction.types';
import { KIND_TONE } from './transaction-display';

/** Share/upload glyph used by "Export", "Export Statement CSV" and the receipt button. */
export const ExportIcon = ({ size = 16 }: { size?: number }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M12 15V3M7 8l5-5 5 5" />
    <path d="M5 13v5a3 3 0 0 0 3 3h8a3 3 0 0 0 3-3v-5" />
  </svg>
);

export function TransactionKindIcon({
  tx,
  className,
}: {
  tx: TransactionView;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'flex h-6 w-6 shrink-0 items-center justify-center rounded-md',
        KIND_TONE[tx.kind].chip,
        className,
      )}
    >
      <MoveMoneyIcon size={14} />
    </span>
  );
}
