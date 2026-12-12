'use client';

import { useRef } from 'react';

import { useDialog } from '@/lib/use-dialog';

import { SetupWizardContent } from './SetupWizardContent';

/** Render only while open: mounting it loads the setup progress and resets the wizard. */
interface SetupWizardModalProps {
  accessToken: string;
  onClose: () => void;
  /** Called after the first split rule is created. */
  onComplete: () => void;
}

export function SetupWizardModal({ accessToken, onClose, onComplete }: SetupWizardModalProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  useDialog(panelRef, { onClose });

  return (
    <div className="fixed inset-0 z-50 flex animate-overlay-in items-start justify-center overflow-y-auto bg-overlay/60 p-4 py-8 backdrop-blur-sm">
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="setup-wizard-title"
        className="relative my-auto w-full max-w-[680px] animate-dialog-in overflow-hidden rounded-3xl border border-border-subtle bg-surface shadow-2xl outline-none"
      >
        <div
          aria-hidden="true"
          className="absolute inset-x-0 top-0 h-28 bg-[radial-gradient(120%_80%_at_20%_0%,#E4E7EC_0%,transparent_60%),radial-gradient(90%_70%_at_85%_0%,#F2F4F7_0%,transparent_65%)] dark:bg-[radial-gradient(120%_80%_at_20%_0%,rgba(38,164,255,0.12)_0%,transparent_60%),radial-gradient(90%_70%_at_85%_0%,rgba(255,255,255,0.05)_0%,transparent_65%)]"
        />
        <button
          type="button"
          onClick={onClose}
          aria-label="Close setup"
          className="absolute right-3 top-3 z-10 flex h-11 w-11 items-center justify-center rounded-lg text-ink-muted hover:bg-surface-muted hover:text-ink-label"
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          >
            <path d="M18 6 6 18M6 6l12 12" />
          </svg>
        </button>

        <div className="relative px-5 pb-6 pt-8 sm:px-7">
          <SetupWizardContent accessToken={accessToken} onComplete={onComplete} />
        </div>
      </div>
    </div>
  );
}
