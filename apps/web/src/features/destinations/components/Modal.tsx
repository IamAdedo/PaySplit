import { useId, useRef, type ReactNode } from 'react';

import { useDialog } from '@/lib/use-dialog';
import { cn } from '@/lib/utils';

import { CloseIcon } from './icons';

interface ModalProps {
  title: string;
  description?: ReactNode;
  onClose: () => void;
  children: ReactNode;
  /** Full-bleed footer with a top divider (the Save / Create Rule buttons). */
  footer?: ReactNode;
  /** Stops Escape / backdrop closing while a request is in flight. */
  isBusy?: boolean;
  className?: string;
}

/** Centered dialog with the soft grey wave header used across PaySplit's modals. */
export function Modal({
  title,
  description,
  onClose,
  children,
  footer,
  isBusy = false,
  className,
}: ModalProps) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  useDialog(panelRef, { onClose, isBusy });

  return (
    <div
      className="fixed inset-0 z-50 flex animate-overlay-in items-start justify-center overflow-y-auto bg-overlay/50 p-4 py-8 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !isBusy) onClose();
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={cn(
          'relative my-auto w-full max-w-[640px] animate-dialog-in overflow-hidden rounded-3xl border border-border-subtle bg-surface shadow-2xl outline-none',
          className,
        )}
      >
        <div
          aria-hidden="true"
          className="absolute inset-x-0 top-0 h-24 bg-[radial-gradient(120%_80%_at_20%_0%,#E4E7EC_0%,transparent_60%),radial-gradient(90%_70%_at_85%_0%,#F2F4F7_0%,transparent_65%)] dark:bg-[radial-gradient(120%_80%_at_20%_0%,rgba(38,164,255,0.12)_0%,transparent_60%),radial-gradient(90%_70%_at_85%_0%,rgba(255,255,255,0.05)_0%,transparent_65%)]"
        />
        <button
          type="button"
          onClick={onClose}
          disabled={isBusy}
          aria-label="Close"
          className="absolute right-4 top-5 z-10 flex h-11 w-11 items-center justify-center rounded-lg text-ink-secondary hover:bg-surface-muted hover:text-ink disabled:opacity-50"
        >
          <CloseIcon size={22} />
        </button>

        <div className="relative px-5 pt-8 sm:px-8">
          <h2
            id={titleId}
            className="px-8 text-center text-2xl font-semibold tracking-tight text-ink"
          >
            {title}
          </h2>
          {description && (
            <p className="mt-1 text-center text-sm text-ink-secondary">{description}</p>
          )}
          <div className="mt-7 pb-6">{children}</div>
        </div>

        {footer && (
          <div className="flex flex-col-reverse gap-3 border-t border-border-subtle px-5 py-6 sm:flex-row sm:px-8">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
