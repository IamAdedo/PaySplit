import { useRef } from 'react';
import type { ReactNode } from 'react';

import { useDialog } from '@/lib/use-dialog';
import { cn } from '@/lib/utils';

interface CornerDialogProps {
  /** Accessible name when the dialog has no visible heading. */
  label: string;
  onClose: () => void;
  children: ReactNode;
  /** Stops Escape / backdrop closing while a request is in flight. */
  isBusy?: boolean;
  className?: string;
}

/**
 * Card pinned under the header's top-right corner over a blurred page: the account details,
 * sign-out confirmation and onboarding checklist in the design.
 */
export function CornerDialog({
  label,
  onClose,
  children,
  isBusy = false,
  className,
}: CornerDialogProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  useDialog(panelRef, { onClose, isBusy });

  return (
    <div
      className="fixed inset-0 z-50 animate-overlay-in bg-overlay/25 backdrop-blur-[6px]"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !isBusy) onClose();
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        className={cn(
          'absolute left-4 right-4 top-4 max-h-[calc(100dvh-2rem)] animate-menu-in overflow-y-auto rounded-2xl bg-surface shadow-2xl outline-none sm:left-auto sm:right-6 sm:top-4 sm:w-[400px]',
          className,
        )}
      >
        {children}
      </div>
    </div>
  );
}
