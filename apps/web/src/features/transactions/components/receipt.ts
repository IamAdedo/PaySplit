import { formatKobo } from '@/lib/money';

import type { TransactionView } from '../transaction.types';
import { formatTxTimestamp, signedAmount } from './transaction-display';

const escapeHtml = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch] ?? ch,
  );

/** Rows shared by the details drawer and the printable receipt. */
export function receiptRows(tx: TransactionView): Array<[string, string]> {
  const rows: Array<[string, string | undefined]> = [
    [
      tx.kind === 'salary' ? 'Source / Sender' : 'Recipient / Destination',
      tx.destinationName ?? tx.title,
    ],
    ['Description', tx.title !== tx.destinationName ? tx.title : undefined],
    ['Destination Type', tx.destinationType],
    ['Category', tx.category],
    ['Timestamp', formatTxTimestamp(tx.occurredAt)],
    ['Fee', tx.fee ? formatKobo(tx.fee) : undefined],
    ['Narration', tx.narration],
    ['Provider Reference', tx.providerReference],
    ['Settlement Reference', `Ref: ${tx.reference}`],
  ];
  return rows.filter((row): row is [string, string] => Boolean(row[1]));
}

/**
 * Opens the receipt in a new window and starts the print dialog, where the user can
 * "Save as PDF". Our API has no receipt-file endpoint, so the PDF is a browser concern.
 * Returns false when a popup blocker stopped the window.
 */
export function printReceipt(tx: TransactionView): boolean {
  const win = window.open('', '_blank', 'width=480,height=720');
  if (!win) return false;

  const rows = receiptRows(tx)
    .map(([label, value]) => `<tr><th>${escapeHtml(label)}</th><td>${escapeHtml(value)}</td></tr>`)
    .join('');

  win.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8" />
<title>PaySplit receipt ${escapeHtml(tx.reference)}</title>
<style>
  body { font-family: Inter, -apple-system, Segoe UI, Roboto, sans-serif; color: #101828; margin: 32px; }
  h1 { font-size: 18px; margin: 0 0 4px; } .muted { color: #667085; font-size: 13px; }
  .amount { text-align: center; margin: 28px 0; } .amount p { margin: 0; }
  .amount strong { display: block; font-size: 32px; margin: 6px 0; }
  .status { display: inline-block; padding: 2px 10px; border-radius: 8px; background: #F2F4F7; font-size: 12px; text-transform: capitalize; }
  table { width: 100%; border-collapse: collapse; font-size: 14px; }
  th, td { padding: 10px 0; border-top: 1px solid #EAECF0; vertical-align: top; }
  th { text-align: left; color: #667085; font-weight: 400; } td { text-align: right; font-weight: 500; word-break: break-all; }
</style></head><body>
  <h1>PaySplit</h1><p class="muted">Transaction receipt</p>
  <div class="amount"><p class="muted">${tx.kind === 'salary' ? 'Total Received Amount' : 'Total Disbursed Amount'}</p>
    <strong>${escapeHtml(signedAmount(tx))}</strong><span class="status">${escapeHtml(tx.status)}</span></div>
  <table>${rows}</table>
  <p class="muted" style="margin-top:24px">Generated ${escapeHtml(new Date().toLocaleString())}</p>
</body></html>`);
  win.document.close();
  win.focus();
  win.print();
  return true;
}
