import type { ReactNode } from 'react';

import type { LinkedRule } from '@/features/split-rules/split-rule.types';
import { formatRuleValue } from '@/features/split-rules/split-rule.types';
import { cn } from '@/lib/utils';

import { formatModifiedDate } from '../types/ledger-entry';
import { ChevronRightIcon, PlusIcon, RefreshIcon } from './icons';

/** Blue-tinted summary card ("Available Balance", "Total Allocated"...). */
export function StatCard({
  label,
  value,
  caption,
  onClick,
  children,
  className,
}: {
  label: string;
  value?: string;
  caption?: string;
  /** Renders the chevron and makes the card a button. */
  onClick?: () => void;
  children?: ReactNode;
  className?: string;
}) {
  const body = (
    <>
      <div className="flex items-center justify-between gap-2">
        <span className="text-lg text-ink">{label}</span>
        {onClick && <ChevronRightIcon size={22} className="text-ink" />}
      </div>
      {value !== undefined && (
        <p className="mt-8 text-3xl font-semibold tracking-tight text-ink sm:text-[40px] sm:leading-tight">
          {value}
        </p>
      )}
      {caption && <p className="mt-1 text-[15px] text-ink-secondary">{caption}</p>}
      {children}
    </>
  );
  const classes = cn(
    'flex flex-col rounded-3xl bg-[linear-gradient(180deg,#EAF6FF_0%,#F7FBFF_60%,#FFFFFF_100%)] p-6 text-left dark:border dark:border-border-subtle dark:bg-[linear-gradient(180deg,rgba(38,164,255,0.16)_0%,rgba(38,164,255,0.06)_60%,var(--color-surface)_100%)]',
    className,
  );
  return onClick ? (
    <button
      type="button"
      onClick={onClick}
      className={cn(classes, 'transition-shadow hover:shadow-sm')}
    >
      {body}
    </button>
  ) : (
    <div className={classes}>{body}</div>
  );
}

const ReconfigureButton = ({ onClick, className }: { onClick: () => void; className?: string }) => (
  <button
    type="button"
    onClick={onClick}
    className={cn(
      'inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-brand px-4 text-[15px] font-medium text-brand hover:bg-brand-tint',
      className,
    )}
  >
    <RefreshIcon size={20} /> Reconfigure Rule
  </button>
);

const CreateRuleButton = ({ onClick, className }: { onClick: () => void; className?: string }) => (
  <button
    type="button"
    onClick={onClick}
    className={cn(
      'inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-brand px-4 text-[15px] font-medium text-white hover:bg-brand-hover',
      className,
    )}
  >
    <PlusIcon size={18} /> Create Split Rule
  </button>
);

interface LinkedRuleCardProps {
  rule: LinkedRule | null;
  onReconfigure: () => void;
  onCreate: () => void;
  /** row: wallet page (value left, actions right). stacked: beneficiary side panel. */
  layout?: 'row' | 'stacked';
}

export function LinkedRuleCard({
  rule,
  onReconfigure,
  onCreate,
  layout = 'row',
}: LinkedRuleCardProps) {
  const label = layout === 'row' ? 'Allocation Method/Value' : 'Allocation Method & Value';

  if (!rule) {
    return (
      <div
        className={cn(
          'rounded-3xl border border-border-subtle bg-surface p-5 sm:p-6',
          layout === 'row' && 'sm:flex sm:items-center sm:justify-between',
        )}
      >
        <div>
          <p className="text-[15px] font-medium text-ink">No split rule yet</p>
          <p className="mt-1 text-sm text-ink-muted">
            Create a rule to send part of every salary here automatically.
          </p>
        </div>
        <CreateRuleButton
          onClick={onCreate}
          className={layout === 'row' ? 'mt-4 sm:mt-0' : 'mt-4 w-full'}
        />
      </div>
    );
  }

  const statusNote = rule.status === 'paused' && (
    <span className="ml-2 rounded-md bg-surface-muted px-1.5 py-0.5 align-middle text-xs font-medium text-ink-secondary">
      Paused
    </span>
  );

  if (layout === 'stacked') {
    return (
      <div className="rounded-3xl border border-border-subtle bg-surface p-5">
        <p className="text-[15px] text-ink-secondary">{label}</p>
        <p className="mt-1 text-2xl font-medium text-ink">
          {formatRuleValue(rule)}
          {statusNote}
        </p>
        <ReconfigureButton onClick={onReconfigure} className="mt-3 w-full" />
        <p className="mt-4 text-[15px] text-ink-muted">
          Last Modified: {formatModifiedDate(rule.updatedAt)}
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4 rounded-3xl border border-border-subtle bg-surface p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
      <div>
        <p className="text-[15px] text-ink-secondary">{label}</p>
        <p className="mt-1 text-2xl font-medium text-ink">
          {formatRuleValue(rule)}
          {statusNote}
        </p>
      </div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-6">
        <p className="text-[15px] text-ink-muted">
          Last Modified: {formatModifiedDate(rule.updatedAt)}
        </p>
        <ReconfigureButton onClick={onReconfigure} />
      </div>
    </div>
  );
}
