import { useId, useState, type ReactNode } from 'react';

import { cn } from '@/lib/utils';

import { CheckIcon, CopyIcon } from '@/features/destinations/components/icons';

import { fieldMessageId } from '../profile-format';

/** Grey block with a title and a white inner card ("Personal details", "Account Details", ...). */
export function SettingsSection({
  title,
  action,
  children,
  className,
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className={className}>
      <div className="flex items-center justify-between gap-3 px-5 pb-4 pt-5">
        <h2 id={headingId} className="text-lg font-medium text-ink sm:text-xl">
          {title}
        </h2>
        {action}
      </div>
      <div className="rounded-2xl border border-border-subtle bg-surface p-4 sm:p-5">
        {children}
      </div>
    </section>
  );
}

export function CopyButton({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard can be blocked (insecure context); the text is still selectable.
    }
  };
  return (
    <button
      type="button"
      onClick={copy}
      aria-label={copied ? 'Copied' : label}
      className="rounded-lg p-1.5 text-ink hover:bg-surface-muted"
    >
      {copied ? <CheckIcon size={20} /> : <CopyIcon size={20} />}
      <span className="sr-only" aria-live="polite">
        {copied ? 'Copied' : ''}
      </span>
    </button>
  );
}

/** Label + a field with a fixed left segment ("+234 ▾ | number", "NGN | ₦850,000"). */
export function PrefixedField({
  label,
  htmlFor,
  prefix,
  error,
  hint,
  children,
}: {
  label: string;
  htmlFor: string;
  prefix: ReactNode;
  error?: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={htmlFor} className="block text-sm font-medium text-ink-label">
        {label}
      </label>
      <div
        className={cn(
          'flex h-11 overflow-hidden rounded-xl border bg-surface transition-colors focus-within:ring-3',
          error
            ? 'border-danger focus-within:ring-danger/15'
            : 'border-border focus-within:border-brand focus-within:ring-brand/15',
        )}
      >
        <div className="flex shrink-0 items-center border-r border-border text-[15px] text-ink">
          {prefix}
        </div>
        {children}
      </div>
      {error ? (
        <p id={fieldMessageId(htmlFor)} className="text-sm text-danger">
          {error}
        </p>
      ) : hint ? (
        <p id={fieldMessageId(htmlFor)} className="text-sm text-ink-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

/** Input styling for use inside PrefixedField. */
export const bareInputClass =
  'min-w-0 flex-1 bg-transparent px-3.5 text-[15px] text-ink outline-none placeholder:text-ink-muted disabled:text-ink-muted';

/** Shown under a form once it has unsaved changes. */
export function SaveBar({
  isDirty,
  isSaving,
  saved,
  onReset,
}: {
  isDirty: boolean;
  isSaving: boolean;
  saved: boolean;
  onReset: () => void;
}) {
  if (!isDirty && !saved) return null;
  return (
    <div className="mt-4 flex items-center justify-end gap-3">
      {saved && !isDirty ? (
        <p
          role="status"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#067647] dark:text-[#6CE9A6]"
        >
          <CheckIcon size={16} /> Saved
        </p>
      ) : (
        <>
          <button
            type="button"
            onClick={onReset}
            disabled={isSaving}
            className="h-10 rounded-xl px-4 text-sm font-medium text-ink-secondary hover:bg-surface-muted disabled:opacity-60"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isSaving}
            className="h-10 rounded-xl bg-brand px-4 text-sm font-medium text-white hover:bg-brand-hover disabled:opacity-60"
          >
            {isSaving ? 'Saving…' : 'Save changes'}
          </button>
        </>
      )}
    </div>
  );
}
