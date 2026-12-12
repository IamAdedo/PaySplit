'use client';

import Link from 'next/link';

import { formatKoboShort } from '@/lib/money';

import type { DashboardSummary } from '../dashboard.types';
import { ChevronRightIcon } from '../dashboard-icons';

const R = 92;
const C = 2 * Math.PI * R;
/** Small gap between arcs, as in the design. */
const GAP = 6;

interface Arc {
  value: number;
  color: string;
}

/** Blue = wallets, black = beneficiaries, grey = what stays in the salary account. */
function Donut({ arcs, total }: { arcs: Arc[]; total: number }) {
  let offset = 0;
  const visible = arcs.filter((a) => a.value > 0);
  return (
    <svg viewBox="0 0 220 220" className="h-full w-full -rotate-90" aria-hidden="true">
      <circle
        cx="110"
        cy="110"
        r={R}
        fill="none"
        stroke="var(--color-border-subtle)"
        strokeWidth="12"
      />
      {total > 0 &&
        visible.map((arc) => {
          const length = (arc.value / total) * C;
          const dash = Math.max(0, length - (visible.length > 1 ? GAP : 0));
          const el = (
            <circle
              key={arc.color}
              cx="110"
              cy="110"
              r={R}
              fill="none"
              stroke={arc.color}
              strokeWidth="12"
              strokeLinecap="round"
              strokeDasharray={`${dash} ${C}`}
              strokeDashoffset={-offset}
            />
          );
          offset += length;
          return el;
        })}
      <circle
        cx="110"
        cy="110"
        r="74"
        fill="none"
        stroke="var(--color-border)"
        strokeWidth="1"
        strokeDasharray="4 5"
      />
    </svg>
  );
}

function Legend({
  amount,
  label,
  color,
  href,
}: {
  amount: number;
  label: string;
  color: string;
  href: string;
}) {
  return (
    <Link
      href={href}
      className="group flex flex-1 items-center justify-between gap-2 rounded-xl py-1 pr-1"
    >
      <span className="flex items-stretch gap-3">
        <span className="w-1 rounded-full" style={{ backgroundColor: color }} />
        <span>
          <span className="block text-lg font-medium text-ink sm:text-xl">
            {formatKoboShort(amount)}
          </span>
          <span className="block text-sm text-ink-secondary">{label}</span>
        </span>
      </span>
      <ChevronRightIcon
        size={18}
        className="text-ink transition-transform group-hover:translate-x-0.5"
      />
    </Link>
  );
}

export function SalaryPartitionCard({
  summary,
  isLoading,
}: {
  summary: DashboardSummary | undefined;
  isLoading: boolean;
}) {
  const partition = summary?.partition;
  const toWallets = partition?.toWallets ?? 0;
  const toBeneficiaries = partition?.toBeneficiaries ?? 0;
  const remaining = partition?.remaining ?? 0;
  const total = toWallets + toBeneficiaries + Math.max(0, remaining);

  return (
    <section className="rounded-3xl border border-border-subtle bg-surface-subtle p-2">
      <div className="flex items-center justify-between px-4 py-3">
        <h2 className="text-lg text-ink sm:text-xl">Salary Partition</h2>
        <Link
          href="/plan"
          className="inline-flex items-center gap-1 text-[15px] font-medium text-brand hover:underline"
        >
          See rules <ChevronRightIcon size={18} />
        </Link>
      </div>
      <div className="rounded-2xl border border-border-subtle bg-surface p-5">
        {isLoading ? (
          <div className="mx-auto my-10 h-56 w-56 animate-pulse rounded-full bg-surface-muted" />
        ) : (
          <div className="relative mx-auto my-6 aspect-square w-full max-w-[240px]">
            <Donut
              total={total}
              arcs={[
                { value: toWallets, color: '#53B1FD' },
                { value: toBeneficiaries, color: 'var(--color-ink)' },
              ]}
            />
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="text-xs text-ink">Salary Remaining</span>
              <span className="mt-1 text-2xl font-semibold tracking-tight text-ink sm:text-[28px]">
                {formatKoboShort(remaining)}
              </span>
              <span className="mt-1 text-xs text-success">
                {partition?.remainingPercent != null ? `${partition.remainingPercent}%` : '%'} Left
              </span>
            </div>
          </div>
        )}
        <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:gap-6">
          <Legend amount={toWallets} label="Wallets" color="#53B1FD" href="/wallet" />
          <Legend
            amount={toBeneficiaries}
            label="Beneficiaries"
            color="var(--color-ink)"
            href="/destinations"
          />
        </div>
      </div>
    </section>
  );
}
