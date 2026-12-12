import Link from 'next/link';
import type { ReactNode } from 'react';

import { cn } from '@/lib/utils';

import { ChevronLeftIcon, ChevronRightIcon, SearchIcon } from './icons';

/* ------------------------------------------------------------------ page header */

export interface Crumb {
  label: string;
  to?: string;
}

export function PageHeader({ title, crumbs }: { title: string; crumbs: Crumb[] }) {
  return (
    <div className="mb-6">
      <h1 className="text-2xl font-medium tracking-tight text-ink sm:text-[28px]">{title}</h1>
      <nav aria-label="Breadcrumb" className="mt-2">
        <ol className="flex flex-wrap items-center gap-2 text-sm">
          {crumbs.map((crumb, index) => (
            <li key={crumb.label} className="flex items-center gap-2">
              {index > 0 && <span className="text-border">/</span>}
              {crumb.to ? (
                <Link href={crumb.to} className="font-medium text-brand hover:underline">
                  {crumb.label}
                </Link>
              ) : (
                <span aria-current="page" className="text-ink-muted">
                  {crumb.label}
                </span>
              )}
            </li>
          ))}
        </ol>
      </nav>
    </div>
  );
}

/** The large white rounded panel every Destinations screen sits in. */
export function Panel({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <section
      className={cn('rounded-[28px] border border-border-subtle bg-surface p-4 sm:p-6', className)}
    >
      {children}
    </section>
  );
}

/** Grey card that holds a table ("All Wallet Activity", "All Beneficiary"...). */
export function TableCard({
  title,
  actions,
  children,
  footer,
}: {
  title: string;
  actions?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div className="rounded-3xl border border-border-subtle bg-surface-subtle p-2 sm:p-3">
      <div className="flex flex-col gap-3 px-3 py-2 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="text-lg font-medium text-ink sm:text-xl">{title}</h2>
        {actions && (
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">{actions}</div>
        )}
      </div>
      <div className="mt-2 overflow-hidden rounded-2xl border border-border-subtle bg-surface">
        {children}
      </div>
      {footer}
    </div>
  );
}

/* ------------------------------------------------------------------ segmented control */

interface SegmentedControlProps<T extends string> {
  value: T;
  onChange: (value: T) => void;
  options: ReadonlyArray<{ value: T; label: string }>;
  ariaLabel: string;
  className?: string;
}

/** "All / Money in / Money out", "Wallets / Beneficiary" tabs. */
export function SegmentedControl<T extends string>({
  value,
  onChange,
  options,
  ariaLabel,
  className,
}: SegmentedControlProps<T>) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={cn(
        'inline-flex rounded-xl border border-border-subtle bg-surface-muted/70 p-1',
        className,
      )}
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(option.value)}
            className={cn(
              'whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium transition-colors sm:text-[15px]',
              active ? 'bg-surface text-ink shadow-xs' : 'text-ink-label hover:text-ink',
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------ search */

export function SearchField({
  value,
  onChange,
  placeholder = 'Search',
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}) {
  return (
    <label className="relative block w-full sm:w-52">
      <span className="sr-only">{placeholder}</span>
      <SearchIcon
        size={20}
        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted"
      />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="h-10 w-full rounded-xl border border-border-subtle bg-surface pl-10 pr-3 text-[15px] text-ink outline-none placeholder:text-ink-muted focus:border-brand focus:ring-3 focus:ring-brand/15"
      />
    </label>
  );
}

/* ------------------------------------------------------------------ status badge */

const STATUS_STYLES: Record<string, string> = {
  success: 'bg-success-soft text-success',
  successful: 'bg-success-soft text-success',
  completed: 'bg-success-soft text-success',
  active: 'bg-success-soft text-success',
  pending: 'bg-warning-soft text-warning',
  processing: 'bg-warning-soft text-warning',
  retrying: 'bg-warning-soft text-warning',
  paused: 'bg-surface-muted text-ink-secondary',
  failed: 'bg-danger-soft text-danger',
  reversed: 'bg-danger-soft text-danger',
};

export function StatusBadge({ status }: { status: string }) {
  const key = status.toLowerCase();
  return (
    <span
      className={cn(
        'inline-flex rounded-lg px-2 py-1 text-xs font-medium capitalize',
        STATUS_STYLES[key] ?? STATUS_STYLES.paused,
      )}
    >
      {key}
    </span>
  );
}

export function CategoryPill({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex max-w-full truncate rounded-lg border border-border-subtle bg-surface-subtle px-3 py-1 text-sm text-ink">
      {children}
    </span>
  );
}

/* ------------------------------------------------------------------ pagination */

/** 1 2 3 4 5 … 10 — always shows first/last and a window around the current page. */
function pageNumbers(current: number, total: number): Array<number | 'gap'> {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const start = Math.max(2, Math.min(current - 1, total - 5));
  const end = Math.min(total - 1, Math.max(current + 1, 5));
  const pages: Array<number | 'gap'> = [1];
  if (start > 2) pages.push('gap');
  for (let p = start; p <= end; p += 1) pages.push(p);
  if (end < total - 1) pages.push('gap');
  pages.push(total);
  return pages;
}

interface TablePaginationProps {
  page: number;
  totalPages: number;
  shown: number;
  total: number;
  noun?: string;
  onPageChange: (page: number) => void;
}

export function TablePagination({
  page,
  totalPages,
  shown,
  total,
  noun = 'activity entries',
  onPageChange,
}: TablePaginationProps) {
  return (
    <div className="flex flex-col gap-3 px-3 pb-1 pt-4 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-sm text-ink-muted sm:text-[15px]">
        Showing {shown} of {total.toLocaleString()} {noun}
      </p>
      {totalPages > 1 && (
        <nav aria-label="Pagination" className="flex items-center gap-1">
          <button
            type="button"
            aria-label="Previous page"
            disabled={page <= 1}
            onClick={() => onPageChange(page - 1)}
            className="flex h-9 w-9 items-center justify-center rounded-full text-ink-label hover:bg-surface disabled:text-border disabled:hover:bg-transparent"
          >
            <ChevronLeftIcon size={18} />
          </button>
          {pageNumbers(page, totalPages).map((p, index) =>
            p === 'gap' ? (
              <span key={`gap-${index}`} className="w-8 text-center text-sm text-ink-label">
                …
              </span>
            ) : (
              <button
                key={p}
                type="button"
                aria-current={p === page ? 'page' : undefined}
                onClick={() => onPageChange(p)}
                className={cn(
                  'h-9 min-w-9 rounded-full px-2 text-sm font-medium',
                  p === page ? 'bg-ink text-surface' : 'text-ink-label hover:bg-surface',
                )}
              >
                {p}
              </button>
            ),
          )}
          <button
            type="button"
            aria-label="Next page"
            disabled={page >= totalPages}
            onClick={() => onPageChange(page + 1)}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-surface text-ink-label shadow-xs hover:bg-surface-muted disabled:bg-transparent disabled:text-border disabled:shadow-none"
          >
            <ChevronRightIcon size={18} />
          </button>
        </nav>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ states */

export function LoadingRows({ rows = 5, columns }: { rows?: number; columns: number }) {
  return (
    <>
      {Array.from({ length: rows }, (_, r) => (
        <tr key={r} className="border-t border-border-subtle first:border-t-0">
          {Array.from({ length: columns }, (_, c) => (
            <td key={c} className="px-4 py-5">
              <div className="h-4 w-full max-w-36 animate-pulse rounded bg-surface-muted" />
            </td>
          ))}
        </tr>
      ))}
    </>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
      <p className="text-base font-medium text-ink">{title}</p>
      {description && <p className="mt-1 max-w-sm text-sm text-ink-muted">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Spinner({ className }: { className?: string }) {
  return (
    <div className={cn('flex items-center justify-center py-16', className)}>
      <div className="h-7 w-7 animate-spin rounded-full border-3 border-brand border-t-transparent" />
    </div>
  );
}
