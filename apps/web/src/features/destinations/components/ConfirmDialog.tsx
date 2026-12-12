import { useId, useRef, type ReactNode } from 'react';

import { Button } from '@/components/ui/button';
import { FormAlert } from '@/components/ui/form-alert';
import { useDialog } from '@/lib/use-dialog';

interface ConfirmDialogProps {
  title: string;
  description: ReactNode;
  confirmLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
  isLoading?: boolean;
  error?: unknown;
  destructive?: boolean;
}

/** Small confirmation, styled like the "Sign out of Paysplit?" modal. */
export function ConfirmDialog({
  title,
  description,
  confirmLabel,
  onConfirm,
  onCancel,
  isLoading = false,
  error,
  destructive = false,
}: ConfirmDialogProps) {
  const titleId = useId();
  const descriptionId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  useDialog(panelRef, { onClose: onCancel, isBusy: isLoading });

  return (
    <div
      className="fixed inset-0 z-[60] flex animate-overlay-in items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !isLoading) onCancel();
      }}
    >
      <div
        ref={panelRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        className="w-full max-w-sm animate-dialog-in rounded-2xl border border-border-subtle bg-surface p-6 shadow-xl outline-none"
      >
        <h2 id={titleId} className="text-lg font-semibold text-ink">
          {title}
        </h2>
        <div id={descriptionId} className="mt-1.5 text-sm text-ink-muted">
          {description}
        </div>
        <FormAlert className="mt-4" error={error} />
        <div className="mt-6 flex items-center justify-end gap-3">
          {/* Cancel takes initial focus so Enter never confirms a destructive action by accident. */}
          <Button
            variant="secondary"
            className="h-10 px-4 text-sm"
            onClick={onCancel}
            disabled={isLoading}
            data-autofocus
          >
            Cancel
          </Button>
          <Button
            className={
              destructive
                ? 'h-10 bg-danger px-4 text-sm hover:bg-danger-strong active:bg-[#912018]'
                : 'h-10 px-4 text-sm'
            }
            isLoading={isLoading}
            onClick={onConfirm}
          >
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}
