'use client';

import { useEffect, useRef, useState } from 'react';

import { formatKoboShort } from '@/lib/money';
import { cn } from '@/lib/utils';

import { parseDay, toIsoDay } from '../dashboard-format';
import { useCashFlowQuery } from '../dashboard.queries';
import type { CashFlowBucket, CashFlowParams } from '../dashboard.types';

/* ------------------------------------------------------------------ ranges */

interface RangePreset {
  id: string;
  label: string;
  params: () => CashFlowParams;
}

const daysAgo = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d;
};

/** Up to 62 days come back as daily buckets, longer ranges as monthly ones. */
const RANGE_PRESETS: RangePreset[] = [
  { id: '9m', label: 'Last 9 months', params: () => ({}) },
  {
    id: 'month',
    label: 'This month',
    params: () => {
      const now = new Date();
      return { from: toIsoDay(new Date(now.getFullYear(), now.getMonth(), 1)), to: toIsoDay(now) };
    },
  },
  {
    id: '30d',
    label: 'Last 30 days',
    params: () => ({ from: toIsoDay(daysAgo(29)), to: toIsoDay(new Date()) }),
  },
  {
    id: '12m',
    label: 'Last 12 months',
    params: () => {
      const now = new Date();
      return {
        from: toIsoDay(new Date(now.getFullYear(), now.getMonth() - 11, 1)),
        to: toIsoDay(now),
      };
    },
  },
];

/** "Dec 01 - Dec 09" (daily) or "Apr 26 - Dec 26" (monthly). */
function rangeLabel(from: string, to: string, granularity: 'month' | 'day'): string {
  const fmt = (value: string) => {
    const date = parseDay(value);
    if (!date) return value;
    return granularity === 'day'
      ? date.toLocaleDateString('en-US', { month: 'short', day: '2-digit' })
      : date.toLocaleDateString('en-US', { month: 'short', year: '2-digit' });
  };
  return `${fmt(from)} - ${fmt(to)}`;
}

/** "Jun 25" for a month bucket, "Dec 05" for a day bucket. */
function axisLabel(period: string, granularity: 'month' | 'day'): string {
  const date = parseDay(period);
  if (!date) return period;
  return granularity === 'day'
    ? date.toLocaleDateString('en-US', { month: 'short', day: '2-digit' })
    : date.toLocaleDateString('en-US', { month: 'short', year: '2-digit' });
}

/** "December 05, 2025" or "December 2025". */
function tooltipLabel(period: string, granularity: 'month' | 'day'): string {
  const date = parseDay(period);
  if (!date) return period;
  return granularity === 'day'
    ? date.toLocaleDateString('en-US', { month: 'long', day: '2-digit', year: 'numeric' })
    : date.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}

/* ------------------------------------------------------------------ scale */

/** ₦65,000 → "₦65k"; keeps the y-axis narrow. Input in kobo. */
function compactNaira(kobo: number): string {
  const naira = kobo / 100;
  const abs = Math.abs(naira);
  const sign = naira < 0 ? '-' : '';
  if (abs >= 1_000_000) return `${sign}₦${+(abs / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `${sign}₦${+(abs / 1_000).toFixed(1)}k`;
  return `${sign}₦${Math.round(abs)}`;
}

/** Rounds the largest bar up to a 1/2/2.5/5 × 10ⁿ step so the three ticks per side are tidy. */
function niceMax(value: number): number {
  if (value <= 0) return 0;
  const step = value / 3;
  const magnitude = 10 ** Math.floor(Math.log10(step));
  const nice = [1, 2, 2.5, 5, 10].find((m) => m * magnitude >= step) ?? 10;
  return nice * magnitude * 3;
}

const percentChange = (current: number, previous: number | undefined) =>
  previous && previous > 0 ? Math.round(((current - previous) / previous) * 1000) / 10 : null;

/* ------------------------------------------------------------------ pieces */

function ChangeChip({ value, invert = false }: { value: number | null; invert?: boolean }) {
  if (value === null || value === 0) return null;
  const up = value > 0;
  const good = invert ? !up : up;
  return (
    <span className={cn('ml-2 text-xs font-medium', good ? 'text-success' : 'text-danger')}>
      {up ? '↑' : '↓'} {Math.abs(value)}%
    </span>
  );
}

function RangeMenu({
  value,
  label,
  onChange,
}: {
  value: string;
  label: string;
  onChange: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="inline-flex h-11 items-center gap-3 rounded-xl border border-border-subtle bg-surface-subtle px-4 text-[15px] text-ink hover:bg-surface-muted"
      >
        {label}
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          aria-hidden="true"
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>
      {open && (
        <ul
          role="listbox"
          className="absolute right-0 z-20 mt-2 w-48 rounded-xl border border-border-subtle bg-surface p-1 shadow-lg"
        >
          {RANGE_PRESETS.map((preset) => (
            <li key={preset.id}>
              <button
                type="button"
                role="option"
                aria-selected={preset.id === value}
                onClick={() => {
                  onChange(preset.id);
                  setOpen(false);
                }}
                className={cn(
                  'w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-surface-subtle',
                  preset.id === value
                    ? 'font-medium text-[#175CD3] dark:text-brand-light'
                    : 'text-ink-label',
                )}
              >
                {preset.label}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ chart */

const TICKS = [3, 2, 1, 0, -1, -2, -3];

export function CashFlowChart({ accessToken }: { accessToken: string }) {
  const [rangeId, setRangeId] = useState(RANGE_PRESETS[0]?.id ?? '9m');
  // Params are computed once per selection so the query key stays stable.
  const [params, setParams] = useState<CashFlowParams>({});
  const query = useCashFlowQuery(accessToken, params);
  const [hovered, setHovered] = useState<number | null>(null);

  const data = query.data;
  const buckets: CashFlowBucket[] = data?.buckets ?? [];
  const granularity = data?.granularity ?? 'month';
  const max = niceMax(Math.max(0, ...buckets.flatMap((b) => [b.toWallets, b.toBeneficiaries])));
  const hasData = max > 0;

  // Highlight the hovered column, else the latest one with any split activity.
  let latest = -1;
  buckets.forEach((b, i) => {
    if (b.toWallets > 0 || b.toBeneficiaries > 0) latest = i;
  });
  const activeIndex = hovered ?? (latest >= 0 ? latest : null);
  const active = activeIndex !== null ? buckets[activeIndex] : undefined;
  const previous = activeIndex !== null && activeIndex > 0 ? buckets[activeIndex - 1] : undefined;

  const mom = data?.monthOverMonth;
  const changePercent = mom?.changePercent ?? null;
  const height = (value: number) => (hasData ? `${(value / max) * 50}%` : '0%');
  const tickLabel = (t: number) =>
    hasData ? compactNaira((max / 3) * t) : `₦${t === 0 ? 0 : t * 20}`;

  return (
    <div className="rounded-3xl border border-border-subtle bg-surface p-4 sm:p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="text-lg text-ink">Salary Allocation &amp; Split Cash Flow</h2>
          <p className="mt-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span className="text-[32px] font-semibold tracking-tight text-ink sm:text-[40px]">
              {formatKoboShort(mom?.current ?? 0)}
            </span>
            {changePercent !== null && (
              <span className="text-sm">
                <span className={changePercent >= 0 ? 'text-success' : 'text-danger'}>
                  {changePercent >= 0 ? '+' : ''}
                  {changePercent}%
                </span>
                <span className="ml-3 text-ink-secondary">from last month</span>
              </span>
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-5">
          <span className="flex items-center gap-4 text-[15px] text-ink">
            <span className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-brand-light" />
              Wallets
            </span>
            <span className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-ink" />
              Beneficiaries
            </span>
          </span>
          <RangeMenu
            value={rangeId}
            label={
              data
                ? rangeLabel(data.from, data.to, granularity)
                : (RANGE_PRESETS.find((p) => p.id === rangeId)?.label ?? '')
            }
            onChange={(id) => {
              setRangeId(id);
              setHovered(null);
              setParams(RANGE_PRESETS.find((p) => p.id === id)?.params() ?? {});
            }}
          />
        </div>
      </div>

      {query.isError && !data ? (
        <div className="flex h-72 flex-col items-center justify-center text-center text-sm text-ink-muted">
          We couldn&apos;t load your cash flow.
          <button
            type="button"
            onClick={() => query.refetch()}
            className="mt-2 font-medium text-brand hover:underline"
          >
            Try again
          </button>
        </div>
      ) : (
        <div
          className={cn(
            'mt-6 flex gap-3',
            query.isFetching && !query.isLoading && 'opacity-70 transition-opacity',
          )}
        >
          {/* y-axis */}
          <div
            className="relative h-72 w-12 shrink-0 text-right text-xs text-ink-secondary sm:h-80"
            aria-hidden="true"
          >
            {TICKS.map((t) => (
              <span
                key={t}
                className="absolute right-0 -translate-y-1/2"
                style={{ top: `${((3 - t) / 6) * 84 + 8}%` }}
              >
                {tickLabel(t)}
              </span>
            ))}
          </div>

          <div className="min-w-0 flex-1 overflow-x-auto">
            <div
              className="relative"
              style={{
                minWidth: `${Math.max(buckets.length, 6) * (granularity === 'day' ? 28 : 56)}px`,
              }}
            >
              <div
                className="relative h-72 border-b border-l border-border-subtle sm:h-80"
                role="img"
                aria-label={
                  hasData
                    ? `Cash flow by ${granularity}: wallets in blue above the line, beneficiaries in black below.`
                    : 'No split activity in this period.'
                }
                onMouseLeave={() => setHovered(null)}
              >
                {/* grid: 8% padding top and bottom, zero line in the middle */}
                {TICKS.map((t) => (
                  <div
                    key={t}
                    aria-hidden="true"
                    className={cn(
                      'absolute inset-x-0 border-t',
                      t === 0 ? 'border-dashed border-ink-secondary' : 'border-surface-muted',
                    )}
                    style={{ top: `${((3 - t) / 6) * 84 + 8}%` }}
                  />
                ))}

                <div className="absolute inset-x-0 bottom-[8%] top-[8%] flex">
                  {buckets.map((bucket, index) => {
                    const isActive = index === activeIndex;
                    return (
                      <div
                        key={bucket.period}
                        className="relative flex-1 border-r border-dashed border-border-subtle last:border-r-0"
                        onMouseEnter={() => setHovered(index)}
                        onFocus={() => setHovered(index)}
                        tabIndex={hasData ? 0 : -1}
                        aria-label={`${tooltipLabel(bucket.period, granularity)}: ${formatKoboShort(bucket.toWallets)} to wallets, ${formatKoboShort(bucket.toBeneficiaries)} to beneficiaries`}
                      >
                        {/* wallets: above the zero line */}
                        {bucket.toWallets > 0 && (
                          <div
                            className={cn(
                              'absolute bottom-1/2 left-[10%] right-[10%] rounded-t-xl border-t-2 border-brand-light transition-colors',
                              isActive
                                ? 'bg-brand-light'
                                : 'bg-[linear-gradient(180deg,#53B1FD26_0%,#53B1FD05_100%)]',
                            )}
                            style={{ height: height(bucket.toWallets) }}
                          />
                        )}
                        {/* beneficiaries: below it */}
                        {bucket.toBeneficiaries > 0 && (
                          <div
                            className={cn(
                              'absolute left-[10%] right-[10%] top-1/2 rounded-b-xl border-b-2 border-ink transition-colors',
                              isActive
                                ? 'bg-ink'
                                : 'bg-[linear-gradient(0deg,#1018281A_0%,#10182803_100%)] dark:bg-[linear-gradient(0deg,#F2F4F726_0%,#F2F4F705_100%)]',
                            )}
                            style={{ height: height(bucket.toBeneficiaries) }}
                          />
                        )}
                        {isActive && hasData && (
                          <>
                            <div
                              aria-hidden="true"
                              className="absolute -bottom-[9%] -top-[9%] right-0 border-r-2 border-dashed border-ink"
                            />
                            <span
                              aria-hidden="true"
                              className="absolute right-0 top-1/2 h-3 w-3 -translate-y-1/2 translate-x-1/2 rounded-full border-2 border-brand-light bg-surface"
                            />
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>

                {active && hasData && activeIndex !== null && (
                  <div
                    role="status"
                    className="pointer-events-none absolute top-[22%] z-10 w-max rounded-xl border border-border-subtle bg-surface px-4 py-3 text-sm shadow-lg"
                    style={
                      activeIndex >= buckets.length / 2
                        ? {
                            right: `${((buckets.length - activeIndex) / buckets.length) * 100}%`,
                            marginRight: 14,
                          }
                        : {
                            left: `${((activeIndex + 1) / buckets.length) * 100}%`,
                            marginLeft: 14,
                          }
                    }
                  >
                    <p className="text-xs text-ink-secondary">
                      {tooltipLabel(active.period, granularity)}
                    </p>
                    <p className="mt-2 flex items-center gap-2 font-medium text-ink">
                      <span className="h-2 w-2 rounded-full bg-brand-light" />+
                      {formatKoboShort(active.toWallets)}
                      <ChangeChip value={percentChange(active.toWallets, previous?.toWallets)} />
                    </p>
                    <p className="mt-1.5 flex items-center gap-2 font-medium text-ink">
                      <span className="h-2 w-2 rounded-full bg-ink" />-
                      {formatKoboShort(active.toBeneficiaries)}
                      <ChangeChip
                        value={percentChange(active.toBeneficiaries, previous?.toBeneficiaries)}
                        invert
                      />
                    </p>
                  </div>
                )}

                {query.isLoading && (
                  <div className="absolute inset-0 flex items-center justify-center">
                    <div className="h-7 w-7 animate-spin rounded-full border-[3px] border-brand border-t-transparent" />
                  </div>
                )}
              </div>

              <div className="flex pt-3" aria-hidden="true">
                {buckets.map((bucket, index) => (
                  <span
                    key={bucket.period}
                    className={cn(
                      'flex-1 truncate text-center text-xs text-ink-secondary sm:text-sm',
                      // Daily ranges: label every few days so the axis stays readable.
                      granularity === 'day' &&
                        buckets.length > 12 &&
                        index % Math.ceil(buckets.length / 10) !== 0 &&
                        'invisible',
                    )}
                  >
                    {axisLabel(bucket.period, granularity)}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
