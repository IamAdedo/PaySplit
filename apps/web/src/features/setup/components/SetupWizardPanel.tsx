'use client';

import { SetupWizardContent } from './SetupWizardContent';

interface SetupWizardPanelProps {
  accessToken: string;
  onComplete: () => void;
}

/** The setup wizard's panel as a page card (the reference renders it inside a modal). */
export function SetupWizardPanel({ accessToken, onComplete }: SetupWizardPanelProps) {
  return (
    <div className="relative w-full overflow-hidden rounded-3xl border border-border-subtle bg-surface shadow-xl">
      <div
        aria-hidden="true"
        className="absolute inset-x-0 top-0 h-28 bg-[radial-gradient(120%_80%_at_20%_0%,#E4E7EC_0%,transparent_60%),radial-gradient(90%_70%_at_85%_0%,#F2F4F7_0%,transparent_65%)] dark:bg-[radial-gradient(120%_80%_at_20%_0%,rgba(38,164,255,0.12)_0%,transparent_60%),radial-gradient(90%_70%_at_85%_0%,rgba(255,255,255,0.05)_0%,transparent_65%)]"
      />
      <div className="relative px-5 pb-6 pt-8 sm:px-7">
        <SetupWizardContent accessToken={accessToken} onComplete={onComplete} />
      </div>
    </div>
  );
}
