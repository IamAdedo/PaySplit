'use client';

import Link from 'next/link';
import { useId } from 'react';
import type { ChangeEvent, ReactNode } from 'react';

import { cn } from '@/lib/utils';

/**
 * Shared admin board pieces, adapted from the reference admin-ui: the page title
 * with breadcrumbs, the soft-blue stat card, the white panel with a search box,
 * status pills and the table/date helpers every admin screen reuses.
 */

const TZ = 'Africa/Lagos';
const dateFormatter = new Intl.DateTimeFormat('en-GB', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  timeZone: TZ,
});
const dateTimeFormatter = new Intl.DateTimeFormat('en-GB', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
  timeZone: TZ,
});

/** "03 Feb 2026" or "03 Feb 2026, 11:30" in the product timezone; "—" for bad input. */
export function formatDate(value: string | Date, withTime = false): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return (withTime ? dateTimeFormatter : dateFormatter).format(date);
}

/** "failed_retryable" → "Failed retryable". */
export function humanizeStatus(status: string): string {
  const words = status.replace(/_/g, ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export type StatusTone = 'ok' | 'bad' | 'warn' | 'muted';

const OK_STATUSES = new Set(['success', 'completed', 'verified', 'active', 'paid', 'refunded']);
const BAD_STATUSES = new Set(['failed', 'failed_permanent', 'rejected', 'canceled', 'reversed']);
const WARN_STATUSES = new Set([
  'pending',
  'processing',
  'queued',
  'submitted',
  'failed_retryable',
  'paused_by_admin',
  'in_review',
  'refund_due',
  'completed_with_issues',
]);

export function statusTone(status: string): StatusTone {
  if (OK_STATUSES.has(status)) return 'ok';
  if (BAD_STATUSES.has(status)) return 'bad';
  if (WARN_STATUSES.has(status)) return 'warn';
  return 'muted';
}

export function AdminTitle({
  title,
  crumbs,
}: {
  title: string;
  crumbs: Array<{ label: string; href?: string }>;
}) {
  return (
    <div className="flex flex-col gap-2 px-1 py-5">
      <h1 className="text-2xl font-medium text-ink">{title}</h1>
      <nav aria-label="Breadcrumb" className="flex flex-wrap gap-2 text-sm">
        {crumbs.map((crumb, index) => (
          <span key={crumb.label} className="flex gap-2">
            {index > 0 && <span className="text-ink-faint">/</span>}
            {crumb.href ? (
              <Link href={crumb.href} className="text-brand hover:underline">
                {crumb.label}
              </Link>
            ) : (
              <span aria-current="page" className="text-ink-muted">
                {crumb.label}
              </span>
            )}
          </span>
        ))}
      </nav>
    </div>
  );
}

export function StatCard({
  label,
  value,
  sub,
  href,
  extra,
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  href?: string;
  extra?: ReactNode;
}) {
  const body = (
    <div className="flex h-full min-h-[150px] flex-col rounded-2xl bg-gradient-to-b from-brand-soft to-transparent p-5">
      <p className="flex items-center justify-between text-base text-ink">{label}</p>
      <p className="mt-auto text-3xl font-medium tabular-nums text-ink">{value}</p>
      <p className="flex items-center justify-between gap-2 text-sm text-ink-secondary">
        <span>{sub}</span>
        {extra}
      </p>
    </div>
  );
  return href ? (
    <Link href={href} className="block rounded-2xl transition-shadow hover:shadow-sm">
      {body}
    </Link>
  ) : (
    body
  );
}

export function Panel({
  title,
  search,
  onSearch,
  right,
  children,
  footer,
}: {
  title: string;
  search?: string;
  onSearch?: (value: string) => void;
  right?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <section className="rounded-3xl border border-border-subtle bg-surface-subtle p-2">
      <div className="flex flex-wrap items-center gap-3 px-4 py-2">
        <h2 className="mr-auto text-lg font-medium text-ink">{title}</h2>
        {onSearch && (
          <label className="flex h-10 items-center gap-2 rounded-[10px] border border-border-subtle bg-surface px-3">
            <span aria-hidden="true" className="text-ink-muted">
              ⌕
            </span>
            <input
              aria-label={`Search ${title}`}
              value={search}
              onChange={(event) => onSearch(event.target.value)}
              placeholder="Search"
              className="w-[120px] bg-transparent text-sm text-ink outline-none placeholder:text-ink-muted"
            />
          </label>
        )}
        {right}
      </div>
      <div className="overflow-x-auto rounded-2xl border border-border-subtle bg-surface">
        {children}
      </div>
      {footer && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-3 text-sm text-ink-secondary">
          {footer}
        </div>
      )}
    </section>
  );
}

export function Segment<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: Array<[T, string]>;
  onChange: (value: T) => void;
  label: string;
}) {
  return (
    <div
      role="tablist"
      aria-label={label}
      className="flex rounded-[10px] border border-border-subtle bg-surface p-[3px]"
    >
      {options.map(([key, text]) => (
        <button
          key={key}
          type="button"
          role="tab"
          aria-selected={value === key}
          onClick={() => onChange(key)}
          className={cn(
            'h-[34px] rounded-lg px-3 text-sm',
            value === key
              ? 'bg-surface-muted font-medium text-ink'
              : 'text-ink-label hover:text-ink',
          )}
        >
          {text}
        </button>
      ))}
    </div>
  );
}

export function Pill({ tone, children }: { tone: StatusTone; children: ReactNode }) {
  const tones: Record<StatusTone, string> = {
    ok: 'bg-success-soft text-success',
    bad: 'bg-danger-soft text-danger',
    warn: 'bg-warning-soft text-warning',
    muted: 'bg-surface-muted text-ink-secondary',
  };
  return (
    <span className={cn('inline-flex rounded-md px-1.5 py-0.5 text-xs', tones[tone])}>
      {children}
    </span>
  );
}

export function StatusPill({ status }: { status: string }) {
  return <Pill tone={statusTone(status)}>{humanizeStatus(status)}</Pill>;
}

export function KycText({ status }: { status: string }) {
  const map: Record<string, { label: string; className: string }> = {
    verified: { label: 'Verified', className: 'text-success' },
    in_review: { label: 'Pending review', className: 'text-warning' },
    failed: { label: 'Failed', className: 'text-danger' },
    unverified: { label: 'Unverified', className: 'text-ink-muted' },
  };
  const entry = map[status] ?? {
    label: humanizeStatus(status),
    className: 'text-ink-muted',
  };
  return <span className={entry.className}>{entry.label}</span>;
}

export function AdminSelect({
  label,
  value,
  onChange,
  children,
  className,
}: {
  label: string;
  value: string;
  onChange: (event: ChangeEvent<HTMLSelectElement>) => void;
  children: ReactNode;
  className?: string;
}) {
  const id = useId();
  return (
    <div className={cn('space-y-1.5', className)}>
      <label htmlFor={id} className="block text-sm font-medium text-ink-label">
        {label}
      </label>
      <select
        id={id}
        value={value}
        onChange={onChange}
        className="h-10 w-full rounded-md border border-border bg-surface px-3 text-sm text-ink outline-none focus:border-brand"
      >
        {children}
      </select>
    </div>
  );
}

export function LoadError({ message, retry }: { message: string; retry?: () => void }) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-danger-border bg-danger-soft px-4 py-3 text-sm text-danger-strong"
    >
      <span>{message}</span>
      {retry ? (
        <button type="button" onClick={retry} className="font-medium underline">
          Try again
        </button>
      ) : null}
    </div>
  );
}

export function Empty({ title, body }: { title: string; body?: string }) {
  return (
    <div className="px-6 py-12 text-center">
      <p className="text-sm font-medium text-ink">{title}</p>
      {body ? <p className="mt-1 text-sm text-ink-muted">{body}</p> : null}
    </div>
  );
}

export function Pagination({
  page,
  totalPages,
  total,
  noun,
  onPage,
}: {
  page: number;
  totalPages: number;
  total: number;
  noun: string;
  onPage: (page: number) => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <span>
        Page {page} of {totalPages} · {total} {noun}
      </span>
      {totalPages > 1 && (
        <nav aria-label="Pagination" className="flex items-center gap-2">
          <button
            type="button"
            aria-label="Previous page"
            disabled={page <= 1}
            onClick={() => onPage(page - 1)}
            className="rounded-md border border-border-subtle px-2 py-1 disabled:opacity-40"
          >
            Previous
          </button>
          <button
            type="button"
            aria-label="Next page"
            disabled={page >= totalPages}
            onClick={() => onPage(page + 1)}
            className="rounded-md border border-border-subtle px-2 py-1 disabled:opacity-40"
          >
            Next
          </button>
        </nav>
      )}
    </div>
  );
}

export const th = 'whitespace-nowrap px-3 py-3.5 text-left text-[13px] font-normal text-ink-label';
export const td = 'whitespace-nowrap border-t border-border-subtle px-3 py-3 text-sm text-ink';
