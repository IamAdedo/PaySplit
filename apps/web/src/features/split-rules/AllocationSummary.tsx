import { formatKoboShort } from '@/lib/money';

import type { SplitRulesSummary } from './split-rule.types';

/** Our API returns no accent colours; give segments the design's blues and black in rule order. */
const FALLBACK_COLORS = [
  '#53B1FD',
  '#5FE9F0',
  '#101828',
  '#1D3B5C',
  '#1E3A8A',
  '#84CAFF',
  '#7A5AF8',
  '#15B79E',
];
const REMAINDER_COLOR = '#E4E7EC';

/** Thin diagonal hatching over each segment, as in the design. */
const HATCH =
  'repeating-linear-gradient(135deg, rgba(255,255,255,0.18) 0 2px, transparent 2px 7px)';

interface AllocationSummaryProps {
  summary: SplitRulesSummary | undefined;
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
}

export function AllocationSummary({
  summary,
  isLoading,
  isError,
  onRetry,
}: AllocationSummaryProps) {
  if (isLoading) {
    return <div className="h-[220px] animate-pulse rounded-3xl bg-brand-soft" aria-busy="true" />;
  }
  if (isError || !summary) {
    return (
      <div className="rounded-3xl bg-brand-soft px-6 py-10 text-center text-sm text-ink-secondary">
        We couldn't load your allocation summary.{' '}
        <button type="button" onClick={onRetry} className="font-medium text-brand hover:underline">
          Try again
        </button>
      </div>
    );
  }

  const base = Math.max(summary.baselineSalary, summary.totalAllocated, 1);
  const segments = summary.segments
    .filter((s) => s.amount > 0)
    .map((s, i) => ({
      ...s,
      fill: s.color ?? FALLBACK_COLORS[i % FALLBACK_COLORS.length] ?? '#53B1FD',
    }));
  const remainder = Math.max(0, summary.remainder);
  const percent = summary.allocatedPercent ?? Math.round((summary.totalAllocated / base) * 100);

  return (
    <section className="rounded-3xl bg-[linear-gradient(180deg,#EAF4FF_0%,#F5FAFF_60%,#FFFFFF_100%)] p-5 dark:border dark:border-border-subtle dark:bg-[linear-gradient(180deg,rgba(38,164,255,0.16)_0%,rgba(38,164,255,0.06)_60%,var(--color-surface)_100%)] sm:p-7">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-sm text-ink-secondary">Monthly Salary Baseline</p>
          <p className="mt-1 text-3xl font-medium tracking-tight text-ink sm:text-[32px]">
            {summary.baselineSalary > 0 ? formatKoboShort(summary.baselineSalary) : 'Not set'}
          </p>
        </div>
        <dl className="flex gap-8 sm:text-right">
          <div>
            <dt className="text-sm text-ink-secondary">Total Allocated</dt>
            <dd className="mt-1 text-xl font-medium text-ink">
              {formatKoboShort(summary.totalAllocated)}
            </dd>
          </div>
          <div>
            <dt className="text-sm text-ink-secondary">Spend Account Remainder</dt>
            <dd className="mt-1 text-xl font-medium text-success">{formatKoboShort(remainder)}</dd>
          </div>
        </dl>
      </div>

      <div className="mt-8 flex flex-wrap items-center justify-between gap-2 text-[15px]">
        <p className="text-ink-secondary">
          Allocation Progress: <span className="font-medium text-ink">{percent}% of Salary</span>
        </p>
        <p className="text-ink-secondary">{formatKoboShort(remainder)} unallocated</p>
      </div>

      <div
        className="mt-3 flex h-6 w-full overflow-hidden rounded-md bg-surface-muted"
        role="img"
        aria-label={`${percent}% of salary allocated across ${segments.length} rule${segments.length === 1 ? '' : 's'}; ${formatKoboShort(remainder)} unallocated.`}
      >
        {segments.map((s) => (
          <div
            key={s.ruleId}
            title={`${s.name} → ${s.destinationName}: ${formatKoboShort(s.amount)} (${s.percent}%)`}
            className="h-full"
            style={{
              width: `${(s.amount / base) * 100}%`,
              backgroundColor: s.fill,
              backgroundImage: HATCH,
            }}
          />
        ))}
      </div>

      {summary.overAllocated && (
        <p
          role="alert"
          className="mt-3 rounded-xl border border-[#FEDF89] bg-warning-soft px-3.5 py-2.5 text-sm text-warning"
        >
          Your rules add up to more than your monthly salary. Lower-priority rules will be skipped
          when funds run out.
        </p>
      )}

      <ul className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-[15px] text-ink">
        {segments.map((s) => (
          <li key={s.ruleId} className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: s.fill }} />
            {s.destinationName}
          </li>
        ))}
        <li className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: REMAINDER_COLOR }} />
          Spend Balance
        </li>
      </ul>
    </section>
  );
}
