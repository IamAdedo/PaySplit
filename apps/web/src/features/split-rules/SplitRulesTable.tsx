import { formatKoboShort } from '@/lib/money';
import { cn } from '@/lib/utils';

import { EmptyState, LoadingRows } from '@/features/destinations/components/controls';
import { EditSquareIcon, TrashIcon } from '@/features/destinations/components/icons';
import { formatTxDateTime } from '@/features/transactions/components/transaction-display';

import type { SplitRuleView } from './split-rule.types';

const PauseIcon = () => (
  <svg
    width="20"
    height="20"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <rect x="5" y="4" width="5" height="16" rx="1" />
    <rect x="14" y="4" width="5" height="16" rx="1" />
  </svg>
);

const PlayIcon = () => (
  <svg
    width="20"
    height="20"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M7 4.5v15l12-7.5z" />
  </svg>
);

/** "₦50,000" or "15%" */
const methodLabel = (rule: SplitRuleView) =>
  rule.method === 'percentage' ? `${rule.value}%` : formatKoboShort(rule.value);

const iconButton = 'flex h-10 w-10 items-center justify-center rounded-lg';

function RuleActions({
  rule,
  busy,
  onToggleStatus,
  onEdit,
  onDelete,
}: {
  rule: SplitRuleView;
  busy: boolean;
  onToggleStatus: (rule: SplitRuleView) => void;
  onEdit: (rule: SplitRuleView) => void;
  onDelete: (rule: SplitRuleView) => void;
}) {
  // Drafts can't be paused (the API rejects it), so only active rules show Pause.
  const runs = rule.status === 'active';
  return (
    <div className="flex items-center gap-0.5">
      <button
        type="button"
        onClick={() => onToggleStatus(rule)}
        disabled={busy}
        aria-label={runs ? `Pause ${rule.name}` : `Resume ${rule.name}`}
        title={runs ? 'Pause rule' : 'Resume rule'}
        className={cn(
          iconButton,
          'text-ink hover:bg-surface-muted disabled:animate-pulse disabled:opacity-50',
        )}
      >
        {runs ? <PauseIcon /> : <PlayIcon />}
      </button>
      <button
        type="button"
        onClick={() => onEdit(rule)}
        aria-label={`Edit ${rule.name}`}
        title="Reconfigure rule"
        className={cn(iconButton, 'text-ink hover:bg-surface-muted')}
      >
        <EditSquareIcon size={20} />
      </button>
      <button
        type="button"
        onClick={() => onDelete(rule)}
        aria-label={`Delete ${rule.name}`}
        title="Delete rule"
        className={cn(iconButton, 'text-danger hover:bg-danger-soft')}
      >
        <TrashIcon size={20} />
      </button>
    </div>
  );
}

const destinationText = (rule: SplitRuleView) =>
  rule.destinationType === 'wallet' && !/\(wallet\)$/i.test(rule.destinationLabel)
    ? `${rule.destinationLabel} (wallet)`
    : rule.destinationLabel;

interface SplitRulesTableProps {
  rules: SplitRuleView[];
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
  emptyTitle: string;
  emptyDescription?: string;
  /** Rule ids whose pause/resume request is in flight. */
  busyIds: ReadonlySet<string>;
  onToggleStatus: (rule: SplitRuleView) => void;
  onEdit: (rule: SplitRuleView) => void;
  onDelete: (rule: SplitRuleView) => void;
}

export function SplitRulesTable({
  rules,
  isLoading,
  isError,
  onRetry,
  emptyTitle,
  emptyDescription,
  busyIds,
  onToggleStatus,
  onEdit,
  onDelete,
}: SplitRulesTableProps) {
  const cell = 'px-4 py-3.5';
  const header = (
    <thead>
      <tr className="border-b border-border-subtle text-left text-sm text-ink-secondary">
        <th scope="col" className={cn(cell, 'font-normal')}>
          Rule Name
        </th>
        <th scope="col" className={cn(cell, 'font-normal')}>
          Destination
        </th>
        <th scope="col" className={cn(cell, 'font-normal')}>
          Method
        </th>
        <th scope="col" className={cn(cell, 'font-normal')}>
          Date Created
        </th>
        <th scope="col" className={cn(cell, 'font-normal')}>
          Allocated This Month
        </th>
        <th scope="col" className={cn(cell, 'font-normal')}>
          Action
        </th>
      </tr>
    </thead>
  );

  if (!isLoading && (isError || rules.length === 0)) {
    return (
      <div className="overflow-x-auto">
        <table className="hidden w-full min-w-[900px] sm:table">{header}</table>
        {isError ? (
          <EmptyState
            title="We couldn't load your rules"
            description="Check your connection and try again."
            action={
              <button
                type="button"
                onClick={onRetry}
                className="text-sm font-medium text-brand hover:underline"
              >
                Try again
              </button>
            }
          />
        ) : (
          <EmptyState title={emptyTitle} description={emptyDescription} />
        )}
      </div>
    );
  }

  return (
    <>
      {/* Phones: stacked cards instead of a 900px-wide table. */}
      <ul className="divide-y divide-border-subtle sm:hidden" aria-busy={isLoading}>
        {isLoading
          ? Array.from({ length: 3 }, (_, i) => (
              <li key={i} className="space-y-2 px-4 py-4" aria-hidden="true">
                <span className="block h-4 w-1/2 animate-pulse rounded bg-surface-muted" />
                <span className="block h-3 w-2/3 animate-pulse rounded bg-surface-muted" />
              </li>
            ))
          : rules.map((rule) => {
              const paused = rule.status === 'paused';
              return (
                <li key={rule.id} className={cn('px-4 py-4', paused && 'text-ink-muted')}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="flex items-center gap-2 font-medium text-ink">
                        <span className="truncate">{rule.name}</span>
                        {paused && (
                          <span className="shrink-0 rounded-md bg-surface-muted px-1.5 py-0.5 text-xs font-medium text-ink-secondary">
                            Paused
                          </span>
                        )}
                      </p>
                      <p className="mt-0.5 truncate text-sm text-ink-secondary">
                        {destinationText(rule)}
                      </p>
                      {rule.destinationPaused && (
                        <p className="text-xs text-warning">
                          Beneficiary paused, so this rule won't pay out
                        </p>
                      )}
                    </div>
                    <span className="shrink-0 font-semibold text-ink">{methodLabel(rule)}</span>
                  </div>
                  <div className="mt-2 flex items-center justify-between gap-3">
                    <p className="text-xs text-ink-muted">
                      {rule.allocatedThisMonth === undefined
                        ? 'Allocated this month: not reported yet'
                        : `${formatKoboShort(rule.allocatedThisMonth)} allocated this month`}
                    </p>
                    <RuleActions
                      rule={rule}
                      busy={busyIds.has(rule.id)}
                      onToggleStatus={onToggleStatus}
                      onEdit={onEdit}
                      onDelete={onDelete}
                    />
                  </div>
                </li>
              );
            })}
      </ul>

      <div className="hidden overflow-x-auto sm:block">
        <table className="w-full min-w-[900px] text-left text-[15px]">
          {header}
          <tbody>
            {isLoading ? (
              <LoadingRows rows={3} columns={6} />
            ) : (
              rules.map((rule) => {
                const paused = rule.status === 'paused';
                const busy = busyIds.has(rule.id);
                return (
                  <tr
                    key={rule.id}
                    className={cn(
                      'border-t border-border-subtle text-ink first:border-t-0',
                      paused && 'text-ink-muted',
                    )}
                  >
                    <td className={cell}>
                      <span className="flex items-center gap-2">
                        <span className="max-w-56 truncate" title={rule.name}>
                          {rule.name}
                        </span>
                        {paused && (
                          <span className="rounded-md bg-surface-muted px-1.5 py-0.5 text-xs font-medium text-ink-secondary">
                            Paused
                          </span>
                        )}
                      </span>
                    </td>
                    <td className={cell}>
                      <span className="block max-w-72 truncate" title={rule.destinationLabel}>
                        {destinationText(rule)}
                      </span>
                      {rule.destinationPaused && (
                        <span className="text-xs text-warning">
                          Beneficiary paused, so this rule won't pay out
                        </span>
                      )}
                    </td>
                    <td className={cn(cell, 'whitespace-nowrap')}>{methodLabel(rule)}</td>
                    <td className={cn(cell, 'whitespace-nowrap')}>
                      {formatTxDateTime(rule.createdAt)}
                    </td>
                    <td
                      className={cn(cell, 'whitespace-nowrap font-medium')}
                      title="Our API doesn't report this yet"
                    >
                      {rule.allocatedThisMonth === undefined
                        ? '—'
                        : formatKoboShort(rule.allocatedThisMonth)}
                    </td>
                    <td className={cell}>
                      <RuleActions
                        rule={rule}
                        busy={busy}
                        onToggleStatus={onToggleStatus}
                        onEdit={onEdit}
                        onDelete={onDelete}
                      />
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}
