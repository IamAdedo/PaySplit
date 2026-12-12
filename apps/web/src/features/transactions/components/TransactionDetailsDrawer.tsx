'use client';

import { useId, useRef, useState } from 'react';

import { useDialog } from '@/lib/use-dialog';
import { formatKoboShort } from '@/lib/money';
import { useAccessToken } from '@/lib/use-access-token';

import { StatusBadge } from '@/features/destinations/components/controls';
import { CloseIcon } from '@/features/destinations/components/icons';

import { useTransactionQuery } from '../transactions.queries';
import type { TransactionView } from '../transaction.types';
import { ExportIcon } from './icons';
import { printReceipt, receiptRows } from './receipt';

interface TransactionDetailsDrawerProps {
  /** The row that was clicked: shown at once, then replaced by GET /transactions/:id. */
  transaction: TransactionView;
  onClose: () => void;
}

/** Right-hand "Transaction Details" sheet with the receipt export. */
export function TransactionDetailsDrawer({ transaction, onClose }: TransactionDetailsDrawerProps) {
  const titleId = useId();
  const accessToken = useAccessToken();
  const detailQuery = useTransactionQuery(accessToken, transaction.id);
  const tx = detailQuery.data ?? transaction;
  const [popupBlocked, setPopupBlocked] = useState(false);

  const panelRef = useRef<HTMLElement>(null);
  useDialog(panelRef, { onClose });

  return (
    <div
      className="fixed inset-0 z-50 flex animate-overlay-in justify-end bg-overlay/40 backdrop-blur-[3px]"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <aside
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="flex h-full w-full max-w-[440px] animate-drawer-in flex-col bg-surface shadow-2xl outline-none sm:h-auto sm:max-h-full sm:self-start"
      >
        <div className="flex items-center justify-between px-6 py-5">
          <h2 id={titleId} className="text-lg font-medium text-ink">
            Transaction Details
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-11 w-11 items-center justify-center rounded-lg text-ink-secondary hover:bg-surface-muted"
          >
            <CloseIcon size={20} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto bg-surface-subtle px-4 py-4">
          <div className="rounded-xl bg-surface">
            <div className="px-6 py-7 text-center">
              <p className="text-sm text-ink-secondary">
                {tx.kind === 'salary' ? 'Total Received Amount' : 'Total Disbursed Amount'}
              </p>
              <p className="mt-1 text-[32px] font-semibold tracking-tight text-ink">
                {formatKoboShort(tx.amount)}
              </p>
              <div className="mt-2 flex justify-center">
                <StatusBadge status={tx.status} />
              </div>
              {tx.failureReason && tx.status !== 'success' && (
                <p className="mx-auto mt-3 max-w-xs text-sm text-danger-strong">
                  {tx.failureReason}
                </p>
              )}
            </div>

            <dl className="space-y-4 border-t border-border-subtle px-6 py-6 text-sm">
              {receiptRows(tx).map(([label, value]) => (
                <div key={label} className="flex items-start justify-between gap-6">
                  <dt className="shrink-0 text-ink-secondary">{label}</dt>
                  <dd className="text-right font-medium break-all text-ink">{value}</dd>
                </div>
              ))}
            </dl>
          </div>
          {detailQuery.isError && (
            <p className="mt-3 px-2 text-xs text-ink-muted">
              Showing the summary from the list; full details couldn't be loaded.
            </p>
          )}
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-border-subtle px-6 py-4">
          {popupBlocked && (
            <p className="mr-auto text-xs text-danger-strong">
              Allow pop-ups to export the receipt.
            </p>
          )}
          <button
            type="button"
            onClick={() => setPopupBlocked(!printReceipt(tx))}
            className="inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-ink hover:bg-surface-muted"
          >
            <ExportIcon /> Export
          </button>
        </div>
      </aside>
    </div>
  );
}
