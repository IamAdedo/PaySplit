'use client';

import { useId, useRef } from 'react';

import { Button } from '@/components/ui/button';
import { useDialog } from '@/lib/use-dialog';

interface IdentityApprovedModalProps {
  isOpen: boolean;
  isPendingReview?: boolean;
  methodLabel?: string;
  onContinue: () => void;
}

export function IdentityApprovedModal({
  isOpen,
  isPendingReview = false,
  methodLabel = 'BVN',
  onContinue,
}: IdentityApprovedModalProps) {
  if (!isOpen) return null;
  return (
    <IdentityApprovedDialog
      isPendingReview={isPendingReview}
      methodLabel={methodLabel}
      onContinue={onContinue}
    />
  );
}

function IdentityApprovedDialog({
  isPendingReview,
  methodLabel,
  onContinue,
}: Required<Omit<IdentityApprovedModalProps, 'isOpen'>>) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  // No Escape: the user must press Continue to move on.
  useDialog(panelRef);

  return (
    <div className="fixed inset-0 z-50 flex animate-overlay-in items-center justify-center bg-black/45 p-4 backdrop-blur-xs">
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="w-full max-w-[400px] animate-dialog-in rounded-2xl border border-border-subtle bg-surface p-6 text-center shadow-2xl outline-none sm:p-7"
      >
        {/* Radial checkmark badge matching Modal.png */}
        <div className="relative mx-auto flex h-24 w-24 items-center justify-center">
          <div
            aria-hidden="true"
            className="absolute inset-0 scale-125 rounded-full bg-[repeating-conic-gradient(from_0deg,rgba(16,24,40,0.05)_0deg_15deg,transparent_15deg_30deg)]"
          />
          <div className="relative flex h-20 w-20 items-center justify-center rounded-full bg-gradient-to-b from-[#041421] to-[#1D9BF0] shadow-lg">
            <svg
              width="34"
              height="34"
              viewBox="0 0 24 24"
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="3.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <polyline points="20 6 9 17 4 12" />
            </svg>
          </div>
        </div>

        <h2 id={titleId} className="mt-4 text-2xl font-semibold tracking-tight text-ink">
          {isPendingReview ? 'Submitted for Review' : 'Identity Approved'}
        </h2>
        <p className="mt-2 text-sm text-ink-secondary">
          {isPendingReview
            ? `Your ${methodLabel} and liveness check have been received and are pending review.`
            : `Your ${methodLabel} and liveness check have been authenticated by the provider.`}
        </p>

        <div className="mt-6 border-t border-border-subtle pt-5">
          <Button type="button" fullWidth onClick={onContinue}>
            Continue to Setup Checklist
          </Button>
        </div>
      </div>
    </div>
  );
}
