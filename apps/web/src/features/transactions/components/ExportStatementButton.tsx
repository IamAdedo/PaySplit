'use client';

import { ApiError } from '@/lib/api';
import { cn } from '@/lib/utils';
import { useAccessToken } from '@/lib/use-access-token';

import { useExportTransactionsMutation } from '../transactions.queries';
import type { TransactionFilters } from '../transaction.types';
import { ExportIcon } from './icons';

interface ExportStatementButtonProps {
  filters?: TransactionFilters;
  /** primary: "Export Statement CSV" on Transactions. hero: outlined "Export" on the dark dashboard banner. */
  variant?: 'primary' | 'hero';
  className?: string;
}

function exportErrorMessage(error: unknown): string {
  if (error instanceof ApiError && error.status === 429) {
    return 'You can export 5 statements a minute. Try again shortly.';
  }
  return "Couldn't export your statement. Please try again.";
}

export function ExportStatementButton({
  filters = {},
  variant = 'primary',
  className,
}: ExportStatementButtonProps) {
  const accessToken = useAccessToken();
  const exportCsv = useExportTransactionsMutation(accessToken);
  const hero = variant === 'hero';

  return (
    <div className={cn('flex flex-col items-stretch gap-1.5 sm:items-end', className)}>
      <button
        type="button"
        onClick={() => exportCsv.mutate(filters)}
        disabled={exportCsv.isPending}
        className={cn(
          'inline-flex items-center justify-center gap-2 rounded-xl font-medium transition-colors disabled:cursor-wait disabled:opacity-70',
          hero
            ? 'h-12 border border-white/25 bg-white/5 px-6 text-[15px] text-white backdrop-blur-sm hover:bg-white/10'
            : 'h-11 bg-brand px-5 text-sm text-white shadow-xs hover:bg-brand-hover',
        )}
      >
        {!hero && <ExportIcon />}
        {exportCsv.isPending ? 'Preparing…' : hero ? 'Export' : 'Export Statement CSV'}
        {hero && <ExportIcon size={18} />}
      </button>
      {exportCsv.isError && (
        <p role="alert" className={cn('text-xs', hero ? 'text-[#FDA29B]' : 'text-danger-strong')}>
          {exportErrorMessage(exportCsv.error)}
        </p>
      )}
    </div>
  );
}
